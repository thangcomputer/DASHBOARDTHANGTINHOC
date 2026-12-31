const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const SystemSettings = require('../models/SystemSettings');
const blacklist = require('./tokenBlacklist');
const logger = require('../config/logger');
const { isMobileMultiSessionAuthEnabled } = require('../config/mobileMultiSessionAuth');
const { hasRealCourseEnrollment, unlockFreePortal } = require('../services/freePortal');

/** Gói tài khoản HV đã quá hạn (thiếu trường / vĩnh viễn = không hết hạn). */
function isSubscriptionExpired(student, now = Date.now()) {
  const sub = student?.subscription;
  if (!sub || sub.plan === 'lifetime' || !sub.expiresAt) return false;
  return new Date(sub.expiresAt).getTime() <= now;
}

/** HV hết hạn vẫn vào được phần 1 kèm 1 (chat, lịch, học phí) và màn gia hạn. Tự học bị chặn riêng. */
const EXPIRED_ALLOWED_PREFIXES = [
  '/api/auth/',
  '/api/subscription/my',
  '/api/settings/',
  '/api/notifications',
  '/api/mobile-push-tokens',
  '/api/center-info',
  '/api/messages',
  '/api/schedules',
  '/api/meet-classes',
  '/api/calls',
  '/api/class-room',
  '/api/invoices',
  '/api/files',
  '/api/communication-preferences',
  '/api/dewskill-classes/my-visible',
  '/api/dewskill-classes/my/',
  '/api/ai-support/packages',
  '/api/students',
  '/api/feed',
  '/api/blog',
];

function isStudentExamPath(url) {
  return /\/api\/students\/[^/]+\/exam-/.test(url);
}

const FREE_PORTAL_QUICK_ASK_PATHS = new Set([
  '/api/ai-support/status',
  '/api/ai-support/quick-ask',
  '/api/ai-support/quick-ask/feedback',
  '/api/ai-support/quick-ask/client-event',
  '/api/ai-support/packages',
  '/api/ai-support/packages/checkout',
  '/api/ai-support/packages/simulate-paid',
]);

function isAiPackagePath(url) {
  return url === '/api/ai-support/packages' || url.startsWith('/api/ai-support/packages/');
}

function normalizeRequestPath(req) {
  const raw = String(req?.originalUrl || req?.url || '').split('?')[0];
  return raw.length > 1 ? raw.replace(/\/+$/, '') : (raw || '/');
}

function isGiaSuTinHoc24hStudent(student) {
  return Boolean(student && (student.accountType === 'dewskill' || student.freePortal === true));
}

function isFreePortalRequestBlocked(req, student) {
  if (!isGiaSuTinHoc24hStudent(student) || hasRealCourseEnrollment(student)) return false;
  const url = normalizeRequestPath(req);
  if (url === '/api/evaluations/mine') return false;
  const hidden = [
    '/api/schedules',
    '/api/evaluations',
  ];
  if (hidden.some((prefix) => url === prefix || url.startsWith(`${prefix}/`))) return true;
  const unlockedAndValid = student.freeUnlocked === true
    && (!isSubscriptionExpired(student) || student._hasActiveGiaSuTinHoc24hClass === true);
  if (unlockedAndValid) return false;
  if (FREE_PORTAL_QUICK_ASK_PATHS.has(url) || isAiPackagePath(url)) return false;
  if (isStudentExamPath(url)) return true;
  const locked = [
    '/api/messages',
    '/api/assignments',
    '/api/quizzes',
    '/api/exam-results',
    '/api/proctor',
    '/api/ai-support',
    '/api/calls',
  ];
  return locked.some((prefix) => url === prefix || url.startsWith(`${prefix}/`));
}

function isAllowedWhenExpired(req, student = null) {
  const url = normalizeRequestPath(req);
  if (isStudentExamPath(url)) return false;
  if (isGiaSuTinHoc24hStudent(student) && !hasRealCourseEnrollment(student)) {
    if (FREE_PORTAL_QUICK_ASK_PATHS.has(url)) return true;
    if (url === '/api/daily-practice/my' || url.startsWith('/api/daily-practice/my/')) return true;
  }
  return EXPIRED_ALLOWED_PREFIXES.some((prefix) => url === prefix.replace(/\/$/, '') || url.startsWith(prefix));
}

