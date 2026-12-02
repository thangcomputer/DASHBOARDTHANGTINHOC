/**
 * uploadsAuth - Bảo vệ /uploads (trừ asset brand công khai).
 * Chấp nhận: Authorization Bearer | query access_token
 */
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const blacklist = require('./tokenBlacklist');
const logger = require('../config/logger');
const FileAsset = require('../models/FileAsset');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Message = require('../models/Message');
const Group = require('../models/Group');
const { canAccessDirectConversation } = require('../utils/messagingRoles');

/** Thư mục công khai (logo, popup marketing, avatar) - không cần đăng nhập */
const PUBLIC_UPLOAD_PREFIXES = [
  '/logo/',
  '/favicon/',
  '/popup/',
  '/images/',
  '/avatars/', // ảnh đại diện - <img> không gửi Bearer → cần public giống /images/
  '/invoice_logo/',
  '/feed/',
  '/blog/', // ảnh/file tin tức - cần public để <img> trong HTML hiển thị
  '/center-info/', // logo/banner/gallery Thông tin trung tâm - <img> không gửi Bearer
];

function isPublicUploadPath(urlPath) {
  const p = String(urlPath || '').split('?')[0];
  const normalized = p.startsWith('/') ? p : `/${p}`;
  if (normalized.split('/').includes('..')) return false;
  // express.static mounts at /uploads so req.path is relative like /messages/...
  return PUBLIC_UPLOAD_PREFIXES.some((prefix) => normalized === prefix.slice(0, -1) || normalized.startsWith(prefix));
}

function canReadCertificationSubmission(asset, payload) {
  if (!asset || asset.relatedType !== 'certification_submission') return true;
  const role = String(payload?.role || '').toLowerCase();
  const userId = String(payload?.id || payload?.userId || payload?._id || '');
  if (new Set(['admin', 'staff', 'teacher']).has(role)) return true;
  return Boolean(userId) && String(asset.uploadedBy) === userId;
}

async function uploadsAuthMiddleware(req, res, next) {
  try {
    if (isPublicUploadPath(req.path)) return next();

    const header = req.header('Authorization') || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const queryToken = typeof req.query.access_token === 'string' ? req.query.access_token.trim() : '';
    const token = bearer || queryToken;

    if (!token) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(401).json({ success: false, message: 'Cần đăng nhập để tải tệp này' });
    }

    if (await blacklist.isBlacklisted(token)) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(401).json({ success: false, code: 'TOKEN_REVOKED', message: 'Phiên đã hết hạn' });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const uid = String(payload?.id || payload?.userId || payload?._id || '');
    const role = String(payload?.role || '').toLowerCase();
    let actor = {
      id: uid,
      _id: uid,
      role,
      adminRole: payload?.adminRole || null,
    };

    if (uid && uid !== 'admin' && mongoose.connection?.readyState === 1) {
      const dbUser = role === 'student'
        ? await Student.findById(uid).select('tokenVersion status accountLocked freePortal freeUnlocked').lean()
        : await Teacher.findById(uid).select('tokenVersion status role adminRole').lean();
      if (!dbUser) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(401).json({ success: false, code: 'USER_NOT_FOUND', message: 'Tài khoản không còn tồn tại' });
      }
      if (!payload.sid && dbUser.tokenVersion !== undefined && payload.tokenVersion !== undefined
        && dbUser.tokenVersion !== payload.tokenVersion) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(401).json({ success: false, code: 'TOKEN_VERSION_MISMATCH', message: 'Phiên đã bị vô hiệu' });
      }
      const st = String(dbUser.status || '').toLowerCase();
      if (st === 'suspended' || st === 'inactive' || (role === 'student' && (dbUser.accountLocked || (dbUser.freePortal === true && dbUser.freeUnlocked !== true)))) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(403).json({ success: false, message: 'Tài khoản không có quyền truy cập tệp này' });
      }
      if (role !== 'student') {
        actor.adminRole = dbUser.adminRole ?? null;
        if (dbUser.role) actor.role = dbUser.role;
      }
    }

    const asset = mongoose.connection?.readyState === 1
      ? await FileAsset.findOne({
        url: `/uploads${req.path}`,
        status: 'active',
      }).select('uploadedBy relatedType expiresAt').lean()
      : null;
    if (asset?.expiresAt && new Date(asset.expiresAt).getTime() <= Date.now()) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).json({ success: false, message: 'Tệp không còn khả dụng' });
    }
    if (!canReadCertificationSubmission(asset, payload)) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(403).json({ success: false, message: 'Bạn không có quyền tải tệp này' });
    }

    if (String(req.path || '').startsWith('/messages/') && mongoose.connection?.readyState === 1) {
      res.setHeader('Cache-Control', 'no-store');
      const isSuperAdmin = uid === 'admin' || String(actor.adminRole || '').toUpperCase() === 'SUPER_ADMIN';
      if (!isSuperAdmin && !(asset?.uploadedBy && String(asset.uploadedBy) === uid)) {
        const msg = await Message.findOne({
          fileUrl: { $in: [`/uploads${req.path}`, String(req.path || '')] },
        }).select('conversationId isGroup groupId senderId receiverId').lean();
        if (!msg) {
          return res.status(403).json({ success: false, message: 'Bạn không có quyền tải tệp tin nhắn này' });
        }
        let allowed = String(msg.senderId) === uid || String(msg.receiverId) === uid;
        if (!allowed && msg.isGroup && msg.groupId) {
          const grp = await Group.findById(msg.groupId).select('participants').lean();
          allowed = Boolean(grp?.participants?.some((p) => String(p.userId) === uid));
        } else if (!allowed && msg.conversationId && !String(msg.conversationId).startsWith('group_')) {
          allowed = canAccessDirectConversation(msg.conversationId, actor);
        }
        if (!allowed) {
          return res.status(403).json({ success: false, message: 'Bạn không có quyền tải tệp của hội thoại này' });
        }
      }
    }
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(401).json({ success: false, code: 'TOKEN_EXPIRED', message: 'Token hết hạn' });
    }
    logger.warn('[UPLOADS] auth failed:', err.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(401).json({ success: false, message: 'Token không hợp lệ' });
  }
}

module.exports = {
  uploadsAuthMiddleware,
  isPublicUploadPath,
  canReadCertificationSubmission,
  PUBLIC_UPLOAD_PREFIXES,
};
