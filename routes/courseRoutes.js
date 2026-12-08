const express = require('express');
const jwt = require('jsonwebtoken');
const Course = require('../models/Course');
const { authMiddleware } = require('../middleware/auth');
const { sanitizeRegex } = require('../middleware/sanitizeRegex');
const logger = require('../config/logger');
const cache = require('../utils/cache');
const { getCachedSettings } = require('../services/settingsCache');
const {
  sanitizeExamSubjects,
  inferExamSubjectsFromCourseName,
} = require('../services/examSubjectCatalog');
const { policyShadowCourse } = require('../middleware/policyShadowCourse');
const { coursesCutoverGate } = require('../middleware/coursesCutoverGate');
const { generateCourseCode } = require('../services/businessCodeService');
const { calculateDiscountPrice, effectiveCoursePrice } = require('../utils/coursePricing');

const router = express.Router();

/**
 * Phase 7.11 - Controlled cutover for /api/courses ONLY.
 *
 * Public reads: policyShadowCourse → coursesCutoverGate → handler
 * Writes: auth → policyShadowCourse → coursesCutoverGate
 *   → (Legacy requireInternalToken + checkPermission('system_settings') when not Policy)
 *
 * Legacy write gates retained inside coursesCutoverGate. Handlers retain all mutations,
 * cache invalidation, audit, and soft-delete notifications.
 */
const courseWriteGuard = (action) => [
  authMiddleware,
  policyShadowCourse(action),
  coursesCutoverGate(action),
];
const courseReadGuard = (action) => [
  policyShadowCourse(action),
  coursesCutoverGate(action),
];
const COURSE_TTL = 120;
const COURSE_STATS_KEY = 'courses:stats';

async function invalidateCourseCache() {
  await cache.delByPrefix('courses:');
}

/** Catalog mặc định ẩn soft-deleted (`deletedAt: null` khớp cả field thiếu). */
function notDeletedFilter(includeDeleted = false) {
  if (includeDeleted === true || includeDeleted === '1' || includeDeleted === 'true') {
    return {};
  }
  return { deletedAt: null };
}

function isStaffOrAdminRequest(req) {
  try {
    const header = String(req.headers?.authorization || '');
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const token = bearer || req.cookies?.token || '';
    if (!token || !process.env.JWT_SECRET) return false;
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const role = String(decoded?.role || '').toLowerCase();
    return Boolean(decoded && (decoded.id === 'admin' || role === 'admin' || role === 'staff'));
  } catch {
    return false;
  }
}