const AUTH_CACHE_TTL_MS = 3000;
const AUTH_CACHE_MAX = 2000;
const authUserCache = new Map();
const mobileSessionCache = new Map();

function setBoundedCache(map, key, value) {
  if (map.size >= AUTH_CACHE_MAX) {
    let dropped = 0;
    for (const k of map.keys()) {
      map.delete(k);
      dropped += 1;
      if (dropped >= 250) break;
    }
  }
  map.set(key, { value, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
}

function getBoundedCache(map, key) {
  const entry = map.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    map.delete(key);
    return undefined;
  }
  return entry.value;
}

function invalidateAuthUserCache(userId = null) {
  if (!userId) {
    authUserCache.clear();
    mobileSessionCache.clear();
    return;
  }
  const needle = `:${String(userId)}:`;
  const suffix = `:${String(userId)}`;
  for (const k of authUserCache.keys()) {
    if (k.includes(needle)) authUserCache.delete(k);
  }
  for (const k of mobileSessionCache.keys()) {
    if (k.endsWith(suffix)) mobileSessionCache.delete(k);
  }
}

// ── authMiddleware: Xác thực JWT + Token Blacklist + Token Version ─────────────
const authMiddleware = async (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Không có token, truy cập bị từ chối',
    });
  }

  // ⭐ Fix 3: Kiểm tra Token Blacklist (token đã bị đăng xuất)
  if (await blacklist.isBlacklisted(token)) {
    return res.status(401).json({
      success: false,
      code: 'TOKEN_REVOKED',
      message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    req.accessToken = token; // Lưu token gốc để dùng khi logout
    req.tokenAudience = decoded.aud || 'legacy'; // 'public' | 'internal' | 'legacy'

    if (decoded.sid) {
      if (decoded.aud !== 'mobile' || !isMobileMultiSessionAuthEnabled()) {
        return res.status(401).json({
          success: false,
          code: 'MOBILE_SESSION_AUTH_DISABLED',
          message: 'Phiên mobile không được bật.',
        });
      }
      const useAuthCache = process.env.NODE_ENV !== 'test';
      const sidCacheKey = `${decoded.sid}:${decoded.id}`;
      let session = useAuthCache ? getBoundedCache(mobileSessionCache, sidCacheKey) : undefined;
      if (session === undefined) {
        session = await require('../services/mobileAuthSessionService').validateSession({
          sessionId: decoded.sid,
          userId: decoded.id,
          role: decoded.role,
        });
        if (useAuthCache && session) {
          setBoundedCache(mobileSessionCache, sidCacheKey, session);
        }
      }
      if (!session) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_REVOKED',
          message: 'Phiên đăng nhập không còn hợp lệ.',
        });
      }
      req.sessionId = decoded.sid;
      req.authSession = session;
    }

    if (decoded.dsid) {
      const deviceSessionService = require('../services/deviceSessionService');
      if (await deviceSessionService.isDeviceSessionRevoked(decoded.dsid)) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_REVOKED',
          message: 'Phiên thiết bị đã bị đăng xuất từ xa. Vui lòng đăng nhập lại.',
        });
      }
      req.deviceSessionId = decoded.dsid;
      deviceSessionService.touchDeviceSession(decoded.dsid, req);
    }

    if (decoded.id === 'admin') {
      const settings = await SystemSettings.findOne({ _key: 'main' }).select('adminTokenVersion').lean();
      if ((settings?.adminTokenVersion || 0) !== decoded.tokenVersion) {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_VERSION_MISMATCH',
          message: 'Tài khoản đã đăng nhập ở thiết bị khác. Phiên này đã bị vô hiệu.',
        });
      }
      req._authUserHydrated = true;
    }

    // ⭐ Fix 1: Kiểm tra tokenVersion + trạng thái tài khoản (khóa/vô hiệu)
    // Chỉ áp dụng cho user có ID thực (không phải hardcoded admin)
    if (decoded.id && decoded.id !== 'admin') {
      const useAuthCache = process.env.NODE_ENV !== 'test';
      const userCacheKey = `${decoded.role}:${decoded.id}:${decoded.tokenVersion ?? ''}`;
      let dbUser = useAuthCache ? getBoundedCache(authUserCache, userCacheKey) : undefined;
      const fromCache = dbUser !== undefined;
      if (!fromCache) {
        if (decoded.role === 'student') {
          dbUser = await Student.findById(decoded.id).select('tokenVersion status branchId branchCode accountLocked subscription aiPlan phone zalo studentCode accountType freePortal freeUnlocked enrollments.courseName enrollments.status enrollments.learningAccess enrollments.completedSessions enrollments.totalSessions avatar gender').lean();
        } else {
          dbUser = await Teacher.findById(decoded.id).select('tokenVersion status role permissions adminRole createdAt branchId branchCode avatar gender').lean();
        }
        if (dbUser && decoded.role === 'student') {
          if (
            isGiaSuTinHoc24hStudent(dbUser)
            && (dbUser.freeUnlocked !== true || isSubscriptionExpired(dbUser))
            && mongoose.connection?.readyState === 1
            && mongoose.connection?.db
          ) {
            const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');
            const now = new Date();
            const hasFullClass = await StudentGiaSuTinHoc24hClassAccess.exists({
              studentId: dbUser._id,
              accessLevel: 'full',
              isVisible: { $ne: false },
              $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
            }).catch(() => false);
            dbUser._hasActiveGiaSuTinHoc24hClass = Boolean(hasFullClass);
            if (hasFullClass && dbUser.freeUnlocked !== true) {
              dbUser.freeUnlocked = true;
              unlockFreePortal(dbUser._id).catch(() => {});
            }
          }
        }
        if (useAuthCache && dbUser) {
          setBoundedCache(authUserCache, userCacheKey, dbUser);
        }
      }

      if (dbUser) {
        req._authUserHydrated = true;
        req.user.permissions = Array.isArray(dbUser.permissions) ? [...dbUser.permissions] : (decoded.permissions || []);
        if (decoded.role !== 'student') {
          req.user.adminRole = dbUser.adminRole ?? null;
          if (dbUser.role) req.user.role = dbUser.role;
        } else {
          req.user.adminRole = dbUser.adminRole || decoded.adminRole;
        }
        if (dbUser.createdAt) req.user.createdAt = dbUser.createdAt;
        req.user.branchId = dbUser.branchId ?? null;
        req.user.branchCode = dbUser.branchCode ?? '';
        if (dbUser.avatar !== undefined) req.user.avatar = dbUser.avatar || '';
        if (dbUser.gender !== undefined) req.user.gender = dbUser.gender || '';
        if (decoded.role === 'student') {
          req.user.accountType = dbUser.accountType || (dbUser.freePortal ? 'dewskill' : 'center');
          req.user.freePortal = dbUser.freePortal === true;
          req.user.freeUnlocked = dbUser.freeUnlocked === true;
          req.user.subscription = dbUser.subscription || null;
          req.user.aiPlan = dbUser.aiPlan || null;
          if (dbUser.phone) req.user.phone = dbUser.phone;
          if (dbUser.zalo) req.user.zalo = dbUser.zalo;
          if (dbUser.studentCode) req.user.studentCode = dbUser.studentCode;
          req.user.enrollments = Array.isArray(dbUser.enrollments) ? dbUser.enrollments : [];
        }
      }

      if (!dbUser) {
        return res.status(401).json({
          success: false,
          code: 'USER_NOT_FOUND',
          message: 'Tài khoản không còn tồn tại. Vui lòng đăng nhập lại.',
        });
      }

      if (!decoded.sid && dbUser.tokenVersion !== undefined && decoded.tokenVersion !== undefined
        && dbUser.tokenVersion !== decoded.tokenVersion) {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_VERSION_MISMATCH',
          message: 'Tài khoản đã đăng nhập ở thiết bị khác. Phiên này đã bị vô hiệu.',
        });
      }

      if (decoded.role === 'student' && dbUser.accountLocked) {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_LOCKED',
          isBan: true,
          message: 'Tài khoản học viên đã bị khóa đăng nhập. Vui lòng liên hệ trung tâm.',
        });
      }

      if (decoded.role === 'student' && !dbUser._hasActiveGiaSuTinHoc24hClass && isSubscriptionExpired(dbUser) && !isAllowedWhenExpired(req, dbUser)) {
        return res.status(403).json({
          success: false,
          code: 'SUBSCRIPTION_EXPIRED',
          message: 'Tài khoản đã hết hạn. Vui lòng gia hạn hoặc nhập mã kích hoạt để tiếp tục học.',
        });
      }

      if (decoded.role === 'student' && isFreePortalRequestBlocked(req, dbUser)) {
        return res.status(403).json({
          success: false,
          code: 'FREE_PORTAL_LOCKED',
          message: 'Tính năng này đang khóa. Đăng ký gói khóa học để mở.',
        });
      }

      const sStatus = String(dbUser.status || '').toLowerCase();
      if (sStatus === 'suspended' || sStatus === 'inactive') {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_DISABLED',
          isBan: true,
          message: sStatus === 'inactive'
            ? 'Tài khoản chưa được cấp quyền đăng nhập.'
            : 'Tài khoản đã bị vô hiệu hóa.',
        });
      }
    }

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Token đã hết hạn. Vui lòng đăng nhập lại.',
      });
    }
    res.status(401).json({
      success: false,
      message: 'Token không hợp lệ hoặc đã hết hạn',
    });
  }
};

