'use strict';

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Schedule = require('../models/Schedule');
const AttendanceMakeupRequest = require('../models/AttendanceMakeupRequest');
const { authMiddleware, branchFilter } = require('../middleware/auth');
const { canAccessBranch, resolveStrictBranchFilter } = require('../middleware/branchAccessHelper');
const { completeScheduleAttendance } = require('../services/attendanceService');
const { writeAudit } = require('../services/auditLogService');
const NotificationService = require('../services/NotificationService');

function blockSupport(req, res) {
  if (String(req.user?.adminRole || '').toUpperCase() === 'SUPPORT') {
    res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền thao tác yêu cầu điểm danh bù' });
    return true;
  }
  return false;
}

// POST /api/attendance-makeup-requests
router.post('/', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const role = String(req.user?.role || '').toLowerCase();
    if (!['teacher', 'admin', 'staff'].includes(role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền gửi yêu cầu điểm danh bù' });
    }

    const {
      scheduleId,
      requestType = 'makeup',
      reason = '',
      substituteTeacherId = null,
      proposedDate = null,
      proposedStartTime = '',
      proposedEndTime = '',
    } = req.body || {};

    if (!scheduleId || !mongoose.Types.ObjectId.isValid(String(scheduleId))) {
      return res.status(400).json({ success: false, message: 'Thiếu hoặc sai scheduleId' });
    }

    const schedule = await Schedule.findById(scheduleId).lean();
    if (!schedule) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lịch học' });
    }

    if (role === 'teacher' && String(schedule.teacherId) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Chỉ được gửi yêu cầu điểm danh bù cho buổi dạy của mình' });
    }
    if ((role === 'admin' || role === 'staff') && !canAccessBranch(req, schedule.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền thao tác lịch học chi nhánh khác' });
    }
    if (schedule.status === 'completed') {
      return res.status(409).json({ success: false, code: 'ALREADY_COMPLETED', message: 'Buổi học đã hoàn thành điểm danh' });
    }
    if (['cancelled', 'canceled', 'no_show'].includes(String(schedule.status || '').toLowerCase())) {
      return res.status(409).json({ success: false, code: 'SCHEDULE_CANCELLED', message: 'Buổi học đã bị hủy, không thể gửi yêu cầu điểm danh bù' });
    }

    const existingPending = await AttendanceMakeupRequest.findOne({
      scheduleId: schedule._id,
      status: 'pending',
    }).lean();
    if (existingPending) {
      return res.status(409).json({
        success: false,
        code: 'MAKEUP_REQUEST_ALREADY_PENDING',
        message: 'Đã có yêu cầu điểm danh bù đang chờ duyệt cho buổi học này',
        data: existingPending,
      });
    }

    const safeType = ['makeup', 'substitute', 'late_attendance'].includes(requestType)
      ? requestType
      : 'makeup';

    const doc = await AttendanceMakeupRequest.create({
      scheduleId: schedule._id,
      studentId: schedule.studentId || null,
      studentName: schedule.studentName || '',
      teacherId: schedule.teacherId,
      teacherName: schedule.teacherName || req.user?.name || '',
      substituteTeacherId: substituteTeacherId && mongoose.Types.ObjectId.isValid(String(substituteTeacherId))
        ? substituteTeacherId
        : null,
      course: schedule.course || '',
      branchId: schedule.branchId || null,
      requestType: safeType,
      reason: String(reason || '').slice(0, 1000),
      proposedDate: proposedDate ? new Date(proposedDate) : null,
      proposedStartTime: String(proposedStartTime || ''),
      proposedEndTime: String(proposedEndTime || ''),
      status: 'pending',
    });

    const io = req.app?.get?.('io');
    if (io) {
      const updatedSchedulePayload = {
        ...schedule,
        makeupRequestPending: true,
        makeupRequestStatus: 'pending',
        makeupRequestId: String(doc._id),
        makeupRequestedAt: doc.createdAt,
      };
      if (schedule.teacherId) {
        io.to(String(schedule.teacherId)).emit('schedule:updated', updatedSchedulePayload);
      }
      io.to('ALL_ADMIN').emit('schedule:updated', updatedSchedulePayload);
      if (schedule.branchId) {
        io.to(`ALL_ADMIN_${String(schedule.branchId)}`).emit('schedule:updated', updatedSchedulePayload);
      }
      NotificationService.notifyAdmins(
        io,
        'Yêu cầu điểm danh bù mới',
        `GV ${doc.teacherName || 'Giảng viên'} gửi yêu cầu (${safeType}) cho HV ${doc.studentName || ''}.`,
        {
          type: 'attendance_makeup_request',
          requestId: String(doc._id),
          scheduleId: String(schedule._id),
          studentId: String(schedule.studentId || ''),
        },
      ).catch(() => {});
    }

    return res.status(201).json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// GET /api/attendance-makeup-requests
router.get('/', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const role = String(req.user?.role || '').toLowerCase();
    const filter = {};
    if (role === 'teacher') {
      filter.teacherId = req.user.id;
    } else if (role === 'admin' || role === 'staff') {
      const { denied, filter: bf } = resolveStrictBranchFilter(req);
      if (denied) return res.json({ success: true, data: [] });
      if (bf.branchId) filter.branchId = bf.branchId;
      const qBranch = req.query.branchId || req.query.branch_id;
      if (qBranch && qBranch !== 'all' && !req.userBranchId) {
        if (!canAccessBranch(req, qBranch)) {
          return res.status(403).json({ success: false, message: 'Không có quyền xem yêu cầu chi nhánh khác' });
        }
        filter.branchId = qBranch;
      }
    } else {
      return res.status(403).json({ success: false, message: 'Không có quyền truy cập' });
    }

    if (req.query.status && req.query.status !== 'all') {
      filter.status = String(req.query.status).trim();
    }

    const items = await AttendanceMakeupRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    return res.json({ success: true, data: items });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/attendance-makeup-requests/:id/review
router.put('/:id/review', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const role = String(req.user?.role || '').toLowerCase();
    if (!['admin', 'staff'].includes(role)) {
      return res.status(403).json({ success: false, message: 'Chỉ Admin/Staff mới được duyệt yêu cầu điểm danh bù' });
    }

    const reqDoc = await AttendanceMakeupRequest.findById(req.params.id);
    if (!reqDoc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy yêu cầu điểm danh bù' });
    }
    if (!canAccessBranch(req, reqDoc.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền duyệt yêu cầu chi nhánh khác' });
    }
    if (reqDoc.status !== 'pending') {
      return res.status(409).json({
        success: false,
        code: 'MAKEUP_REQUEST_ALREADY_REVIEWED',
        message: `Yêu cầu đã ở trạng thái "${reqDoc.status}"`,
      });
    }

    const { decision, reviewNote = '', finalizeAttendance = true } = req.body || {};
    const dec = String(decision || '').toLowerCase();
    if (!['approve', 'reject'].includes(dec)) {
      return res.status(400).json({ success: false, message: 'decision phải là "approve" hoặc "reject"' });
    }

    let attendanceResult = null;
    if (dec === 'approve' && finalizeAttendance !== false) {
      const schedule = await Schedule.findById(reqDoc.scheduleId).lean();
      if (schedule && schedule.status === 'scheduled') {
        attendanceResult = await completeScheduleAttendance({
          schedule,
          actor: {
            id: String(req.user?.id || req.user?._id || ''),
            role,
            name: String(req.user?.name || 'Admin'),
          },
          forceAdminMakeup: true,
          note: reviewNote || reqDoc.reason || undefined,
          attendanceStatus: reqDoc.requestType === 'substitute' ? 'substitute' : 'makeup',
          sessionType: reqDoc.requestType === 'substitute' ? 'substitute' : 'makeup',
          substituteTeacherId: reqDoc.substituteTeacherId || null,
          io: req.app?.get?.('io') || null,
        });
      }
    }

    reqDoc.status = dec === 'approve' ? 'approved' : 'rejected';
    reqDoc.reviewedById = String(req.user?.id || req.user?._id || '');
    reqDoc.reviewedByName = String(req.user?.name || 'Admin');
    reqDoc.reviewedAt = new Date();
    reqDoc.reviewNote = String(reviewNote || '').slice(0, 500);
    await reqDoc.save();

    await writeAudit({
      action: 'attendance_makeup.reviewed',
      actorUserId: String(req.user?.id || req.user?._id || ''),
      actorRole: role,
      branchId: reqDoc.branchId || null,
      entityType: 'AttendanceMakeupRequest',
      entityId: String(reqDoc._id),
      studentId: reqDoc.studentId || null,
      teacherId: reqDoc.teacherId || null,
      oldValue: { status: 'pending' },
      newValue: { status: reqDoc.status, reviewNote: reqDoc.reviewNote },
    }).catch(() => {});

    const io = req.app?.get?.('io');
    if (io && reqDoc.teacherId) {
      const baseSch = attendanceResult?.schedule
        ? (typeof attendanceResult.schedule.toObject === 'function'
          ? attendanceResult.schedule.toObject()
          : attendanceResult.schedule)
        : { _id: reqDoc.scheduleId };
      io.to(String(reqDoc.teacherId)).emit('schedule:updated', {
        ...baseSch,
        _id: reqDoc.scheduleId,
        makeupRequestPending: false,
        makeupRequestStatus: reqDoc.status,
        makeupRequestId: String(reqDoc._id),
      });
      if (dec === 'reject') {
        NotificationService.send(io, {
          type: 'SCHEDULE',
          title: 'Yêu cầu điểm danh bù không được duyệt',
          content: reqDoc.reviewNote
            ? `Yêu cầu điểm danh bù cho HV ${reqDoc.studentName || ''} bị từ chối. Lý do: ${reqDoc.reviewNote}`
            : `Yêu cầu điểm danh bù cho HV ${reqDoc.studentName || ''} không được duyệt.`,
          receivers: String(reqDoc.teacherId),
          payload: {
            kind: 'attendance_makeup_rejected',
            requestId: String(reqDoc._id),
            scheduleId: String(reqDoc.scheduleId),
          },
          link: '/teacher#schedule',
        }).catch(() => {});
      }
    }

    return res.json({
      success: true,
      data: reqDoc,
      schedule: attendanceResult?.schedule || null,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

module.exports = router;
