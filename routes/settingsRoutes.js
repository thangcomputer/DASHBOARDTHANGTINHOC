const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const SystemSettings = require('../models/SystemSettings');
const FreePortalSubmission = require('../models/FreePortalSubmission');
const { hasRealCourseEnrollment } = require('../services/freePortal');
const { buildPopupUpdates, resolveLoginPopup } = require('../services/loginPopup');
const { verifyAdminPassword } = require('../utils/adminPassword');
const { authMiddleware, userHasPermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../constants/permissions');
const logger = require('../config/logger');
const { normalizeMulterFile } = require('../utils/escapeRegex');
const {
  getMergedExamCatalog,
  normalizeCustomList,
  sanitizeCustomExamSubjectEntry,
  isExcludedExamSubjectId,
  BUILTIN_EXAM_SUBJECT_IDS,
} = require('../services/examSubjectCatalog');
const { getCachedSettings, invalidateSettingsCache } = require('../services/settingsCache');
const { emitSystemWide } = require('../utils/realtimeEmit');
const { policyShadowSettings } = require('../middleware/policyShadowSettings');
const { settingsCutoverGate } = require('../middleware/settingsCutoverGate');
const { destructiveResetGuard, isDestructiveResetAllowed } = require('../middleware/destructiveResetGuard');
const { resolveExamBankAccess } = require('../services/examAttemptService');
const {
  sanitizeStudentExamFilesPayload,
  buildStudentExamFileUpdates,
} = require('../utils/studentExamFiles');
const {
  LOGO_UPLOAD_TARGETS,
  FAVICON_UPLOAD_KINDS,
  normalizeLogoTarget,
  normalizeFaviconKind,
  sanitizeBrandAssetUrl,
  extractPublicBrandingFields,
} = require('../shared/branding/brandAssets.cjs');
const {
  sanitizeSeasonalConfig,
  sanitizeBannerList,
} = require('../shared/seasonalConfig.cjs');

/** Phase 7.19: policyShadowSettings → settingsCutoverGate (auth applied separately when required) */
function settingsGuard(action) {
  return [policyShadowSettings(action), settingsCutoverGate(action)];
}

async function canManageExamBank(req, permission) {
  if (req.user?.id === 'admin') return true;
  if (!['admin', 'staff'].includes(String(req.user?.role || '').toLowerCase())) return false;
  return userHasPermission(req.user, permission);
}

function isFreePortalOnlyStudent(user) {
  return String(user?.role || '').toLowerCase() === 'student'
    && user?.freePortal === true
    && !hasRealCourseEnrollment(user);
}

const FREE_PORTAL_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

function sanitizeFreePortalTrainingData(raw = {}) {
  const safeStr = (v, max = 500) => String(v || '').trim().slice(0, max);
  const sanitizeList = (list, mapFn) => (Array.isArray(list) ? list : [])
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => mapFn(item, idx))
    .filter((item) => item.title);

  const files = sanitizeList(raw.files, (item, idx) => ({
    id: safeStr(item.id || `fp-file-${Date.now()}-${idx}`, 120),
    title: safeStr(item.title, 200),
    desc: safeStr(item.desc, 4000),
    fileUrl: safeStr(item.fileUrl || item.url || item.link, 1000),
    fileType: safeStr(item.fileType || item.type || 'FILE', 24).toUpperCase(),
    fileSize: safeStr(item.fileSize, 40),
    fileOriginalName: safeStr(item.fileOriginalName, 260),
    topicId: safeStr(item.topicId, 80),
    topicName: safeStr(item.topicName, 120),
    unitId: safeStr(item.unitId, 80),
    unitTitle: safeStr(item.unitTitle, 160),
    createdAt: safeStr(item.createdAt || new Date().toISOString().slice(0, 10), 40),
  }));

  const softwareLinks = sanitizeList(raw.softwareLinks, (item, idx) => ({
    id: safeStr(item.id || `fp-sw-${Date.now()}-${idx}`, 120),
    title: safeStr(item.title, 200),
    linkUrl: safeStr(item.linkUrl || item.url, 1000),
    description: safeStr(item.description, 2000),
    installGuide: safeStr(item.installGuide, 4000),
    topicId: safeStr(item.topicId, 80),
    topicName: safeStr(item.topicName, 120),
    unitId: safeStr(item.unitId, 80),
    unitTitle: safeStr(item.unitTitle, 160),
    createdAt: safeStr(item.createdAt || new Date().toISOString().slice(0, 10), 40),
  }));

  const assignments = sanitizeList(raw.assignments, (item, idx) => {
    const rawDiff = String(item.difficulty || 'easy').trim().toLowerCase();
    return {
      id: safeStr(item.id || `fp-assign-${Date.now()}-${idx}`, 120),
      title: safeStr(item.title, 200),
      description: safeStr(item.description, 4000),
      fileUrl: safeStr(item.fileUrl, 1000),
      fileOriginalName: safeStr(item.fileOriginalName, 260),
      difficulty: FREE_PORTAL_DIFFICULTIES.has(rawDiff) ? rawDiff : 'easy',
      deadline: safeStr(item.deadline, 40),
      topicId: safeStr(item.topicId, 80),
      topicName: safeStr(item.topicName, 120),
      unitId: safeStr(item.unitId, 80),
      unitTitle: safeStr(item.unitTitle, 160),
      createdAt: safeStr(item.createdAt || new Date().toISOString().slice(0, 10), 40),
    };
  });

  return { files, softwareLinks, assignments };
}

async function settingsResponseFor(req, settings) {
  const data = typeof settings?.toObject === 'function'
    ? settings.toObject()
    : { ...(settings || {}) };
  delete data.adminPasswordHash;
  delete data.adminMfaSecret;
  delete data.adminMfaPendingSecret;
  const [canManageStudentBank, canManageTeacherBank] = await Promise.all([
    canManageExamBank(req, PERMISSIONS.MANAGE_STUDENT_TRAINING),
    canManageExamBank(req, PERMISSIONS.MANAGE_TRAINING),
  ]);
  if (!canManageStudentBank) delete data.studentExamBankRawData;
  if (!canManageTeacherBank) delete data.teacherExamBankRawData;
  if (String(req.user?.role || '').toLowerCase() === 'student') {
    if (isFreePortalOnlyStudent(req.user)) {
      delete data.studentTrainingRawData;
    } else {
      delete data.freePortalTrainingRawData;
    }
  }
  data.destructiveResetEnabled = isDestructiveResetAllowed(process.env);
  return data;
}

/** Settings là TENANT/GLOBAL (SystemSettings _key=main) - ping refresh không kèm secret. */
function emitSettingsRefresh(io) {
  emitSystemWide(io, 'data:refresh', { type: 'settings', scope: 'system' });
}

/** Chuyển URL đầy đủ http(s)://.../uploads/... → /uploads/... (tránh mixed-content trên HTTPS) */
function normalizeUploadFileUrl(url) {
  if (!url || typeof url !== 'string') return url;
  const m = url.match(/\/uploads\/[^\s?#]+/i);
  return m ? m[0] : url;
}

function normalizeTrainingDataUrls(data) {
  if (!data || typeof data !== 'object') return data;
  const out = { ...data };
  if (!Array.isArray(out.softwareLinks)) out.softwareLinks = [];
  for (const key of ['files', 'videos', 'guides', 'assignments', 'softwareLinks']) {
    if (!Array.isArray(out[key])) continue;
    out[key] = out[key].map((item) => {
      if (!item || typeof item !== 'object') return item;
      const next = { ...item };
      if (next.fileUrl) next.fileUrl = normalizeUploadFileUrl(next.fileUrl);
      if (next.submittedFileUrl) next.submittedFileUrl = normalizeUploadFileUrl(next.submittedFileUrl);
      // Tài liệu đính kèm trong khóa video (course.files)
      if (Array.isArray(next.files)) {
        next.files = next.files.map((f) => {
          if (!f || typeof f !== 'object') return f;
          const nf = { ...f };
          if (nf.fileUrl) nf.fileUrl = normalizeUploadFileUrl(nf.fileUrl);
          if (nf.url) nf.url = normalizeUploadFileUrl(nf.url);
          return nf;
        });
      }
      return next;
    });
  }
  return out;
}

// ── Multer config cho upload ảnh an toàn (chặn SVG/HTML XSS) ──────────────────
const ALLOWED_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function createSafeImageUpload(dir, prefix, maxSizeBytes) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const diskStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, dir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_IMAGE_EXT.has(ext)) {
        return cb(new Error('Chỉ cho phép ảnh PNG, JPG, JPEG, WEBP hoặc GIF'));
      }
      return cb(null, `${prefix}_${Date.now()}${ext}`);
    },
  });
  return multer({
    storage: diskStorage,
    limits: { fileSize: maxSizeBytes },
    fileFilter: (req, file, cb) => {
      const mime = String(file.mimetype || '').toLowerCase();
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (ALLOWED_IMAGE_MIMES.has(mime) && ALLOWED_IMAGE_EXT.has(ext)) {
        return cb(null, true);
      }
      return cb(new Error('Chỉ cho phép ảnh PNG, JPG, JPEG, WEBP hoặc GIF'));
    },
  });
}