// ── isAdmin: Chỉ cho phép role 'admin' ────────────────────────────────────────
const isAdmin = (req, res, next) => {
  if (req.user && (req.user.role === 'admin' || req.user.role === 'staff')) {
    next();
  } else {
    res.status(403).json({
      success: false,
      message: 'Quyền truy cập bị từ chối: Yêu cầu quyền Admin',
    });
  }
};

// ── isTeacher: Cho phép role 'teacher' hoặc 'admin' ──────────────────────────
const isTeacher = (req, res, next) => {
  if (req.user && (req.user.role === 'teacher' || req.user.role === 'admin' || req.user.role === 'staff')) {
    next();
  } else {
    res.status(403).json({
      success: false,
      message: 'Quyền truy cập bị từ chối: Yêu cầu quyền Giảng viên',
    });
  }
};

// ── isSuperAdmin: Chỉ hardcoded admin hoặc SUPER_ADMIN (đọc từ DB) ────────────
const isSuperAdmin = async (req, res, next) => {
  if (req.user && req.user.id === 'admin') {
    return next();
  }
  try {
    if (!req.user?.id) {
      return res.status(403).json({
        success: false,
        message: 'Quyền truy cập bị từ chối: Chỉ Super Admin mới có quyền này',
      });
    }
    const user = await Teacher.findById(req.user.id).select('adminRole').lean();
    if (user?.adminRole === 'SUPER_ADMIN') {
      req.user.adminRole = 'SUPER_ADMIN';
      return next();
    }
  } catch (err) {
    logger.error('[isSuperAdmin] error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi xác thực Super Admin' });
  }
  return res.status(403).json({
    success: false,
    message: 'Quyền truy cập bị từ chối: Chỉ Super Admin mới có quyền này',
  });
};