// ─── GET /api/courses/stats/summary - đặt trước /:id ───────────────────────────
router.get('/stats/summary', courseReadGuard('stats'), async (req, res) => {
  try {
    const data = await cache.wrap(COURSE_STATS_KEY, COURSE_TTL, async () => {
      const alive = { deletedAt: null };
      const total = await Course.countDocuments(alive);
      const published = await Course.countDocuments({ ...alive, status: 'published' });
      const featured = await Course.countDocuments({ ...alive, featured: true });
      const categories = await Course.aggregate([
        { $match: alive },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]);
      return { total, published, featured, categories };
    });

    return res.json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── GET /api/courses ─────────────────────────────────────────────────────────
router.get('/', courseReadGuard('list'), async (req, res) => {
  try {
    const { category, status, featured, search, includeDeleted } = req.query;
    const isStaff = isStaffOrAdminRequest(req);
    const effectiveIncludeDeleted = isStaff ? includeDeleted : false;
    const filter = {
      ...notDeletedFilter(effectiveIncludeDeleted),
    };

    if (category) filter.category = category;
    if (!isStaff) {
      filter.status = 'published';
    } else if (status && status !== 'all') {
      filter.status = status;
    } else if (!status) {
      filter.status = 'published';
    }
    if (featured) filter.featured = featured === 'true';
    if (search) {
      const safe = sanitizeRegex(search, 200);
      filter.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
        { courseCode: { $regex: safe, $options: 'i' } },
        { slug: { $regex: safe, $options: 'i' } },
      ];
    }

    // Không cache khi có search (query tùy biến)
    const loadCourses = () => Course.find(filter).sort({ featured: -1, createdAt: -1 }).lean();
    const rawCourses = search
      ? await loadCourses()
      : await cache.wrap(
        `courses:list:${isStaff ? 'staff' : 'pub'}:${category || ''}:${isStaff ? (status || 'published') : 'published'}:${featured || ''}:${effectiveIncludeDeleted || ''}`,
        COURSE_TTL,
        loadCourses,
      );

    const courses = (rawCourses || []).map((c) => ({
      ...c,
      effectivePrice: effectiveCoursePrice(c),
    }));

    return res.json({
      success: true,
      count: courses.length,
      data: courses,
    });
  } catch (error) {
    logger.error('[COURSES] Get all error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── GET /api/courses/:id ─────────────────────────────────────────────────────
router.get('/:id', courseReadGuard('get'), async (req, res) => {
  try {
    const isStaff = isStaffOrAdminRequest(req);
    const query = {
      $or: [
        { _id: req.params.id.match(/^[a-f\d]{24}$/i) ? req.params.id : null },
        { slug: req.params.id },
      ],
    };
    if (!isStaff) {
      query.deletedAt = null;
      query.status = 'published';
    }
    const course = await Course.findOne(query);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khóa học' });
    }

    return res.json({
      success: true,
      data: {
        ...course.toObject(),
        effectivePrice: effectiveCoursePrice(course),
      },
    });
  } catch (error) {
    logger.error('[COURSES] Get by ID error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

function calcEffectivePrice(price, discountPercent) {
  return calculateDiscountPrice(price, discountPercent);
}

function parseDiscountSchedule(startsAt, endsAt) {
  const parseDate = (value) => {
    if (value == null || value === '') return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  };
  const start = parseDate(startsAt);
  const end = parseDate(endsAt);
  if (start === undefined || end === undefined) return { error: 'Thời gian khuyến mãi không hợp lệ' };
  if (Boolean(start) !== Boolean(end)) return { error: 'Cần nhập đủ thời gian bắt đầu và kết thúc khuyến mãi' };
  if (start && end <= start) return { error: 'Thời gian kết thúc phải sau thời gian bắt đầu' };
  return { start, end };
}

async function loadCustomExamSubjects() {
  const settings = await getCachedSettings();
  return settings?.examSubjectsCustomRaw;
}

async function sanitizeCourseExamSubjects(list) {
  const custom = await loadCustomExamSubjects();
  return sanitizeExamSubjects(list, custom);
}

async function inferExamSubjects(body) {
  const custom = await loadCustomExamSubjects();
  return inferExamSubjectsFromCourseName(body.name, body.category, custom);
}

// ─── POST /api/courses ────────────────────────────────────────────────────────
router.post('/', courseWriteGuard('create'), async (req, res) => {
  try {
    const body = { ...req.body };
    delete body.courseCode; // server-only
    body.deliveryMode = 'instructor';
    const schedule = parseDiscountSchedule(body.discountStartsAt, body.discountEndsAt);
    if (schedule.error) return res.status(400).json({ success: false, message: schedule.error });
    body.discountStartsAt = schedule.start;
    body.discountEndsAt = schedule.end;
    if (body.price !== undefined) {
      body.discountPrice = calcEffectivePrice(Number(body.price), Number(body.discountPercent || 0));
    }
    if (body.examSubjects !== undefined) {
      body.examSubjects = await sanitizeCourseExamSubjects(body.examSubjects);
    } else {
      body.examSubjects = await inferExamSubjects(body);
    }
    body.courseCode = await generateCourseCode();
    const course = await Course.create(body);
    await invalidateCourseCache();
    require('../services/lessonPracticeService').syncCourseSubjectsToLessonSubjects().catch(() => {});
    return res.status(201).json({
      success: true,
      message: `Đã tạo khóa học: ${course.name}`,
      data: { ...course.toObject(), effectivePrice: effectiveCoursePrice(course) },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Tên khóa học đã tồn tại' });
    }
    logger.error('[COURSES] Create error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
});

// ─── PUT /api/courses/:id ─────────────────────────────────────────────────────
router.put('/:id', courseWriteGuard('update'), async (req, res) => {
  try {
    const body = { ...req.body };
    delete body._id;
    delete body.courseCode;
    delete body.deletedAt;
    delete body.deletedBy;
    delete body.enrollCount;
    delete body.createdAt;
    delete body.updatedAt;
    if (body.deliveryMode !== undefined) body.deliveryMode = 'instructor';
    let course;
    if (
      body.price !== undefined
      || body.discountPercent !== undefined
      || body.discountStartsAt !== undefined
      || body.discountEndsAt !== undefined
    ) {
      course = await Course.findById(req.params.id).lean();
      if (!course) return res.status(404).json({ success: false, message: 'Không tìm thấy khóa học' });
      const schedule = parseDiscountSchedule(
        Object.prototype.hasOwnProperty.call(body, 'discountStartsAt') ? body.discountStartsAt : course.discountStartsAt,
        Object.prototype.hasOwnProperty.call(body, 'discountEndsAt') ? body.discountEndsAt : course.discountEndsAt,
      );
      if (schedule.error) return res.status(400).json({ success: false, message: schedule.error });
      if (body.discountStartsAt !== undefined || body.discountEndsAt !== undefined) {
        body.discountStartsAt = schedule.start;
        body.discountEndsAt = schedule.end;
      }
    }
    if (body.price !== undefined || body.discountPercent !== undefined) {
      course ||= await Course.findById(req.params.id).lean();
      const price = Number(body.price ?? course?.price ?? 0);
      const pct = Number(body.discountPercent ?? course?.discountPercent ?? 0);
      body.discountPrice = calcEffectivePrice(price, pct);
    }
    if (body.examSubjects !== undefined) {
      body.examSubjects = await sanitizeCourseExamSubjects(body.examSubjects);
    }

    const updated = await Course.findByIdAndUpdate(req.params.id, body, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khóa học' });
    }
    await invalidateCourseCache();
    require('../services/lessonPracticeService').syncCourseSubjectsToLessonSubjects().catch(() => {});

    const ep = effectiveCoursePrice(updated);
    return res.json({
      success: true,
      message: `Đã cập nhật khóa học: ${updated.name}`,
      data: { ...updated.toObject(), effectivePrice: ep },
    });
  } catch (error) {
    logger.error('[COURSES] Update error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── PATCH /api/courses/:id/price ─────────────────────────────────────────────
router.patch('/:id/price', courseWriteGuard('price'), async (req, res) => {
  try {
    const { price, discountPercent = 0 } = req.body;
    if (price === undefined || isNaN(price) || Number(price) < 0) {
      return res.status(400).json({ success: false, message: 'Giá không hợp lệ' });
    }
    const dp = calcEffectivePrice(Number(price), Number(discountPercent));
    const course = await Course.findByIdAndUpdate(
      req.params.id,
      { price: Number(price), discountPercent: Number(discountPercent), discountPrice: dp },
      { returnDocument: 'after', runValidators: true }
    );
    if (!course) return res.status(404).json({ success: false, message: 'Không tìm thấy khóa học' });
    await invalidateCourseCache();
    return res.json({
      success: true,
      message: `Đã cập nhật giá: ${dp.toLocaleString('vi-VN')}đ`,
      data: { ...course.toObject(), effectivePrice: effectiveCoursePrice(course) },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── DELETE /api/courses/:id - soft-delete (không đụng ledger / enrollment) ───
router.delete('/:id', courseWriteGuard('delete'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course || course.deletedAt) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khóa học' });
    }

    const actorId = String(req.user?.id || req.user?._id || '');
    course.deletedAt = new Date();
    course.deletedBy = actorId;
    course.status = 'archived';
    course.featured = false;
    await course.save();
    await invalidateCourseCache();

    try {
      const { writeAudit } = require('../services/auditLogService');
      await writeAudit({
        action: 'course.soft_delete',
        actorUserId: actorId,
        actorRole: req.user?.role || 'admin',
        entityType: 'course',
        entityId: String(course._id),
        courseId: course._id,
        oldValue: { status: 'published', deletedAt: null },
        newValue: { status: 'archived', deletedAt: course.deletedAt },
        ip: req.ip,
        userAgent: req.headers['user-agent'] || '',
      });
    } catch (_) { /* non-blocking */ }

    // Thông báo HV đang gắn khóa (catalog ẩn; lịch sử học/ledger giữ nguyên)
    try {
      const Student = require('../models/Student');
      const NotificationService = require('../services/NotificationService');
      const io = req.app.get('io');
      const enrolled = await Student.find({
        $or: [
          { course: course.name },
          { 'enrollments.courseName': course.name },
          { 'enrollments.courseId': course._id },
        ],
      }).select('_id').limit(500).lean();
      if (io && enrolled.length) {
        await NotificationService.send(io, {
          type: 'COURSE',
          title: 'Khóa học đã ngừng mở đăng ký',
          content: `Khóa "${course.name}" đã được ẩn khỏi catalog. Tiến độ / lịch sử học của bạn vẫn được giữ.`,
          receivers: enrolled.map((s) => String(s._id)),
          link: '/student#profile',
        });
      }
    } catch (notifyErr) {
      logger.warn('[COURSES] soft-delete notify: %s', notifyErr.message);
    }

    return res.json({
      success: true,
      message: `Đã ẩn khóa học (soft-delete): ${course.name}`,
      data: {
        _id: course._id,
        name: course.name,
        status: course.status,
        deletedAt: course.deletedAt,
      },
    });
  } catch (error) {
    logger.error('[COURSES] Delete error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/courses/:id/restore - khôi phục soft-delete ───────────────────
router.post('/:id/restore', courseWriteGuard('restore'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khóa học' });
    }
    if (!course.deletedAt) {
      return res.status(409).json({ success: false, message: 'Khóa học chưa bị xóa mềm' });
    }
    course.deletedAt = null;
    course.deletedBy = '';
    course.status = 'published';
    await course.save();
    await invalidateCourseCache();
    return res.json({
      success: true,
      message: `Đã khôi phục khóa học: ${course.name}`,
      data: course,
    });
  } catch (error) {
    logger.error('[COURSES] Restore error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/courses/seed - chỉ non-production ─────────────────────────────
router.post('/seed', courseWriteGuard('seed'), async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ success: false, message: 'Seed không được phép trên production' });
  }
  try {
    const count = await Course.countDocuments();
    if (count > 0) {
      return res.json({ success: true, message: `Đã có ${count} khóa học, bỏ qua seed.` });
    }

    const seedCourses = [
      {
        name: 'Tin Học Văn Phòng Cơ Bản',
        category: 'van-phong',
        description: 'Khóa học được thiết kế chuyên biệt cho người đi làm, giúp bạn nâng cao kỹ năng sử dụng Word, Excel và PowerPoint.',
        shortDescription: 'Word, Excel, PowerPoint cho người mới bắt đầu',
        price: 2699000,
        discountPercent: 10,
        totalSessions: 12,
        duration: '4 tuần',
        level: 'beginner',
        format: 'online-1-1',
        tools: ['Word', 'Excel', 'PowerPoint', 'Ultraviewer'],
        targetAudience: ['Người mới bắt đầu', 'Người đi làm', 'Sinh viên'],
        benefits: [
          'Học kèm 1-1, bám sát mục tiêu công việc',
          'Lịch học linh hoạt theo thời gian rảnh',
          'Có video xem lại từng buổi học',
          'Hỗ trợ 24/7 qua nhóm Zalo',
        ],
        curriculum: [
          { title: 'Buổi Đầu Làm Quen Về Máy Tính', sessions: 1, duration: '1 giờ 30 phút', topics: ['Hướng dẫn bàn phím, gõ 10 ngón tay', 'Tạo thư mục, sao chép, di chuyển file', 'Công nghệ AI vào đời sống'] },
          { title: 'Làm quen phần mềm Word', sessions: 2, duration: '3 giờ', topics: ['Gõ văn bản có dấu', 'Định dạng chữ và đoạn văn', 'Chèn hình ảnh, bảng, mục lục tự động'] },
          { title: 'Làm quen phần mềm Excel', sessions: 4, duration: '6 giờ', topics: ['Công thức cơ bản: SUM, AVERAGE, IF', 'Hàm VLOOKUP, HLOOKUP', 'Biểu đồ và Pivot Table'] },
          { title: 'Làm quen phần mềm PowerPoint', sessions: 2, duration: '3 giờ', topics: ['Thiết kế slide chuyên nghiệp', 'Hiệu ứng chuyển slide', 'Trình chiếu và xuất PDF'] },
        ],
        featured: true,
        status: 'published',
      },
      {
        name: 'Tin Học Văn Phòng Nâng Cao',
        category: 'van-phong',
        description: 'Nâng cao kỹ năng Excel, Word chuyên sâu cho người đã có kiến thức cơ bản.',
        shortDescription: 'Excel nâng cao, Word chuyên sâu, PowerPoint pro',
        price: 3499000,
        discountPercent: 0,
        totalSessions: 12,
        duration: '4 tuần',
        level: 'intermediate',
        format: 'online-1-1',
        tools: ['Excel', 'Word', 'PowerPoint'],
        targetAudience: ['Nhân viên văn phòng', 'Kế toán', 'Quản lý'],
        benefits: ['Excel nâng cao: Pivot, Macro, VBA cơ bản', 'Word: Mail Merge, Template pro', 'Chứng chỉ hoàn thành khóa học'],
        curriculum: [
          { title: 'Excel Nâng Cao', sessions: 6, duration: '9 giờ', topics: ['Hàm nâng cao: VLOOKUP, INDEX/MATCH', 'Pivot Table & Pivot Chart', 'Data Validation, Conditional Formatting'] },
          { title: 'Word Chuyên Sâu', sessions: 3, duration: '4.5 giờ', topics: ['Mail Merge', 'Template & Macro', 'Tạo form chuyên nghiệp'] },
          { title: 'PowerPoint Pro', sessions: 3, duration: '4.5 giờ', topics: ['Master Slide', 'Animation nâng cao', 'Infographic & Data Viz'] },
        ],
        featured: true,
        status: 'published',
      },
      {
        name: 'Khóa Học Sử Dụng Photoshop Cơ Bản',
        category: 'do-hoa',
        description: 'Học Photoshop từ zero đến hero, phù hợp cho người muốn chỉnh sửa ảnh và thiết kế cơ bản.',
        shortDescription: 'Chỉnh sửa ảnh, thiết kế cơ bản với Photoshop',
        price: 3200000,
        totalSessions: 10,
        duration: '3 tuần',
        level: 'beginner',
        format: 'online-1-1',
        tools: ['Adobe Photoshop', 'Canva'],
        featured: false,
        status: 'published',
      },
      {
        name: 'Chỉnh Sửa Ảnh Canva Nâng Cao',
        category: 'do-hoa',
        description: 'Thiết kế chuyên nghiệp với Canva - poster, banner, social media content.',
        shortDescription: 'Thiết kế poster, banner chuyên nghiệp bằng Canva',
        price: 1999000,
        totalSessions: 8,
        duration: '2 tuần',
        level: 'intermediate',
        format: 'online-1-1',
        tools: ['Canva Pro', 'Photopea'],
        featured: false,
        status: 'published',
      },
      {
        name: 'Khóa Học AI Video & Hình Ảnh',
        category: 'ai',
        description: 'Tạo video chuyên nghiệp và hình ảnh độc đáo chỉ trong vài phút bằng AI.',
        shortDescription: 'Dùng AI tạo video và hình ảnh chuyên nghiệp',
        price: 2499000,
        totalSessions: 8,
        duration: '2 tuần',
        level: 'beginner',
        format: 'online-1-1',
        tools: ['ChatGPT', 'Midjourney', 'DALL-E', 'CapCut'],
        featured: true,
        status: 'published',
      },
      {
        name: 'Ôn Luyện Chứng Chỉ MOS',
        category: 'chung-chi',
        description: 'Nắm vững kỹ năng tin học văn phòng theo chuẩn quốc tế Microsoft Office Specialist (MOS).',
        shortDescription: 'Chuẩn bị thi chứng nhận MOS Word, Excel, PowerPoint',
        price: 4500000,
        totalSessions: 15,
        duration: '5 tuần',
        level: 'advanced',
        format: 'online-1-1',
        tools: ['Word', 'Excel', 'PowerPoint'],
        featured: false,
        status: 'published',
      },
      {
        name: 'Cài Đặt Windows & Phần Mềm Cơ Bản',
        category: 'khac',
        description: 'Hướng dẫn cài đặt hệ điều hành Windows, driver, phần mềm cần thiết cho máy tính.',
        shortDescription: 'Cài đặt Windows, driver, phần mềm máy tính',
        price: 999000,
        totalSessions: 4,
        duration: '1 tuần',
        level: 'beginner',
        format: 'online-1-1',
        tools: ['Windows 10/11', 'Rufus', 'WinRAR'],
        featured: false,
        status: 'published',
      },
    ];

    const created = await Course.insertMany(seedCourses);
    await invalidateCourseCache();
    return res.status(201).json({
      success: true,
      message: `Seed ${created.length} khóa học thành công!`,
      data: created,
    });
  } catch (error) {
    logger.error('[COURSES] Seed error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi seed dữ liệu' });
  }
});

module.exports = router;