const uploadDir = path.join(__dirname, '..', 'uploads', 'popup');
const upload = createSafeImageUpload(uploadDir, 'popup', 5 * 1024 * 1024);

// Helper: get or create singleton settings (lean, không secret) - có cache
async function getSettings() {
  return getCachedSettings();
}

async function updateMainSettings(update, options = {}) {
  const settings = await SystemSettings.findOneAndUpdate(
    { _key: 'main' },
    update,
    { upsert: true, returnDocument: 'after', ...options },
  ).select('-adminPasswordHash -adminMfaSecret -adminMfaPendingSecret');
  await invalidateSettingsCache();
  return settings;
}

// ── GET /api/settings/bank ─────────────────────────────────── (Public - chỉ bank info)
// Chỉ trả thông tin ngân hàng để hiển thị QR - an toàn public
router.get('/bank', ...settingsGuard('public_read'), async (req, res) => {
  try {
    const settings = await getSettings();
    return res.json({
      success: true,
      data: {
        centerBankCode: settings.centerBankCode || '',
        centerBankName: settings.centerBankName || '',
        centerBankAccountNumber: settings.centerBankAccountNumber || '',
        centerBankAccountName: settings.centerBankAccountName || '',
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ── GET /api/settings ─────────────────────────────────────────── (Admin only)
router.get('/', authMiddleware, ...settingsGuard('system_read'), async (req, res) => {
  try {
    const settings = await getSettings();
    return res.json({ success: true, data: await settingsResponseFor(req, settings) });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server: ' + err.message });
  }
});

// ── PUT /api/settings ─────────────────────────────────────────── (Admin only)
router.put('/', authMiddleware, ...settingsGuard('system_write'), async (req, res) => {
  try {
    const allowed = [
      'invoiceLogoUrl', 'invoiceSignatureUrl', 'invoiceStampText',
      // Tài khoản thu học phí (VietQR trung tâm)
      'centerBankCode', 'centerBankName', 'centerBankAccountNumber', 'centerBankAccountName',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    const popup = buildPopupUpdates(req.body, await getSettings());
    if (popup.error) return res.status(400).json({ success: false, message: popup.error });
    Object.assign(updates, popup.updates);

    const settings = await updateMainSettings({ $set: updates });

    return res.json({
      success: true,
      data: await settingsResponseFor(req, settings),
      message: 'Đã lưu cấu hình',
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server: ' + err.message });
  }
});

// ── POST /api/settings/upload-popup-image ── Upload banner popup ─────────────
router.post('/upload-popup-image', authMiddleware, ...settingsGuard('system_write'), upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    const imageUrl = `/uploads/popup/${req.file.filename}`;

    await updateMainSettings({ $set: { popupImageUrl: imageUrl } });

    return res.json({ success: true, imageUrl, message: 'Upload thành công' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/upload-student-banner ── Upload banner học viên ─────────────
router.post('/upload-student-banner', authMiddleware, ...settingsGuard('system_write'), upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    const imageUrl = `/uploads/popup/${req.file.filename}`; // reusing popup directory for public access
    return res.json({ success: true, imageUrl, message: 'Upload thành công' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/upload-teacher-banner ── Upload banner giảng viên ─────────────
router.post('/upload-teacher-banner', authMiddleware, ...settingsGuard('system_write'), upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    const imageUrl = `/uploads/popup/${req.file.filename}`;
    return res.json({ success: true, imageUrl, message: 'Upload thành công' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/upload-seasonal-asset ── Upload ảnh sự kiện / banner ngày lễ ─────────────
router.post('/upload-seasonal-asset', authMiddleware, ...settingsGuard('system_write'), upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    const imageUrl = `/uploads/popup/${req.file.filename}`;
    return res.json({ success: true, imageUrl, message: 'Upload ảnh sự kiện thành công' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/upload-invoice-signature ── Upload chữ ký hóa đơn ─────────
const sigDir = path.join(__dirname, '..', 'uploads', 'signature');
const uploadSig = createSafeImageUpload(sigDir, 'signature', 2 * 1024 * 1024);

router.post('/upload-invoice-signature', authMiddleware, ...settingsGuard('system_write'), uploadSig.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    const signatureUrl = `/uploads/signature/${req.file.filename}`;

    await updateMainSettings({ $set: { invoiceSignatureUrl: signatureUrl } });

    return res.json({ success: true, signatureUrl, message: 'Upload chữ ký thành công' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/settings/popup ──── Public (Student & Teacher gọi khi login) ─────
router.get('/popup', authMiddleware, ...settingsGuard('auth_only'), async (req, res) => {
  try {
    const settings = await getSettings();
    return res.json({
      success: true,
      data: await resolveLoginPopup(settings, req.user, {
        isApp: String(req.get('X-Client-Platform') || '').trim().toLowerCase() === 'mobile',
      }),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ── GET /api/settings/payment ── PUBLIC - Lấy thông tin ngân hàng trung tâm ──
// Không cần auth: trang đăng ký học viên mới gọi endpoint này mà không có token
router.get('/payment', ...settingsGuard('public_read'), async (req, res) => {
  try {
    const settings = await getSettings();
    return res.json({
      success: true,
      data: {
        bankCode: settings.centerBankCode || '',
        bankName: settings.centerBankName || '',
        accountNumber: settings.centerBankAccountNumber || '',
        accountName: settings.centerBankAccountName || '',
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

function emitWebBrandingUpdated(req, settings) {
  const io = req?.app?.get?.('io');
  if (!io) return;
  emitSystemWide(io, 'web-settings:updated', {
    ...extractPublicBrandingFields(settings),
    seasonalConfig: sanitizeSeasonalConfig(settings?.seasonalConfig),
    studentBanners: filterExistingBanners(settings?.studentBanners),
    studentBannerSpeed: settings?.studentBannerSpeed || 5,
    teacherBanners: filterExistingBanners(settings?.teacherBanners),
    teacherBannerSpeed: settings?.teacherBannerSpeed || 5,
  });
}

const UPLOADS_ROOT = path.resolve(__dirname, '..', 'uploads');

function resolveExistingUploadUrl(url) {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (!clean.startsWith('/uploads/')) return clean;
  const rel = clean.slice('/uploads/'.length).split('?')[0].split('#')[0];
  if (!rel) return '';
  const diskPath = path.resolve(UPLOADS_ROOT, rel);
  if (!diskPath.startsWith(`${UPLOADS_ROOT}${path.sep}`)) return '';
  try {
    return fs.existsSync(diskPath) ? clean : '';
  } catch {
    return '';
  }
}

function filterExistingBanners(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const img = String(item.imageUrl || '').trim();
    if (!img || !img.startsWith('/uploads/')) return true;
    return Boolean(resolveExistingUploadUrl(img));
  });
}

// ── GET /api/settings/web ── PUBLIC - Logo, Loading style, Staff popup ────────
// Frontend gọi ngay khi khởi tạo App để render loading screen + logo
router.get('/web', ...settingsGuard('public_read'), async (req, res) => {
  try {
    const settings = await getSettings();
    const rawBranding = extractPublicBrandingFields(settings);
    const branding = Object.fromEntries(
      Object.entries(rawBranding).map(([k, v]) => [k, resolveExistingUploadUrl(v)]),
    );
    return res.json({
      success: true,
      data: {
        ...branding,
        loadingStyle: settings.loadingStyle || 1,
        staffPopup: {
          isActive: settings.staffPopup?.isActive || false,
          title: settings.staffPopup?.title || '',
          content: settings.staffPopup?.content || '',
          updatedAt: settings.staffPopup?.updatedAt || null,
        },
        invoiceLogoUrl: resolveExistingUploadUrl(settings.invoiceLogoUrl || ''),
        invoiceSignatureUrl: resolveExistingUploadUrl(settings.invoiceSignatureUrl || ''),
        invoiceStampText: settings.invoiceStampText || 'ĐÃ THANH TOÁN',
        studentBanners: filterExistingBanners(settings.studentBanners),
        studentBannerSpeed: settings.studentBannerSpeed || 5,
        teacherBanners: filterExistingBanners(settings.teacherBanners),
        teacherBannerSpeed: settings.teacherBannerSpeed || 5,
        seasonalConfig: sanitizeSeasonalConfig(settings.seasonalConfig),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ── PUT /api/settings/web ── Admin only - Cập nhật cài đặt web ───────────────
router.put('/web', authMiddleware, ...settingsGuard('system_write'), async (req, res) => {
  try {
    const updates = {};
    const {
      logoUrl,
      mobileLogoUrl,
      dewskillLogoUrl,
      dewskillMobileLogoUrl,
      faviconUrl,
      faviconAdminUrl,
      dewskillFaviconUrl,
      loadingStyle,
      staffPopup,
    } = req.body;

    if (logoUrl !== undefined) updates.logoUrl = sanitizeBrandAssetUrl(logoUrl);
    if (mobileLogoUrl !== undefined) updates.mobileLogoUrl = sanitizeBrandAssetUrl(mobileLogoUrl);
    if (dewskillLogoUrl !== undefined) updates.dewskillLogoUrl = sanitizeBrandAssetUrl(dewskillLogoUrl);
    if (dewskillMobileLogoUrl !== undefined) updates.dewskillMobileLogoUrl = sanitizeBrandAssetUrl(dewskillMobileLogoUrl);
    if (faviconUrl !== undefined) updates.faviconUrl = sanitizeBrandAssetUrl(faviconUrl);
    if (faviconAdminUrl !== undefined) updates.faviconAdminUrl = sanitizeBrandAssetUrl(faviconAdminUrl);
    if (dewskillFaviconUrl !== undefined) updates.dewskillFaviconUrl = sanitizeBrandAssetUrl(dewskillFaviconUrl);
    if (loadingStyle !== undefined) updates.loadingStyle = Math.max(1, Math.min(4, Number(loadingStyle) || 1));

    if (staffPopup) {
      updates['staffPopup.isActive'] = staffPopup.isActive ?? false;
      updates['staffPopup.title'] = staffPopup.title ?? '';
      updates['staffPopup.content'] = staffPopup.content ?? '';
      updates['staffPopup.updatedAt'] = new Date();
    }

    if (req.body.studentBanners !== undefined) {
      updates.studentBanners = sanitizeBannerList(req.body.studentBanners, { allowTargetScope: true });
    }
    if (req.body.studentBannerSpeed !== undefined) {
      updates.studentBannerSpeed = Math.max(1, Number(req.body.studentBannerSpeed) || 5);
    }

    if (req.body.teacherBanners !== undefined) {
      updates.teacherBanners = sanitizeBannerList(req.body.teacherBanners, { allowTargetScope: false });
    }
    if (req.body.teacherBannerSpeed !== undefined) {
      updates.teacherBannerSpeed = Math.max(1, Number(req.body.teacherBannerSpeed) || 5);
    }

    if (req.body.seasonalConfig !== undefined) {
      updates.seasonalConfig = sanitizeSeasonalConfig(req.body.seasonalConfig);
    }

    const settings = await updateMainSettings({ $set: updates });
    emitWebBrandingUpdated(req, settings);

    return res.json({ success: true, data: await settingsResponseFor(req, settings), message: 'Đã lưu cấu hình Web' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server: ' + err.message });
  }
});

// ── GET /api/settings/training-data ── Lấy training data (Chỉ GV / Admin / Staff) ───────────
router.get('/training-data', authMiddleware, ...settingsGuard('auth_only'), async (req, res) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    if (!['teacher', 'admin', 'staff'].includes(role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền truy cập tài liệu đào tạo giảng viên' });
    }
    const settings = await getSettings();
    const data = normalizeTrainingDataUrls(settings.trainingRawData || { videos: [], guides: [], files: [], softwareLinks: [] });
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ── PUT /api/settings/training-data ── Cập nhật training data (Admin) ─────────────
router.put('/training-data', authMiddleware, ...settingsGuard('training_write'), async (req, res) => {
  try {
    const prev = await SystemSettings.findOne({ _key: 'main' }).select('trainingRawData').lean();
    const oldData = prev?.trainingRawData || {};
    const newData = req.body.trainingData || {};
    await updateMainSettings({ $set: { trainingRawData: newData } });
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);

    const senderId = String(req.user?.id || req.user?._id || 'SYSTEM');
    const { notifyTrainingVideoChanges } = require('../services/lmsTrainingNotify');
    notifyTrainingVideoChanges(io, {
      audience: 'teacher',
      oldData,
      newData,
      senderId,
      actorName: req.user?.name || req.user?.fullName || 'Admin',
      actorRole: req.user?.role || 'admin',
      ip: req.ip || req.headers['x-forwarded-for'] || '',
      userAgent: req.headers['user-agent'] || '',
    }).catch((err) => logger.error('[training-data] notify:', err));

    return res.json({ success: true, message: 'Đã cập nhật training data' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/settings/student-training-data ── Lấy student training data (Tách biệt: không trả cho tài khoản miễn phí) ───────────
router.get('/student-training-data', authMiddleware, ...settingsGuard('auth_only'), async (req, res) => {
  try {
    if (isFreePortalOnlyStudent(req.user)) {
      return res.json({ success: true, data: { videos: [], guides: [], files: [], softwareLinks: [] } });
    }
    const settings = await getSettings();
    const data = normalizeTrainingDataUrls(settings.studentTrainingRawData || { videos: [], guides: [], files: [], softwareLinks: [] });
    if (req.user.role === 'student') {
      const { hideUnpaidVideoUrls } = require('../utils/videoCourseAccess');
      data.videos = await hideUnpaidVideoUrls(req.user.id || req.user._id, data.videos);
    }
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ── PUT /api/settings/student-training-data ── Cập nhật student training data (Admin) ─────────────
router.put('/student-training-data', authMiddleware, ...settingsGuard('student_training_write'), async (req, res) => {
  try {
    const prev = await SystemSettings.findOne({ _key: 'main' }).select('studentTrainingRawData').lean();
    const oldData = prev?.studentTrainingRawData || {};
    const newData = req.body.studentTrainingData || {};
    await updateMainSettings({ $set: { studentTrainingRawData: newData } });
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);

    const senderId = String(req.user?.id || req.user?._id || 'SYSTEM');
    const { notifyTrainingVideoChanges } = require('../services/lmsTrainingNotify');
    notifyTrainingVideoChanges(io, {
      audience: 'student',
      oldData,
      newData,
      senderId,
      actorName: req.user?.name || req.user?.fullName || 'Admin',
      actorRole: req.user?.role || 'admin',
      ip: req.ip || req.headers['x-forwarded-for'] || '',
      userAgent: req.headers['user-agent'] || '',
    }).catch((err) => logger.error('[student-training-data] notify:', err));

    return res.json({ success: true, message: 'Đã cập nhật dữ liệu học viên' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/settings/free-portal-training-data ── Tài liệu, Phần mềm, Bài tập riêng cho tài khoản miễn phí ───
router.get('/free-portal-training-data', authMiddleware, ...settingsGuard('auth_only'), async (req, res) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    if (role === 'student' && !isFreePortalOnlyStudent(req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản theo khóa không thể truy cập tài nguyên tài khoản miễn phí',
      });
    }
    if (!['admin', 'staff', 'student'].includes(role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền truy cập' });
    }
    const settings = await getSettings();
    const raw = sanitizeFreePortalTrainingData(settings.freePortalTrainingRawData || {});
    const data = normalizeTrainingDataUrls(raw);

    if (role === 'student') {
      const studentId = req.user.id || req.user._id;
      const submissions = await FreePortalSubmission.find({ studentId }).lean();
      const subMap = new Map(submissions.map((s) => [String(s.assignmentId), s]));
      data.assignments = (data.assignments || []).map((item) => ({
        ...item,
        isFreePortal: true,
        mySubmission: subMap.get(String(item.id)) || null,
      }));
    }

    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ── PUT /api/settings/free-portal-training-data ── Cập nhật tài nguyên tài khoản miễn phí (Admin) ───
router.put('/free-portal-training-data', authMiddleware, ...settingsGuard('student_training_write'), async (req, res) => {
  try {
    const nextData = sanitizeFreePortalTrainingData(req.body?.freePortalTrainingData || req.body || {});
    await updateMainSettings({ $set: { freePortalTrainingRawData: nextData } });
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);
    return res.json({ success: true, data: normalizeTrainingDataUrls(nextData), message: 'Đã cập nhật tài nguyên tài khoản miễn phí' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/free-portal-training-data/assignments/:assignmentId/submit ── HV miễn phí nộp bài ───
router.post('/free-portal-training-data/assignments/:assignmentId/submit', authMiddleware, async (req, res) => {
  try {
    if (!isFreePortalOnlyStudent(req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ tài khoản miễn phí mới nộp bài tại mục này',
      });
    }
    const assignmentId = String(req.params.assignmentId || '').trim();
    const submittedFileUrl = String(req.body?.submittedFileUrl || '').trim();
    const fileName = String(req.body?.fileName || '').trim().slice(0, 260);
    if (!assignmentId || !submittedFileUrl) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin bài tập hoặc file nộp' });
    }
    const settings = await getSettings();
    const assignments = settings.freePortalTrainingRawData?.assignments || [];
    if (!assignments.some((a) => String(a?.id) === assignmentId)) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài tập miễn phí' });
    }
    const studentId = req.user.id || req.user._id;
    const submission = await FreePortalSubmission.findOneAndUpdate(
      { assignmentId, studentId },
      { submittedFileUrl, fileName, status: 'submitted', submittedAt: new Date() },
      { returnDocument: 'after', upsert: true },
    ).lean();
    return res.json({ success: true, data: submission, message: 'Nộp bài thành công!' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

const DEFAULT_EXAM_MINUTES_SERVER = { 'mon-kiem-thu': 90 };
const DEFAULT_ESSAY_EXAM_MINUTES_SERVER = { 'mon-kiem-thu': 60 };
const DEFAULT_ESSAY_REQUIRED_SERVER = { 'mon-kiem-thu': true };

function sanitizeStudentExamMinutesPayload(body) {
  const out = { ...DEFAULT_EXAM_MINUTES_SERVER };
  if (!body || typeof body !== 'object') return out;
  for (const k of Object.keys(body)) {
    const n = Number(body[k]);
    if (Number.isFinite(n) && n >= 1 && n <= 600) out[k] = Math.round(n);
  }
  return out;
}

function sanitizeStudentEssayExamMinutesPayload(body) {
  const out = { ...DEFAULT_ESSAY_EXAM_MINUTES_SERVER };
  if (!body || typeof body !== 'object') return out;
  for (const k of Object.keys(body)) {
    const n = Number(body[k]);
    if (Number.isFinite(n) && n >= 1 && n <= 600) out[k] = Math.round(n);
  }
  return out;
}

function sanitizeStudentEssayRequiredPayload(body) {
  const out = { ...DEFAULT_ESSAY_REQUIRED_SERVER };
  if (!body || typeof body !== 'object') return out;
  for (const k of Object.keys(body)) {
    const sid = String(k).trim().slice(0, 40);
    if (!sid) continue;
    const v = body[k];
    if (v === true || v === false) out[sid] = v;
    else if (v === 1 || v === '1' || String(v).toLowerCase() === 'true') out[sid] = true;
    else if (v === 0 || v === '0' || String(v).toLowerCase() === 'false') out[sid] = false;
  }
  return out;
}

function studentExamFilesFromQuestionBank(bank) {
  const out = {};
  for (const question of Array.isArray(bank) ? bank : []) {
    const section = String(question?.section || '').trim().toLowerCase();
    const fileUrl = String(question?.attachedFileUrl || question?.practiceFileUrl || '').trim();
    if (!section || !fileUrl.startsWith('/uploads/')) continue;
    if (out[section]) continue;
    out[section] = {
      fileUrl: fileUrl.slice(0, 500),
      fileName: String(
        question?.attachedFileName || question?.practiceFileName || question?.attachedFile || '',
      ).trim().slice(0, 255),
      fileType: '',
    };
  }
  return out;
}

/** Include only subjects explicitly created in settings; never discover them from courses. */
async function examCatalogPayload(settings) {
  const custom = normalizeCustomList(settings?.examSubjectsCustomRaw);
  return {
    custom,
    merged: getMergedExamCatalog(custom),
    adminGroupLabel: String(settings?.examAdminGroupLabel || '').trim() || 'Admin tạo',
  };
}

// ── GET /api/settings/student-exam-config ── Cấu hình an toàn cho HV; bank đầy đủ chỉ cho quản trị đào tạo
router.get('/student-exam-config', authMiddleware, ...settingsGuard('auth_only'), async (req, res) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const canManageBank = await canManageExamBank(req, PERMISSIONS.MANAGE_STUDENT_TRAINING);
    const access = resolveExamBankAccess('student', role, canManageBank);
    if (!access.allowed) {
      return res.status(403).json({ success: false, message: 'Không có quyền đọc cấu hình thi học viên' });
    }

    const settings = await getSettings();
    const bank = settings.studentExamBankRawData;
    const hasStudentExamBank = bank != null;
    const minsRaw = settings.studentExamMinutesRaw;
    const hasMinutesOnServer = minsRaw != null && typeof minsRaw === 'object';
    const essayMinsRaw = settings.studentEssayExamMinutesRaw;
    const hasEssayMinutesOnServer = essayMinsRaw != null && typeof essayMinsRaw === 'object';
    const essayRequiredRaw = settings.studentEssayRequiredRaw;
    const hasEssayRequiredOnServer = essayRequiredRaw != null && typeof essayRequiredRaw === 'object';
    const filesRaw = settings.studentExamFilesRaw;
    const hasExamFilesOnServer = filesRaw != null && typeof filesRaw === 'object';
    const catalog = await examCatalogPayload(settings);
    return res.json({
      success: true,
      data: {
        hasStudentExamBank,
        // Student receives questions only from the server-issued attempt endpoint.
        studentQuestions: access.includeManagementBank && hasStudentExamBank && Array.isArray(bank) ? bank : [],
        questionDelivery: access.includeManagementBank ? 'management_bank' : 'server_attempt',
        studentExamMinutes: hasMinutesOnServer ? sanitizeStudentExamMinutesPayload(minsRaw) : undefined,
        studentEssayExamMinutes: hasEssayMinutesOnServer
          ? sanitizeStudentEssayExamMinutesPayload(essayMinsRaw)
          : undefined,
        studentEssayRequired: hasEssayRequiredOnServer
          ? sanitizeStudentEssayRequiredPayload(essayRequiredRaw)
          : undefined,
        studentExamFiles: {
          ...studentExamFilesFromQuestionBank(bank),
          ...(hasExamFilesOnServer ? sanitizeStudentExamFilesPayload(filesRaw) : {}),
        },
        examWarningSoundUrl: String(settings.examWarningSoundUrl || '').trim(),
        examSubjectsCustom: catalog.custom,
        examSubjectsMerged: catalog.merged,
        examAdminGroupLabel: catalog.adminGroupLabel,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

const DEFAULT_TEACHER_EXAM_MINUTES_SERVER = { 'mon-kiem-thu': 90 };
const DEFAULT_TEACHER_ESSAY_EXAM_MINUTES_SERVER = { 'mon-kiem-thu': 60 };

function rawTeacherExamMinutesPayload(body) {
  if (!body || typeof body !== 'object') return null;
  const out = {};
  for (const k of Object.keys(body)) {
    const n = Number(body[k]);
    if (Number.isFinite(n) && n >= 1 && n <= 600) out[k] = Math.round(n);
  }
  return Object.keys(out).length ? out : null;
}

function rawTeacherEssayExamMinutesPayload(body) {
  if (!body || typeof body !== 'object') return null;
  const out = {};
  for (const k of Object.keys(body)) {
    const n = Number(body[k]);
    if (Number.isFinite(n) && n >= 1 && n <= 600) out[k] = Math.round(n);
  }
  return Object.keys(out).length ? out : null;
}

function sanitizeTeacherExamMinutesPayload(body) {
  const out = { ...DEFAULT_TEACHER_EXAM_MINUTES_SERVER };
  if (!body || typeof body !== 'object') return out;
  for (const k of Object.keys(body)) {
    const n = Number(body[k]);
    if (Number.isFinite(n) && n >= 1 && n <= 600) out[k] = Math.round(n);
  }
  return out;
}

function sanitizeTeacherEssayExamMinutesPayload(body) {
  const out = { ...DEFAULT_TEACHER_ESSAY_EXAM_MINUTES_SERVER };
  if (!body || typeof body !== 'object') return out;
  for (const k of Object.keys(body)) {
    const n = Number(body[k]);
    if (Number.isFinite(n) && n >= 1 && n <= 600) out[k] = Math.round(n);
  }
  return out;
}

function sanitizeTeacherExamTimeLimitMinutes(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < 5 || rounded > 600) return null;
  return rounded;
}

// ── GET /api/settings/teacher-exam-config ── Timing an toàn cho GV; bank đầy đủ chỉ cho quản trị đào tạo
router.get('/teacher-exam-config', authMiddleware, ...settingsGuard('auth_only'), async (req, res) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const canManageBank = await canManageExamBank(req, PERMISSIONS.MANAGE_TRAINING);
    const access = resolveExamBankAccess('teacher', role, canManageBank);
    if (!access.allowed) {
      return res.status(403).json({ success: false, message: 'Không có quyền đọc cấu hình thi giáo viên' });
    }

    const settings = await getSettings();
    const bank = settings.teacherExamBankRawData;
    const hasTeacherExamBank = bank != null;
    const tm = settings.teacherExamTimeLimitMinutes;
    const timeLimitMinutes =
      tm != null && Number.isFinite(Number(tm)) ? sanitizeTeacherExamTimeLimitMinutes(tm) : null;
    const teacherMinsRaw = settings.teacherExamMinutesRaw;
    const teacherEssayMinsRaw = settings.teacherEssayExamMinutesRaw;
    const hasTeacherMins = teacherMinsRaw != null && typeof teacherMinsRaw === 'object';
    const hasTeacherEssayMins = teacherEssayMinsRaw != null && typeof teacherEssayMinsRaw === 'object';
    return res.json({
      success: true,
      data: {
        hasTeacherExamBank,
        hasTeacherExamMinutes: hasTeacherMins,
        hasTeacherEssayExamMinutes: hasTeacherEssayMins,
        // Teacher receives only the assigned, answer-free set from /teachers/:id/exam-attempt.
        questions: access.includeManagementBank && hasTeacherExamBank && Array.isArray(bank) ? bank : [],
        questionDelivery: access.includeManagementBank ? 'management_bank' : 'server_attempt',
        timeLimitMinutes,
        teacherExamMinutes: hasTeacherMins
          ? rawTeacherExamMinutesPayload(teacherMinsRaw)
          : null,
        teacherEssayExamMinutes: hasTeacherEssayMins
          ? rawTeacherEssayExamMinutesPayload(teacherEssayMinsRaw)
          : null,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ── PUT /api/settings/teacher-exam-config ── Admin/Staff lưu ngân hàng thi GV (+ phút làm bài tùy chọn)
router.put('/teacher-exam-config', authMiddleware, ...settingsGuard('training_write'), async (req, res) => {
  try {
    const {
      questions,
      timeLimitMinutes,
      teacherExamMinutes,
      teacherEssayExamMinutes,
      allowedTeacherExamSubjectIds,
    } = req.body || {};
    const settings = await getSettings();
    const $set = {};
    let prunedTeacherQuestions = 0;
    let prunedTeacherExamMinutes = 0;
    let prunedTeacherEssayExamMinutes = 0;
    if (questions !== undefined) {
      if (!Array.isArray(questions)) {
        return res.status(400).json({ success: false, message: 'questions phải là mảng' });
      }
      $set.teacherExamBankRawData = questions;
    }
    if (timeLimitMinutes !== undefined) {
      if (timeLimitMinutes === null || timeLimitMinutes === '') {
        $set.teacherExamTimeLimitMinutes = null;
      } else {
        const n = sanitizeTeacherExamTimeLimitMinutes(timeLimitMinutes);
        if (n === null) {
          return res.status(400).json({
            success: false,
            message: 'timeLimitMinutes phải từ 5 đến 600 (phút), hoặc null để tự động',
          });
        }
        $set.teacherExamTimeLimitMinutes = n;
      }
    }
    if (teacherExamMinutes !== undefined) {
      const prev =
        settings?.teacherExamMinutesRaw && typeof settings.teacherExamMinutesRaw === 'object'
          ? { ...settings.teacherExamMinutesRaw }
          : {};
      if (teacherExamMinutes && typeof teacherExamMinutes === 'object') {
        for (const [k, v] of Object.entries(teacherExamMinutes)) {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 1 && n <= 600) prev[k] = Math.round(n);
        }
      }
      $set.teacherExamMinutesRaw = prev;
    }
    if (teacherEssayExamMinutes !== undefined) {
      const prev =
        settings?.teacherEssayExamMinutesRaw && typeof settings.teacherEssayExamMinutesRaw === 'object'
          ? { ...settings.teacherEssayExamMinutesRaw }
          : {};
      if (teacherEssayExamMinutes && typeof teacherEssayExamMinutes === 'object') {
        for (const [k, v] of Object.entries(teacherEssayExamMinutes)) {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 1 && n <= 600) prev[k] = Math.round(n);
        }
      }
      $set.teacherEssayExamMinutesRaw = prev;
    }
    if (allowedTeacherExamSubjectIds !== undefined) {
      if (
        !Array.isArray(allowedTeacherExamSubjectIds)
        || allowedTeacherExamSubjectIds.some((id) => typeof id !== 'string')
      ) {
        return res.status(400).json({
          success: false,
          message: 'allowedTeacherExamSubjectIds phải là mảng chuỗi',
        });
      }
      const allowed = new Set(
        allowedTeacherExamSubjectIds.map((id) => id.trim().toLowerCase()).filter(Boolean),
      );
      const currentQuestions = Array.isArray($set.teacherExamBankRawData || settings?.teacherExamBankRawData)
        ? ($set.teacherExamBankRawData || settings.teacherExamBankRawData)
        : [];
      const retainedQuestions = currentQuestions.filter((question) => (
        allowed.has(String(question?.section || '').trim().toLowerCase())
      ));
      prunedTeacherQuestions = currentQuestions.length - retainedQuestions.length;
      $set.teacherExamBankRawData = retainedQuestions;
      const filterSubjectMinutes = (value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
        const retained = Object.fromEntries(Object.entries(value).filter(([id]) => allowed.has(id.trim().toLowerCase())));
        return { retained, removed: Object.keys(value).length - Object.keys(retained).length };
      };
      const teacherMinutes = filterSubjectMinutes($set.teacherExamMinutesRaw || settings?.teacherExamMinutesRaw);
      if (teacherMinutes?.retained) {
        $set.teacherExamMinutesRaw = teacherMinutes.retained;
        prunedTeacherExamMinutes = teacherMinutes.removed;
      }
      const teacherEssayMinutes = filterSubjectMinutes($set.teacherEssayExamMinutesRaw || settings?.teacherEssayExamMinutesRaw);
      if (teacherEssayMinutes?.retained) {
        $set.teacherEssayExamMinutesRaw = teacherEssayMinutes.retained;
        prunedTeacherEssayExamMinutes = teacherEssayMinutes.removed;
      }
    }
    if (Object.keys($set).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cần gửi cấu hình thi giảng viên',
      });
    }
    await updateMainSettings({ $set });
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);
    const fresh = await getSettings();
    const freshTn = fresh?.teacherExamMinutesRaw;
    const freshTl = fresh?.teacherEssayExamMinutesRaw;
    return res.json({
      success: true,
      message: 'Đã lưu cấu hình thi giảng viên',
      data: {
        hasTeacherExamMinutes: freshTn != null && typeof freshTn === 'object',
        hasTeacherEssayExamMinutes: freshTl != null && typeof freshTl === 'object',
        teacherExamMinutes: rawTeacherExamMinutesPayload(freshTn),
        teacherEssayExamMinutes: rawTeacherEssayExamMinutesPayload(freshTl),
        prunedTeacherQuestions,
        prunedTeacherExamMinutes,
        prunedTeacherEssayExamMinutes,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/settings/exam-subjects ── Danh mục môn thi đã cấu hình
router.get('/exam-subjects', authMiddleware, ...settingsGuard('auth_only'), async (req, res) => {
  try {
    const settings = await getSettings();
    const catalog = await examCatalogPayload(settings);
    return res.json({ success: true, data: catalog });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── PUT /api/settings/exam-admin-group-label ── Đổi tên nhóm "Admin tạo"
router.put('/exam-admin-group-label', authMiddleware, ...settingsGuard('system_write'), async (req, res) => {
  try {
    const label = String(req.body?.label || '').trim();
    if (label.length < 2 || label.length > 60) {
      return res.status(400).json({ success: false, message: 'Tên nhóm phải từ 2–60 ký tự' });
    }
    await updateMainSettings({ $set: { examAdminGroupLabel: label } });
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);
    return res.json({
      success: true,
      message: `Đã đổi tên nhóm thành "${label}"`,
      data: { adminGroupLabel: label },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/exam-subjects ── Thêm môn thi do Admin tạo
router.post('/exam-subjects', authMiddleware, ...settingsGuard('system_write'), async (req, res) => {
  try {
    const entry = sanitizeCustomExamSubjectEntry(req.body || {});
    if (!entry) {
      return res.status(400).json({ success: false, message: 'Tên môn thi không hợp lệ' });
    }
    if (BUILTIN_EXAM_SUBJECT_IDS.includes(entry.id) || isExcludedExamSubjectId(entry.id)) {
      return res.status(409).json({ success: false, message: 'Mã môn thi không được phép sử dụng' });
    }
    const settings = await getSettings();
    const stored = Array.isArray(settings?.examSubjectsCustomRaw) ? settings.examSubjectsCustomRaw : [];
    const custom = normalizeCustomList(stored);
    if (custom.some((item) => item.id === entry.id)) {
      return res.status(409).json({ success: false, message: 'Mã môn thi đã tồn tại' });
    }
    const nextCustom = [...custom, entry];
    const minutes = settings?.studentExamMinutesRaw && typeof settings.studentExamMinutesRaw === 'object'
      ? { ...settings.studentExamMinutesRaw }
      : { ...DEFAULT_EXAM_MINUTES_SERVER };
    minutes[entry.id] = entry.minutes;
    const essayMinutes = settings?.studentEssayExamMinutesRaw && typeof settings.studentEssayExamMinutesRaw === 'object'
      ? { ...settings.studentEssayExamMinutesRaw }
      : { ...DEFAULT_ESSAY_EXAM_MINUTES_SERVER };
    essayMinutes[entry.id] = 60;
    const essayRequired = settings?.studentEssayRequiredRaw && typeof settings.studentEssayRequiredRaw === 'object'
      ? { ...settings.studentEssayRequiredRaw }
      : { ...DEFAULT_ESSAY_REQUIRED_SERVER };
    essayRequired[entry.id] = true;
    await updateMainSettings({
      $set: {
        examSubjectsCustomRaw: [...stored, entry],
        studentExamMinutesRaw: sanitizeStudentExamMinutesPayload(minutes),
        studentEssayExamMinutesRaw: sanitizeStudentEssayExamMinutesPayload(essayMinutes),
        studentEssayRequiredRaw: sanitizeStudentEssayRequiredPayload(essayRequired),
      },
    });
    require('../services/lessonPracticeService').syncCourseSubjectsToLessonSubjects().catch(() => {});
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);
    return res.status(201).json({
      success: true,
      message: `Đã thêm môn "${entry.label}"`,
      data: { subject: entry, merged: getMergedExamCatalog(nextCustom) },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── PUT /api/settings/exam-subjects/:id ── Sửa môn thi do Admin tạo
router.put('/exam-subjects/:id', authMiddleware, ...settingsGuard('system_write'), async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || BUILTIN_EXAM_SUBJECT_IDS.includes(id)) {
      return res.status(400).json({ success: false, message: 'Không thể sửa môn mặc định' });
    }
    const settings = await getSettings();
    const stored = Array.isArray(settings?.examSubjectsCustomRaw) ? settings.examSubjectsCustomRaw : [];
    const custom = normalizeCustomList(stored);
    const index = custom.findIndex((item) => item.id === id);
    if (index < 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy môn thi' });
    }
    const updated = sanitizeCustomExamSubjectEntry({
      ...custom[index],
      id,
      label: req.body?.label,
      short: req.body?.short,
      minutes: req.body?.minutes ?? custom[index].minutes,
      bg: req.body?.bg || custom[index].bg,
      group: custom[index].group,
    });
    if (!updated) {
      return res.status(400).json({ success: false, message: 'Tên môn thi không hợp lệ' });
    }
    const nextCustom = custom.map((item) => (item.id === id ? updated : item));
    const nextStored = stored.map((item) => (
      item?.createdByAdmin === true && sanitizeCustomExamSubjectEntry(item)?.id === id ? updated : item
    ));
    await updateMainSettings({ $set: { examSubjectsCustomRaw: nextStored } });
    require('../services/lessonPracticeService').syncCourseSubjectsToLessonSubjects().catch(() => {});
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);
    return res.json({
      success: true,
      message: `Đã đổi tên môn thành "${updated.label}"`,
      data: { subject: updated, merged: getMergedExamCatalog(nextCustom) },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/settings/exam-subjects/:id ── Xóa môn thi do Admin tạo
router.delete('/exam-subjects/:id', authMiddleware, ...settingsGuard('system_write'), async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || BUILTIN_EXAM_SUBJECT_IDS.includes(id)) {
      return res.status(400).json({ success: false, message: 'Không thể xóa môn mặc định' });
    }
    const settings = await getSettings();
    const stored = Array.isArray(settings?.examSubjectsCustomRaw) ? settings.examSubjectsCustomRaw : [];
    const custom = normalizeCustomList(stored);
    if (!custom.some((item) => item.id === id)) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy môn thi' });
    }
    const nextStored = stored.filter((item) => (
      item?.createdByAdmin !== true || sanitizeCustomExamSubjectEntry(item)?.id !== id
    ));
    const minutes = settings?.studentExamMinutesRaw && typeof settings.studentExamMinutesRaw === 'object'
      ? { ...settings.studentExamMinutesRaw }
      : {};
    delete minutes[id];
    const essayMinutes = settings?.studentEssayExamMinutesRaw && typeof settings.studentEssayExamMinutesRaw === 'object'
      ? { ...settings.studentEssayExamMinutesRaw }
      : {};
    delete essayMinutes[id];
    const essayRequired = settings?.studentEssayRequiredRaw && typeof settings.studentEssayRequiredRaw === 'object'
      ? { ...settings.studentEssayRequiredRaw }
      : {};
    delete essayRequired[id];
    await updateMainSettings({
      $set: {
        examSubjectsCustomRaw: nextStored,
        studentExamMinutesRaw: sanitizeStudentExamMinutesPayload(minutes),
        studentEssayExamMinutesRaw: sanitizeStudentEssayExamMinutesPayload(essayMinutes),
        studentEssayRequiredRaw: sanitizeStudentEssayRequiredPayload(essayRequired),
      },
    });
    const nextCustom = custom.filter((item) => item.id !== id);
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);
    return res.json({ success: true, message: 'Đã xóa môn thi', data: { merged: getMergedExamCatalog(nextCustom) } });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── PUT /api/settings/student-exam-config ── Admin/Staff lưu ngân hàng + thời gian thi HV
router.put('/student-exam-config', authMiddleware, ...settingsGuard('student_training_write'), async (req, res) => {
  try {
    const {
      studentQuestions,
      studentExamMinutes,
      studentEssayExamMinutes,
      studentEssayRequired,
      studentExamFiles,
      examWarningSoundUrl,
    } = req.body || {};
    const updates = {};
    if (studentQuestions !== undefined) {
      if (!Array.isArray(studentQuestions)) {
        return res.status(400).json({ success: false, message: 'studentQuestions phải là mảng' });
      }
      updates.studentExamBankRawData = studentQuestions;
    }
    if (studentExamMinutes !== undefined) {
      updates.studentExamMinutesRaw = sanitizeStudentExamMinutesPayload(studentExamMinutes);
    }
    if (studentEssayExamMinutes !== undefined) {
      updates.studentEssayExamMinutesRaw = sanitizeStudentEssayExamMinutesPayload(studentEssayExamMinutes);
    }
    if (studentEssayRequired !== undefined) {
      updates.studentEssayRequiredRaw = sanitizeStudentEssayRequiredPayload(studentEssayRequired);
    }
    if (studentExamFiles !== undefined) {
      Object.assign(updates, buildStudentExamFileUpdates(studentExamFiles));
    }
    if (examWarningSoundUrl !== undefined) {
      const url = String(examWarningSoundUrl || '').trim();
      if (url && !/^https?:\/\//i.test(url) && !url.startsWith('/')) {
        return res.status(400).json({ success: false, message: 'URL âm thanh cảnh báo không hợp lệ' });
      }
      updates.examWarningSoundUrl = url.slice(0, 500);
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu để lưu' });
    }
    await updateMainSettings({ $set: updates });
    const io = req.app.get('io');
    if (io) emitSettingsRefresh(io);
    return res.json({
      success: true,
      message: 'Đã lưu cấu hình thi học viên',
      data: {
        studentExamFiles: Object.keys(updates)
          .filter((key) => key.startsWith('studentExamFilesRaw.'))
          .reduce((files, key) => {
            files[key.slice('studentExamFilesRaw.'.length)] = updates[key];
            return files;
          }, {}),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/upload-training-file ── Tài liệu đào tạo GV/HV (Admin) ──
const trainingDir = path.join(__dirname, '..', 'uploads', 'training');
if (!fs.existsSync(trainingDir)) fs.mkdirSync(trainingDir, { recursive: true });

const ALLOWED_TRAINING_EXT = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.xlsm', '.ppt', '.pptx', '.zip', '.rar',
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.jfif', '.svg',
]);

const TRAINING_MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/bmp': '.bmp',
  'image/svg+xml': '.svg',
};

function resolveTrainingUploadExt(originalname, mimetype) {
  const ext = path.extname(originalname || '').toLowerCase();
  if (ALLOWED_TRAINING_EXT.has(ext)) return ext;
  const mime = String(mimetype || '').toLowerCase();
  if (TRAINING_MIME_EXT[mime]) return TRAINING_MIME_EXT[mime];
  if (mime.startsWith('image/')) return '.jpg';
  return '';
}

function isAllowedTrainingUpload(originalname, mimetype) {
  const ext = path.extname(originalname || '').toLowerCase();
  if (ALLOWED_TRAINING_EXT.has(ext)) return true;
  const mime = String(mimetype || '').toLowerCase();
  return mime.startsWith('image/') || Boolean(TRAINING_MIME_EXT[mime]);
}

const trainingStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, trainingDir),
  filename: (req, file, cb) => {
    const ext = resolveTrainingUploadExt(file.originalname, file.mimetype);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `training-${uniqueSuffix}${ext}`);
  },
});

const uploadTraining = multer({
  storage: trainingStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (isAllowedTrainingUpload(file.originalname, file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('Chỉ cho phép PDF, Word, Excel, PowerPoint, ZIP, RAR hoặc hình ảnh (JPG, PNG, WebP, GIF).'));
  },
});

router.post('/upload-training-file', authMiddleware, ...settingsGuard('training_upload'), (req, res) => {
  uploadTraining.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: 'File quá lớn (tối đa 25MB).' });
      }
      return res.status(400).json({ success: false, message: err.message || 'Lỗi upload' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Chưa chọn file' });
    }
    normalizeMulterFile(req.file);
    const fileUrl = `/uploads/training/${req.file.filename}`;
    return res.json({
      success: true,
      fileUrl,
      fileOriginalName: req.file.originalname || req.file.filename,
      message: 'Tải tài liệu thành công',
    });
  });
});

// ── POST /api/settings/upload-exam-warning-sound ── Âm thanh cảnh báo phòng thi TN
const examSoundDir = path.join(__dirname, '..', 'uploads', 'exam-sounds');
if (!fs.existsSync(examSoundDir)) fs.mkdirSync(examSoundDir, { recursive: true });

const EXAM_SOUND_MIME = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/wave': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/webm': '.webm',
  'audio/mp4': '.m4a',
  'audio/aac': '.aac',
  'audio/x-m4a': '.m4a',
};

const uploadExamSound = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, examSoundDir),
    filename: (req, file, cb) => {
      const fromMime = EXAM_SOUND_MIME[String(file.mimetype || '').toLowerCase()];
      const fromName = path.extname(file.originalname || '').toLowerCase();
      const ext = fromMime || (['.mp3', '.wav', '.ogg', '.webm', '.m4a', '.aac'].includes(fromName) ? fromName : '.mp3');
      cb(null, `exam-warn-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (EXAM_SOUND_MIME[mime] || ['.mp3', '.wav', '.ogg', '.webm', '.m4a', '.aac'].includes(ext)) {
      return cb(null, true);
    }
    return cb(new Error('Chỉ cho phép file âm thanh (MP3, WAV, OGG, M4A, AAC, WEBM).'));
  },
});

router.post('/upload-exam-warning-sound', authMiddleware, ...settingsGuard('student_training_write'), (req, res) => {
  uploadExamSound.single('sound')(req, res, async (err) => {
    try {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ success: false, message: 'File quá lớn (tối đa 5MB).' });
        }
        return res.status(400).json({ success: false, message: err.message || 'Lỗi upload' });
      }
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Chưa chọn file âm thanh' });
      }
      normalizeMulterFile(req.file);
      const examWarningSoundUrl = `/uploads/exam-sounds/${req.file.filename}`;
      await updateMainSettings({ $set: { examWarningSoundUrl } });
      const io = req.app.get('io');
      if (io) emitSettingsRefresh(io);
      return res.json({
        success: true,
        examWarningSoundUrl,
        fileOriginalName: req.file.originalname || req.file.filename,
        message: 'Đã tải âm thanh cảnh báo',
      });
    } catch (e) {
      return res.status(500).json({ success: false, message: e.message || 'Lỗi server' });
    }
  });
});

// ── POST /api/settings/upload-logo ── Upload logo thương hiệu (Trung tâm / GiaSuTinHoc24h × Web / Mobile) ──
const logoDir = path.join(__dirname, '..', 'uploads', 'logo');
if (!fs.existsSync(logoDir)) fs.mkdirSync(logoDir, { recursive: true });
const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, logoDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_IMAGE_EXT.has(ext)) {
      return cb(new Error('Chỉ cho phép ảnh PNG, JPG, JPEG, WEBP hoặc GIF'));
    }
    const target = normalizeLogoTarget(req.query?.target || req.body?.target);
    const prefix = LOGO_UPLOAD_TARGETS[target].prefix;
    return cb(null, `${prefix}_${Date.now()}${ext}`);
  },
});
const uploadLogo = multer({
  storage: logoStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_IMAGE_MIMES.has(mime) && ALLOWED_IMAGE_EXT.has(ext)) {
      return cb(null, true);
    }
    return cb(new Error('Chỉ cho phép ảnh PNG, JPG, JPEG, WEBP hoặc GIF'));
  },
});

router.post('/upload-logo', authMiddleware, ...settingsGuard('system_write'), uploadLogo.single('logo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    normalizeMulterFile(req.file);
    const target = normalizeLogoTarget(req.query?.target || req.body?.target);
    const meta = LOGO_UPLOAD_TARGETS[target];
    const uploadedUrl = `/uploads/logo/${req.file.filename}`;
    const settings = await updateMainSettings({ $set: { [meta.field]: uploadedUrl } });
    emitWebBrandingUpdated(req, settings);
    return res.json({
      success: true,
      target,
      field: meta.field,
      logoUrl: uploadedUrl,
      [meta.field]: uploadedUrl,
      message: `Upload ${meta.label} thành công`,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/upload-favicon ── Upload favicon (public | admin | dewskill) ──
const faviconDir = path.join(__dirname, '..', 'uploads', 'favicon');
if (!fs.existsSync(faviconDir)) fs.mkdirSync(faviconDir, { recursive: true });

const ALLOWED_FAVICON_EXT = new Set(['.png', '.ico', '.webp', '.jpg', '.jpeg', '.gif']);
const ALLOWED_FAVICON_MIMES = new Set(['image/png', 'image/x-icon', 'image/vnd.microsoft.icon', 'image/webp', 'image/jpeg', 'image/gif']);

const faviconStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, faviconDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_FAVICON_EXT.has(ext)) {
      return cb(new Error('Chỉ cho phép file ảnh (PNG, ICO, WEBP, JPG, GIF)'));
    }
    const kind = normalizeFaviconKind(req.query?.kind || req.body?.kind);
    cb(null, `favicon_${kind}_${Date.now()}${ext}`);
  },
});
const uploadFavicon = multer({
  storage: faviconStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_FAVICON_MIMES.has(mime) && ALLOWED_FAVICON_EXT.has(ext)) cb(null, true);
    else cb(new Error('Chỉ cho phép file ảnh (PNG, ICO, WEBP, JPG, GIF)'));
  },
});

router.post('/upload-favicon', authMiddleware, ...settingsGuard('system_write'), uploadFavicon.single('favicon'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    normalizeMulterFile(req.file);
    const kind = normalizeFaviconKind(req.query?.kind || req.body?.kind);
    const meta = FAVICON_UPLOAD_KINDS[kind];
    const faviconPath = `/uploads/favicon/${req.file.filename}`;
    const settings = await updateMainSettings({ $set: { [meta.field]: faviconPath } });
    emitWebBrandingUpdated(req, settings);
    return res.json({
      success: true,
      kind,
      field: meta.field,
      faviconUrl: faviconPath,
      [meta.field]: faviconPath,
      message: `Upload ${meta.label} thành công`,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/upload-invoice-logo ── Upload logo dành riêng cho hóa đơn ──
const invLogoDir = path.join(__dirname, '..', 'uploads', 'invoice_logo');
const uploadInvLogo = createSafeImageUpload(invLogoDir, 'inv_logo', 2 * 1024 * 1024);

router.post('/upload-invoice-logo', authMiddleware, ...settingsGuard('system_write'), uploadInvLogo.single('logo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file ảnh' });
    normalizeMulterFile(req.file);
    const logoUrl = `/uploads/invoice_logo/${req.file.filename}`;
    await updateMainSettings({ $set: { invoiceLogoUrl: logoUrl } });
    return res.json({ success: true, logoUrl, message: 'Upload logo hóa đơn thành công' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/settings/reset-data ── Làm mới dữ liệu hệ thống (Super Admin) ──
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Schedule = require('../models/Schedule');
const Transaction = require('../models/Transaction');
const Invoice = require('../models/Invoice');
const Message = require('../models/Message');
const SystemLog = require('../models/SystemLog');
const Notification = require('../models/Notification');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const Evaluation = require('../models/Evaluation');
const ExamResult = require('../models/ExamResult');
const Group = require('../models/Group');
const ConversationVisibility = require('../models/ConversationVisibility');
const PayrollLog = require('../models/PayrollLog');
const Employee = require('../models/Employee');

router.post('/reset-data', authMiddleware, destructiveResetGuard, ...settingsGuard('reset'), async (req, res) => {
  const { phrase, password, options = { all: true } } = req.body;
  const userId = req.user.id;

  if (phrase !== 'XOA_DU_LIEU') {
    return res.status(400).json({ success: false, message: 'Chuỗi xác nhận không hợp lệ' });
  }

  try {
    // 1. Xác thực Super Admin - kiểm tra từ DB (SystemSettings) thay vì hardcode
    if (userId === 'admin') {
      const sysSettings = await SystemSettings.findOne({ _key: 'main' });
      const pwMatch = await verifyAdminPassword(password, sysSettings);
      if (!pwMatch) {
        return res.status(400).json({ success: false, message: 'Mật khẩu Super Admin không đúng' });
      }
    } else {
      const adminUser = await Teacher.findById(userId).select('+password');
      if (!adminUser || adminUser.adminRole !== 'SUPER_ADMIN') {
        return res.status(400).json({ success: false, message: 'Chỉ Super Admin mới có quyền thao tác này' });
      }
      const isMatch = await adminUser.comparePassword(password);
      if (!isMatch) {
        return res.status(400).json({ success: false, message: 'Mật khẩu Super Admin không đúng' });
      }
    }

    // 2. Thực hiện xóa theo tùy chọn
    // Trung tâm kiểm soát đã xác thực Super Admin + chuỗi XOA_DU_LIEU + mật khẩu
    // → cho phép wipe tài chính (không phụ thuộc FINANCE_ALLOW_HARD_DELETE;
    //   flag đó chỉ chặn hard-delete từng HĐ/phiếu qua API thường).
    const isAll = options.all === true;

    if ((isAll || options.finance) && process.env.NODE_ENV === 'production') {
      logger.warn(
        '[SETTINGS] Control Center finance wipe by %s - bypass FINANCE_ALLOW_HARD_DELETE gate',
        userId,
      );
    }

    // NHÓM: HỌC VIÊN
    if (isAll || options.students) {
      await Student.deleteMany({});
      await ExamResult.deleteMany({});
      await Submission.deleteMany({});
      await Evaluation.deleteMany({});
      await Assignment.deleteMany({});
    }

    // NHÓM: TÀI CHÍNH - factory reset xóa kèm Ledger/CreditNote/Snapshot
    if (isAll || options.finance) {
      await Transaction.deleteMany({});
      await Invoice.deleteMany({});
      await PayrollLog.deleteMany({});
      try {
        const LedgerEntry = require('../models/LedgerEntry');
        const CreditNote = require('../models/CreditNote');
        const FinanceDailySnapshot = require('../models/FinanceDailySnapshot');
        await LedgerEntry.deleteMany({});
        await CreditNote.deleteMany({});
        await FinanceDailySnapshot.deleteMany({});
      } catch (wipeErr) {
        logger.warn('[SETTINGS] finance ledger wipe: %s', wipeErr.message);
      }
    }

    // NHÓM: LỊCH DẠY
    if (isAll || options.schedules) {
      await Schedule.deleteMany({});
    }

    // NHÓM: TIN NHẮN & THÔNG BÁO
    if (isAll || options.communication) {
      await Message.deleteMany({});
      await Notification.deleteMany({});
      await Group.deleteMany({});
      await ConversationVisibility.deleteMany({});
    }

    // NHÓM: NHÂN SỰ (STAFF)
    if (isAll || options.hr) {
      await Employee.deleteMany({});
    }

    // NHÓM: LOGS
    if (isAll || options.logs) {
      await SystemLog.deleteMany({});
    }

    // NHÓM 2 - DỮ LIỆU GIỮ NGUYÊN
    // Không bao giờ xóa: Teacher (Users), SystemSettings, Branch, Course.

    // Auto-unlock tất cả giáo viên
    await Teacher.updateMany({}, { $set: { isLocked: false, loginAttempts: 0, lockReason: null } });

    // 3. SYSTEM_RESET - intentional system-wide to authenticated role rooms.
    // Authz: SYSTEM_SETTINGS + Super Admin password. Payload: empty (clients clear local storage).
    const io = req.app.get('io');
    if (io) {
      emitSystemWide(io, 'SYSTEM_RESET', {});
    }

    return res.json({ success: true, message: 'Làm mới dữ liệu hệ thống thành công' });

  } catch (err) {
    logger.error('[RESET DATA ERROR]', err);
    return res.status(500).json({ success: false, message: 'Lỗi server khi reset data: ' + err.message });
  }
});

module.exports = router;