/**
 * checkPermission(requiredPermission)
 *
 * Middleware factory kiểm tra quyền cụ thể.
 * - Hardcoded admin ('admin'): toàn quyền
 * - SUPER_ADMIN: toàn quyền
 * - STAFF: chỉ được truy cập nếu permissions[] chứa requiredPermission
 *
 * Lưu ý: permissions được fetch từ DB mỗi lần request để đảm bảo
 * phản ánh thay đổi real-time (không stale cache từ JWT)
 */
async function assertStaffPermissions(req, res, matcher) {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Chưa xác thực' });
    return false;
  }

  if (req.user.id === 'admin') return true;

  if (req.user.role !== 'admin' && req.user.role !== 'staff') {
    res.status(403).json({
      success: false,
      message: '403 Forbidden: Yêu cầu quyền Admin/Staff',
    });
    return false;
  }

  const user = await Teacher.findById(req.user.id).select('adminRole permissions role').lean();
  if (!user) {
    res.status(404).json({ success: false, message: 'Tài khoản không tồn tại' });
    return false;
  }

  if (user.adminRole === 'SUPER_ADMIN') {
    req.user.adminRole = 'SUPER_ADMIN';
    req.user.permissions = user.permissions || [];
    return true;
  }

  // HIGH_ADMIN: có quyền rộng nhưng KHÔNG bypass - phải check permissions
  if (user.adminRole === 'HIGH_ADMIN') {
    req.user.adminRole = 'HIGH_ADMIN';
    const perms = Array.isArray(user.permissions) ? user.permissions : [];
    req.user.permissions = perms;
    if (!matcher(perms)) {
      res.status(403).json({
        success: false,
        message: '403 Forbidden: Bạn không có quyền thực hiện thao tác này.',
      });
      return false;
    }
    return true;
  }

  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  if (!matcher(perms)) {
    res.status(403).json({
      success: false,
      message: '403 Forbidden: Bạn không có quyền thực hiện thao tác này. Liên hệ Super Admin để được cấp quyền.',
    });
    return false;
  }

  req.user.adminRole = user.adminRole;
  req.user.permissions = perms;
  return true;
}

