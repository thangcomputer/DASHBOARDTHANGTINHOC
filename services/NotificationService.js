const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const logger = require('../config/logger');
const mobilePushService = require('./mobilePushService');
const { emitToRooms } = require('../utils/realtimeEmit');

class NotificationService {
  /**
   * Centralized Notification Sender
   * @param {Object} io - Socket.io instance
   * @param {Object} options - Notification details
   * @param {String} options.type - 'SYSTEM', 'COURSE', 'FINANCE', 'EVALUATION', 'MESSAGE', 'EXAM', etc.
   * @param {String} options.title
   * @param {String} options.content
   * @param {String} [options.sender_id] - User ID or 'SYSTEM'
   * @param {Array<String>|String} options.receivers - e.g., ['id1', 'id2'], 'GLOBAL', 'ALL_ADMIN', 'ALL_TEACHER'
   * @param {Object} [options.payload] - Additional data (e.g. courseId, messageId)
   * @param {String} [options.link] - Deep link for the notification
   */
  static async send(io, { type, title, content, sender_id = 'SYSTEM', receivers, payload = {}, link = '' }) {
    try {
      // Normalize & deduplicate receivers
      const receiversArr = [
        ...new Set((Array.isArray(receivers) ? receivers : [receivers]).filter(Boolean).map(String)),
      ];

      // Save to database
      const newNotification = await Notification.create({
        type,
        title,
        content,
        sender_id,
        receivers: receiversArr,
        payload,
        path: link, // Save link as path
      });

      // Fire Socket.io event based on receivers
      if (io) {
        // Construct the client-side data object
        const socketData = {
          _id: newNotification._id,
          type: type.toLowerCase(),
          title,
          message: content,
          time: new Date(),
          payload,
          path: link, // Send as path for frontend navigate(n.path)
          read: false
        };

        if (receiversArr.includes('GLOBAL')) {
          const globalRooms = ['ALL_ADMIN', 'ALL_STAFF', 'ALL_SUPPORT', 'ALL_TEACHER', 'ALL_STUDENT'];
          emitToRooms(io, globalRooms, 'RECEIVE_NOTIFICATION', socketData);
          emitToRooms(io, ['ALL_ADMIN'], 'data:refresh', { type: 'global' });
          emitToRooms(io, globalRooms, 'new-notification');
        } else {
          const broadcastRooms = [];
          const directUserIds = [];
          receiversArr.forEach((receiver) => {
            if (/^(ALL_|GLOBAL$|ALL$)/.test(receiver)) {
              broadcastRooms.push(receiver);
            } else {
              directUserIds.push(receiver);
            }
          });
          if (broadcastRooms.length) {
            emitToRooms(io, broadcastRooms, 'RECEIVE_NOTIFICATION', socketData);
          }
          directUserIds.forEach((receiverId) => {
            io.to(receiverId).emit('RECEIVE_NOTIFICATION', { ...socketData, userId: receiverId });
          });

          const refreshRooms = [...broadcastRooms, ...directUserIds];
          if (refreshRooms.some((r) => r.startsWith('ALL_ADMIN_'))) {
            refreshRooms.push('ALL_SUPER_ADMIN');
          }
          emitToRooms(io, refreshRooms, 'data:refresh', { type: 'notification' });
          emitToRooms(io, refreshRooms, 'new-notification');
        }
      }

      mobilePushService.dispatchToReceivers(receiversArr, {
        type,
        title,
        content,
        payload,
        notificationId: String(newNotification._id),
      });
      return newNotification;
    } catch (error) {
      logger.error('[NotificationService] Send error:', error);
      throw error;
    }
  }

  /**
   * Xóa thông báo ghi chú lịch khi học viên xóa ghi chú - chuông GV mất realtime.
   */
  static async retractStudentScheduleNotes(io, {
    scheduleId,
    teacherId,
    studentName = '',
    dateLabel = '',
  } = {}) {
    const sid = String(scheduleId || '');
    if (!sid) return [];
    const idVariants = [sid];
    if (mongoose.Types.ObjectId.isValid(sid)) {
      try {
        idVariants.push(new mongoose.Types.ObjectId(sid));
      } catch { /* ignore */ }
    }
    const filter = {
      $or: [
        { 'payload.kind': 'student_schedule_note', 'payload.scheduleId': { $in: idVariants } },
        { title: { $regex: 'Ghi chú mới từ học viên' }, 'payload.scheduleId': { $in: idVariants } },
      ],
    };
    let docs = [];
    try {
      docs = await Notification.find(filter).select('_id').lean();
      if (docs.length) {
        await Notification.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
      }
    } catch (error) {
      logger.error('[NotificationService] Retract student notes error:', error);
    }
    const ids = docs.map((d) => String(d._id));
    if (io && teacherId) {
      const payload = {
        ids,
        scheduleId: sid,
        kind: 'student_schedule_note',
        studentName: String(studentName || ''),
        dateLabel: String(dateLabel || ''),
      };
      const tid = String(teacherId);
      emitToRooms(io, [tid, `teacher_${tid}`], 'notification:removed', payload);
    }
    return ids;
  }

  /**
   * Helper to notify all admins
   */
  static async notifyAdmins(io, title, content, payload = {}, link = '') {
    return this.send(io, {
      type: 'SYSTEM',
      title,
      content,
      receivers: 'ALL_ADMIN',
      payload,
      link
    });
  }

  /**
   * Helper to notify branch staff + super admins only
   */
  static async notifyBranchAdmins(io, { branchId, title, content, payload = {}, link = '' }) {
    const receivers = ['ALL_SUPER_ADMIN'];
    if (branchId) {
      receivers.push(`ALL_ADMIN_${branchId}`);
      receivers.push('ALL_ADMIN');
    } else {
      receivers.push('ALL_ADMIN');
    }
    return this.send(io, {
      type: 'SYSTEM',
      title,
      content,
      receivers,
      payload,
      link
    });
  }
}

module.exports = NotificationService;
