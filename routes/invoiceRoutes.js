const express = require('express');
const router = express.Router();
const Invoice = require('../models/Invoice');
const Student = require('../models/Student');
const { generateInvoicePDF } = require('../modules/pdfInvoice');
const { authMiddleware, checkPermission, branchFilter } = require('../middleware/auth');
const { canAccessBranch, resolveStrictBranchFilter } = require('../middleware/branchAccessHelper');
const { PERMISSIONS } = require('../constants/permissions');
const { policyShadowFinance } = require('../middleware/policyShadowFinance');
const { sanitizeRegex } = require('../middleware/sanitizeRegex');
const { enqueueInvoicePdf, enqueueInvoiceEmail } = require('../services/queue/jobQueue');
const logger = require('../config/logger');

// ─── CQRS Strangler: import modular CQRS controller ─────────────────────────
// Activated via ENABLE_CQRS_INVOICE=true env flag
const cqrsInvoiceController = require('../modules/invoice/controllers/InvoiceController');

// ─── GET /api/invoices ─────────────────────────────────────────────────────
// Admin/Staff: Lấy hóa đơn (STAFF bị giới hạn theo chi nhánh)
router.get('/', [authMiddleware, branchFilter, policyShadowFinance('inv_list'), checkPermission(PERMISSIONS.MANAGE_FINANCE)], async (req, res) => {
  try {
    const { studentId, search, branchId: queryBranch, paymentMethod, from, to } = req.query;
    const { denied, filter: strictFilter } = resolveStrictBranchFilter(req);
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
    if (denied) {
      return res.json({ success: true, count: 0, total: 0, page: pageNum, limit: limitNum, data: [] });
    }

    const filter = { ...strictFilter };

    // Admin có thể lọc thêm theo chi nhánh cụ thể qua query param (fail-closed)
    if (queryBranch && queryBranch !== 'all') {
      if (!canAccessBranch(req, queryBranch)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xem hóa đơn chi nhánh khác' });
      }
      if (!filter.branchId) filter.branchId = queryBranch;
    }
    if (studentId) filter.hocVien = studentId;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) filter.createdAt.$lte = new Date(to);
    }
    if (search) {
      const safeSearch = sanitizeRegex(search);
      filter.$or = [
        { hoTen: { $regex: safeSearch, $options: 'i' } },
        { khoaHoc: { $regex: safeSearch, $options: 'i' } },
        { maHoaDon: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const skip = (pageNum - 1) * limitNum;

    const [invoices, total] = await Promise.all([
      Invoice.find(filter)
        .populate('hocVien', 'name course phone sbd paid paidAt branchId branchCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Invoice.countDocuments(filter),
    ]);

    res.json({
      success: true,
      count: invoices.length,
      total,
      page: pageNum,
      limit: limitNum,
      data: invoices,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /api/invoices/stats (branch-aware, timezone-safe) ────────────────────
router.get('/stats', [authMiddleware, branchFilter, policyShadowFinance('inv_stats'), checkPermission(PERMISSIONS.MANAGE_FINANCE)], async (req, res) => {
  try {
    const { denied, filter: strictBf } = resolveStrictBranchFilter(req);
    if (denied) {
      return res.json({ success: true, data: { total: 0, totalRevenue: 0, thisMonthRevenue: 0 } });
    }
    const bf = { ...strictBf, status: 'issued', docType: { $ne: 'credit' } };
    if (req.query.branch_id && req.query.branch_id !== 'all') {
      if (!canAccessBranch(req, req.query.branch_id)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xem thống kê hóa đơn chi nhánh khác' });
      }
      if (!req.userBranchId && !bf.branchId) {
        bf.branchId = req.query.branch_id;
      }
    }

    const total = await Invoice.countDocuments(bf);
    const revenueResult = await Invoice.aggregate([
      { $match: bf },
      { $group: { _id: null, total: { $sum: '$hocPhi' } } },
    ]);
    const totalRevenue = revenueResult[0]?.total || 0;

    // ⭐ Fix timezone: dùng UTC+7 cho "tháng hiện tại"
    const nowVN = new Date(new Date().getTime() + 7 * 60 * 60 * 1000);
    const startOfMonth = new Date(Date.UTC(nowVN.getUTCFullYear(), nowVN.getUTCMonth(), 1) - 7 * 60 * 60 * 1000);
    const thisMonthResult = await Invoice.aggregate([
      { $match: { ...bf, createdAt: { $gte: startOfMonth } } },
      { $group: { _id: null, total: { $sum: '$hocPhi' } } },
    ]);
    const thisMonthRevenue = thisMonthResult[0]?.total || 0;

    res.json({ success: true, data: { total, totalRevenue, thisMonthRevenue } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── GET /api/invoices/:id ─────────────────────────────────────────────────────
router.get('/:id', authMiddleware, branchFilter, policyShadowFinance('inv_get'), async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('hocVien', 'name course phone zalo address branchId');

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hóa đơn' });
    }

    const isStudentOwner = req.user.role === 'student'
      && String(req.user.id) === String(invoice.hocVien?._id || invoice.hocVien);
    const isAdminOrStaff = req.user.role === 'admin' || req.user.role === 'staff';
    if (!isStudentOwner) {
      if (!isAdminOrStaff || req.user.adminRole === 'SUPPORT') {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền xem hóa đơn này' });
      }
      const invBranchId = invoice.branchId || invoice.hocVien?.branchId || null;
      if (!canAccessBranch(req, invBranchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xem hóa đơn chi nhánh khác' });
      }
    }
    res.json({ success: true, data: invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /api/invoices ────────────────────────────────────────────────────────
// Tạo hóa đơn thủ công (Admin) - dùng field names từ Student schema mới
// Strangler Facade: route to CQRS controller when ENABLE_CQRS_INVOICE=true
router.post('/', authMiddleware, branchFilter, policyShadowFinance('inv_create'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res, next) => {
  // CQRS path: InvoiceController -> CommandBus -> Post_rootHandler -> Repository -> Outbox
  if (process.env.ENABLE_CQRS_INVOICE === 'true') {
    return cqrsInvoiceController.post_root(req, res, next);
  }
  // Legacy path
  try {
    const { hocVienId, ghiChu } = req.body;

    const student = await Student.findById(hocVienId);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    }
    if (!canAccessBranch(req, student.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xuất hóa đơn cho học viên chi nhánh khác' });
    }

    // Tạo mã hóa đơn
    const count = await Invoice.countDocuments();
    const now = new Date();
    const maHD = `HD${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`;

    const invoice = await Invoice.create({
      maHoaDon: maHD,
      hocVien: student._id,
      hoTen: student.name,     // Student schema: name (không phải hoTen)
      khoaHoc: student.course,   // Student schema: course (không phải khoaHoc)
      hocPhi: student.price,    // Student schema: price (không phải hocPhi)
      ghiChu: ghiChu || '',
      branchId: student.branchId || req.userBranchId || null,
      status: 'issued',
    });

    // C4: Tạo HĐ thủ công ≠ thu tiền. Không set student.paid - dùng PUT /students/:id/pay.

    // Sinh PDF nền (uploads/invoices) - không chặn response
    enqueueInvoicePdf({ invoiceId: invoice._id.toString() }).catch((err) => {
      logger.warn('[INVOICE] enqueue pdf on create:', err.message);
    });

    res.status(201).json({ success: true, data: invoice });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Mã hóa đơn đã tồn tại' });
    }
    res.status(400).json({ success: false, message: error.message });
  }
});

// ─── GET /api/invoices/:id/pdf ─────────────────────────────────────────────────
// Xuất hóa đơn PDF (đồng bộ - tải ngay)
router.get('/:id/pdf', authMiddleware, branchFilter, policyShadowFinance('inv_pdf'), async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('hocVien', 'name course phone address branchId');

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hóa đơn' });
    }

    const isStudentOwner = req.user.role === 'student'
      && String(req.user.id) === String(invoice.hocVien?._id || invoice.hocVien);
    const isAdminOrStaff = req.user.role === 'admin' || req.user.role === 'staff';
    if (!isStudentOwner) {
      if (!isAdminOrStaff || req.user.adminRole === 'SUPPORT') {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền xuất hóa đơn này' });
      }
      const invBranchId = invoice.branchId || invoice.hocVien?.branchId || null;
      if (!canAccessBranch(req, invBranchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xuất hóa đơn chi nhánh khác' });
      }
    }

    const pdfBuffer = generateInvoicePDF({
      maHoaDon: invoice.maHoaDon,
      hoTen: invoice.hoTen,
      khoaHoc: invoice.khoaHoc,
      hocPhi: invoice.hocPhi,
      ngayXuat: invoice.ngayXuat || invoice.createdAt,
      ghiChu: invoice.ghiChu,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=hoadon-${invoice.maHoaDon}.pdf`);
    res.send(Buffer.from(pdfBuffer));
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /api/invoices/:id/pdf/queue ── Sinh PDF nền (lưu uploads/invoices) ──
router.post('/:id/pdf/queue', authMiddleware, branchFilter, policyShadowFinance('inv_pdf_queue'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('hocVien', 'branchId')
      .select('_id maHoaDon branchId hocVien');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hóa đơn' });
    }
    if (!canAccessBranch(req, invoice.branchId || invoice.hocVien?.branchId || null)) {
      return res.status(403).json({ success: false, message: 'Không có quyền thao tác hóa đơn chi nhánh khác' });
    }
    const job = await enqueueInvoicePdf({ invoiceId: invoice._id.toString() });
    return res.json({
      success: true,
      message: 'Đã xếp hàng sinh PDF hóa đơn',
      data: { jobId: job.id, mode: job.mode, maHoaDon: invoice.maHoaDon },
    });
  } catch (error) {
    logger.error('[INVOICE] pdf/queue:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /api/invoices/:id/email ── Gửi PDF hóa đơn qua email (queue) ───────
router.post('/:id/email', authMiddleware, branchFilter, policyShadowFinance('inv_email'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('hocVien', 'email name branchId');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hóa đơn' });
    }
    if (!canAccessBranch(req, invoice.branchId || invoice.hocVien?.branchId || null)) {
      return res.status(403).json({ success: false, message: 'Không có quyền gửi hóa đơn chi nhánh khác' });
    }

    const email = (req.body?.email || invoice.hocVien?.email || '').trim();
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Học viên chưa có email. Truyền body.email hoặc cập nhật hồ sơ học viên.',
      });
    }

    const job = await enqueueInvoiceEmail({
      invoiceId: invoice._id.toString(),
      email,
    });

    return res.json({
      success: true,
      message: `Đã xếp hàng gửi hóa đơn tới ${email}`,
      data: { jobId: job.id, mode: job.mode, email },
    });
  } catch (error) {
    logger.error('[INVOICE] email:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ─── DELETE /api/invoices/:id ──────────────────────────────────────────────────
// P3: cấm hard-delete HĐ - chỉ void (status=void) trừ khi FINANCE_ALLOW_HARD_DELETE=true
router.delete('/:id', authMiddleware, branchFilter, policyShadowFinance('inv_delete'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res) => {
  try {
    const { allowHardDeleteFinance } = require('../utils/financeFlags');
    const invoice = await Invoice.findById(req.params.id).populate('hocVien', 'branchId');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hóa đơn' });
    }
    if (!canAccessBranch(req, invoice.branchId || invoice.hocVien?.branchId || null)) {
      return res.status(403).json({ success: false, message: 'Không có quyền hủy hóa đơn chi nhánh khác' });
    }
    if (!allowHardDeleteFinance()) {
      invoice.status = 'void';
      await invoice.save();
      return res.json({
        success: true,
        message: `Đã void hóa đơn ${invoice.maHoaDon} (không xóa chứng từ)`,
        data: invoice,
      });
    }
    await Invoice.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: `Đã xóa hóa đơn ${invoice.maHoaDon}` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