/** Kiểm tra quyền STAFF/admin (boolean) - dùng trong handler đa vai trò. */
async function userHasPermission(reqUser, requiredPermission) {
  if (!reqUser) return false;
  if (reqUser.id === 'admin') return true;
  if (reqUser.role !== 'admin' && reqUser.role !== 'staff') return false;
  try {
    const user = await Teacher.findById(reqUser.id).select('adminRole permissions').lean();
    if (!user) return false;
    if (user.adminRole === 'SUPER_ADMIN') return true;
    if (user.adminRole === 'HIGH_ADMIN') {
      return Array.isArray(user.permissions) && user.permissions.includes(requiredPermission);
    }
    return Array.isArray(user.permissions) && user.permissions.includes(requiredPermission);
  } catch {
    return false;
  }
}

const checkPermission = (requiredPermission) => {
  return async (req, res, next) => {
    try {
      const ok = await assertStaffPermissions(
        req,
        res,
        (perms) => perms.includes(requiredPermission),
      );
      // Phase 8.11/8.12 - shadow observe / dual-check ONLY (never changes ok / HTTP / next)
      try {
        const { observeLiveStaffGate } = require('../services/rbacParity/observe');
        observeLiveStaffGate(req, {
          liveDecision: ok ? 'ALLOW' : 'DENY',
          livePermission: requiredPermission,
          evidenceChannel: 'RUNTIME',
          scopeOk: req.soakScopeOk !== false,
          ownershipOk: req.soakOwnershipOk !== false,
          branchClass: req.soakBranchClass || null,
          ownerClass: req.soakOwnerClass || null,
          action: req.soakAction || null,
        });
      } catch {
        /* observer must never break LIVE auth */
      }
      try {
        const { dualCheckLiveStaffGate } = require('../services/rbacParity/dualCheck');
        dualCheckLiveStaffGate(req, {
          liveDecision: ok ? 'ALLOW' : 'DENY',
          livePermission: requiredPermission,
          evidenceChannel: 'RUNTIME',
          scopeOk: req.soakScopeOk !== false,
          ownershipOk: req.soakOwnershipOk !== false,
          branchClass: req.soakBranchClass || null,
          ownerClass: req.soakOwnerClass || null,
          action: req.soakAction || null,
        });
      } catch {
        /* dual-check must never break LIVE auth */
      }
      if (ok) next();
    } catch (err) {
      logger.error('[checkPermission] error:', err);
      return res.status(500).json({ success: false, message: 'Lỗi kiểm tra quyền' });
    }
  };
};

/** STAFF cần ít nhất một trong các quyền (OR). */
const checkAnyPermission = (...requiredPermissions) => {
  const list = requiredPermissions.flat().filter(Boolean);
  return async (req, res, next) => {
    try {
      const ok = await assertStaffPermissions(
        req,
        res,
        (perms) => list.some((p) => perms.includes(p)),
      );
      try {
        const { observeLiveStaffGate } = require('../services/rbacParity/observe');
        observeLiveStaffGate(req, {
          liveDecision: ok ? 'ALLOW' : 'DENY',
          livePermissions: list,
          evidenceChannel: 'RUNTIME',
          scopeOk: req.soakScopeOk !== false,
          ownershipOk: req.soakOwnershipOk !== false,
          branchClass: req.soakBranchClass || null,
          ownerClass: req.soakOwnerClass || null,
          action: req.soakAction || null,
        });
      } catch {
        /* observer must never break LIVE auth */
      }
      try {
        const { dualCheckLiveStaffGate } = require('../services/rbacParity/dualCheck');
        dualCheckLiveStaffGate(req, {
          liveDecision: ok ? 'ALLOW' : 'DENY',
          livePermissions: list,
          evidenceChannel: 'RUNTIME',
          scopeOk: req.soakScopeOk !== false,
          ownershipOk: req.soakOwnershipOk !== false,
          branchClass: req.soakBranchClass || null,
          ownerClass: req.soakOwnerClass || null,
          action: req.soakAction || null,
        });
      } catch {
        /* dual-check must never break LIVE auth */
      }
      if (ok) next();
    } catch (err) {
      logger.error('[checkAnyPermission] error:', err);
      return res.status(500).json({ success: false, message: 'Lỗi kiểm tra quyền' });
    }
  };
};

/**
 * branchFilter - Middleware tự động giới hạn dữ liệu theo chi nhánh
 *
 * Gắn req.branchFilter vào request:
 * - SUPER_ADMIN / hardcoded admin: {}  (không lọc → toàn bộ dữ liệu)
 * - STAFF: { branchId: <ID chi nhánh của nhân viên> }
 *
 * Các route dùng: Student.find({ ...req.branchFilter, ... })
 */
// ── branchFilter - Middleware tự động giới hạn dữ liệu theo chi nhánh
// Phase 15–16: Super Admin co the gui X-Tenant-Id / tenant_id de gioi han theo tenant
const branchFilter = async (req, res, next) => {
  try {
    // Hardcoded admin
    if (!req.user || req.user.id === 'admin') {
      const qBranch = req.query.branch_id || req.query.branchId;
      if (qBranch && qBranch !== 'all' && qBranch !== '') {
        req.branchFilter = { branchId: qBranch };
      } else {
        req.branchFilter = {};
      }
      await applyTenantScopeIfAny(req);
      return next();
    }

    if (req.user.role === 'admin' || req.user.role === 'staff') {
      const user = await Teacher.findById(req.user.id)
        .select('adminRole branchId branchCode')
        .lean();

      if (!user) {
        req.branchFilter = {};
        await applyTenantScopeIfAny(req);
        return next();
      }

      // SUPER_ADMIN & HIGH_ADMIN: toàn hệ thống trong tenant hiện tại (có thể thu hẹp bằng ?branch_id),
      // vẫn kiểm tra chi tiết từng thao tác qua checkPermission(user.permissions) cho HIGH_ADMIN.
      // SUPPORT: scoped theo branch như STAFF (không mở student/finance toàn hệ)
      const isActuallySuper = user.adminRole === 'SUPER_ADMIN';
      const isHighAdmin = user.adminRole === 'HIGH_ADMIN';
      const isSupport = user.adminRole === 'SUPPORT';
      const qBranch = req.query.branch_id || req.query.branchId;

      if (isActuallySuper || isHighAdmin) {
        if (qBranch && qBranch !== 'all' && qBranch !== '') {
          req.branchFilter = { branchId: qBranch };
        } else {
          req.branchFilter = {};
        }
      } else if (isSupport || user.branchId) {
        if (!user.branchId) {
          req.branchFilter = { branchId: null };
        } else {
          req.branchFilter = { branchId: user.branchId };
          req.userBranchId = user.branchId;
          req.userBranchCode = user.branchCode || '';
        }
      } else {
        // Admin/staff không có branchId và không phải Super/High - an toàn: không thấy data
        req.branchFilter = { branchId: null };
      }
    } else {
      req.branchFilter = {};
    }
    await applyTenantScopeIfAny(req);
    next();
  } catch (err) {
    if (err?.code === 'INVALID_TENANT' || err?.message === 'INVALID_TENANT') {
      return res.status(400).json({ success: false, message: 'X-Tenant-Id / tenant_id không hợp lệ hoặc đã bị khóa' });
    }
    logger.error('[branchFilter] error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi xác thực phạm vi chi nhánh. Thử lại sau.' });
  }
};

async function applyTenantScopeIfAny(req) {
  const isPlatformAdmin =
    req.user?.id === 'admin' || req.user?.adminRole === 'SUPER_ADMIN' || req.user?.adminRole === 'HIGH_ADMIN';
  if (!isPlatformAdmin) return;

  const raw =
    req.headers['x-tenant-id'] ||
    req.query.tenant_id ||
    req.query.tenantId ||
    '';
  if (!raw || raw === 'all') {
    req.tenant = null;
    req.tenantScope = null;
    return;
  }

  const mongoose = require('mongoose');
  // Soft-ignore: tenant cũ trong localStorage / ID sai không được làm sập toàn bộ API (400 spam).
  // Client sẽ tự xóa selected_tenant_id khi nhận header gợi ý.
  if (!mongoose.Types.ObjectId.isValid(String(raw))) {
    logger.warn({ raw }, '[Tenant] ignore invalid X-Tenant-Id');
    req.tenant = null;
    req.tenantScope = null;
    req.ignoredInvalidTenant = String(raw);
    return;
  }

  const Tenant = require('../models/Tenant');
  const tenantService = require('../services/tenantService');
  const tenant = await Tenant.findById(raw).lean();
  if (!tenant || tenant.status === 'suspended') {
    logger.warn({ raw, status: tenant?.status }, '[Tenant] ignore missing/suspended tenant');
    req.tenant = null;
    req.tenantScope = null;
    req.ignoredInvalidTenant = String(raw);
    return;
  }

  const branchIds = await tenantService.resolveBranchIdsForTenant(tenant._id);
  req.tenant = tenant;
  req.tenantScope = { tenantId: tenant._id, branchIds };

  const idStrs = branchIds.map((id) => String(id));
  if (!req.branchFilter) req.branchFilter = {};

  if (req.branchFilter.branchId && !req.branchFilter.branchId.$in) {
    if (!idStrs.includes(String(req.branchFilter.branchId))) {
      req.branchFilter = { branchId: null };
    }
  } else if (!req.branchFilter.branchId) {
    req.branchFilter = {
      branchId: { $in: branchIds.length ? branchIds : [null] },
    };
  }
}

/**
 * requireInternalToken - Chặn token public truy cập API quản trị
 * Áp dụng sau authMiddleware trên các route nhạy cảm (staff/admin routes)
 */
const requireInternalToken = (req, res, next) => {
  // Chỉ token cấp bởi /api/auth/login/internal mới vào được khu quản trị.
  // Token 'public' và token legacy (ký trước khi có claim aud) đều bị chặn.
  if (req.tokenAudience === 'internal') return next();
  return res.status(403).json({
    success: false,
    code: 'INTERNAL_TOKEN_REQUIRED',
    message: 'Token không hợp lệ cho khu vực quản trị. Vui lòng đăng nhập qua cổng nội bộ (/admin/login).',
  });
};

/**
 * isHighAdminOrAbove - Cho phép HIGH_ADMIN hoặc SUPER_ADMIN
 * Dùng cho các route quản lý staff nhưng không yêu cầu SUPER_ADMIN
 */
const isHighAdminOrAbove = async (req, res, next) => {
  if (req.user && req.user.id === 'admin') return next();
  try {
    if (!req.user?.id) {
      return res.status(403).json({ success: false, message: 'Quyền truy cập bị từ chối' });
    }
    const user = await Teacher.findById(req.user.id).select('adminRole').lean();
    if (user?.adminRole === 'SUPER_ADMIN' || user?.adminRole === 'HIGH_ADMIN') {
      req.user.adminRole = user.adminRole;
      return next();
    }
  } catch (err) {
    logger.error('[isHighAdminOrAbove] error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi xác thực quyền' });
  }
  return res.status(403).json({ success: false, message: 'Quyền truy cập bị từ chối: Yêu cầu Admin cấp cao hoặc Super Admin' });
};

module.exports = {
  authMiddleware,
  invalidateAuthUserCache,
  isAdmin,
  isTeacher,
  isSuperAdmin,
  isHighAdminOrAbove,
  checkPermission,
  checkAnyPermission,
  userHasPermission,
  branchFilter,
  requireInternalToken,
  isSubscriptionExpired,
  isAllowedWhenExpired,
  isFreePortalRequestBlocked,
};
