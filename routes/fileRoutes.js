const express = require('express');
const multer = require('multer');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { policyShadowFile } = require('../middleware/policyShadowFile');
const { filesCutoverGate } = require('../middleware/filesCutoverGate');
const logger = require('../config/logger');
const fs = require('fs');
const path = require('path');
const fileService = require('../services/fileService');
const { normalizeMulterFile } = require('../utils/escapeRegex');
const { validateUploadedFileMagic, detectUploadedImageExt } = require('../utils/uploadSniff');

const IMAGE_MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/** Phase 7.18: auth → policyShadowFile → filesCutoverGate → handler */
function filesGuard(action) {
  return [policyShadowFile(action), filesCutoverGate(action)];
}

function uploadMiddleware(req, res, next) {
  const category = String(req.query.category || req.body?.category || 'general').toLowerCase();
  let uploader;
  try {
    uploader = fileService.createUploader(category);
  } catch (err) {
    // Drain body để proxy/browser nhận JSON 400 thay vì ERR_CONNECTION_RESET
    req.resume();
    return res.status(err.status || 400).json({ success: false, message: err.message });
  }
  uploader.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        const cfg = fileService.getCategoryConfig(category);
        const mb = cfg ? Math.round(cfg.maxBytes / (1024 * 1024)) : '?';
        return res.status(400).json({ success: false, message: 'File qua lon (toi da ' + mb + 'MB)' });
      }
      return res.status(400).json({ success: false, message: err.message || 'Loi upload' });
    }
    req.fileCategory = category;
    next();
  });
}

// POST /api/files/upload?category=general
router.post(
  '/upload',
  authMiddleware,
  ...filesGuard('upload'),
  uploadMiddleware,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Chua chon file' });
      }
      normalizeMulterFile(req.file);
      const ext = path.extname(req.file.originalname || req.file.filename || '').toLowerCase();
      if (ext && req.file.path) {
        const sniff = validateUploadedFileMagic(req.file.path, ext);
        if (!sniff.ok) {
          const detectedImageExt = req.fileCategory === 'avatars'
            ? detectUploadedImageExt(req.file.path)
            : null;
          if (detectedImageExt && IMAGE_MIME_BY_EXT[detectedImageExt]) {
            const dir = path.dirname(req.file.path);
            const curBase = path.basename(req.file.filename, path.extname(req.file.filename));
            const nextFilename = `${curBase}${detectedImageExt}`;
            const nextPath = path.join(dir, nextFilename);
            try {
              fs.renameSync(req.file.path, nextPath);
              const origBase = path.basename(req.file.originalname || 'avatar', path.extname(req.file.originalname || ''));
              req.file.filename = nextFilename;
              req.file.path = nextPath;
              req.file.originalname = `${origBase || 'avatar'}${detectedImageExt}`;
              req.file.mimetype = IMAGE_MIME_BY_EXT[detectedImageExt];
            } catch {
              try { if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path); } catch { /* ignore */ }
              return res.status(400).json({ success: false, message: 'Không thể xử lý tệp ảnh tải lên. Vui lòng thử lại.' });
            }
          } else {
            try { if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path); } catch { /* ignore */ }
            const msg = req.fileCategory === 'avatars'
              ? 'Nội dung tệp không phải hình ảnh hợp lệ (hỗ trợ JPG, PNG, GIF, WEBP).'
              : 'Nội dung file không khớp định dạng cho phép.';
            return res.status(400).json({ success: false, message: msg });
          }
        }
      }
      const asset = await fileService.registerUploadedFile(req.file, {
        category: req.fileCategory,
        uploadedBy: String(req.user.id || req.user._id || ''),
        uploadedByRole: req.user.role || '',
        relatedType: req.body?.relatedType || '',
        relatedId: req.body?.relatedId || '',
      });
      return res.status(201).json({
        success: true,
        message: 'Upload thanh cong',
        data: {
          id: asset._id,
          url: asset.url,
          fileUrl: asset.url,
          originalName: asset.originalName,
          size: asset.size,
          category: asset.category,
          expiresAt: asset.expiresAt,
        },
      });
    } catch (err) {
      logger.error('[FILES] upload:', err);
      return res.status(err.status || 500).json({ success: false, message: err.message || 'Loi server' });
    }
  },
);

// GET /api/files/stats
router.get(
  '/stats',
  authMiddleware,
  ...filesGuard('stats'),
  async (req, res) => {
    try {
      const stats = await fileService.getStats();
      res.json({
        success: true,
        data: {
          ...stats,
          totals: {
            ...stats.totals,
            totalSizeLabel: fileService.formatBytes(stats.totals.totalSize),
          },
          byCategory: stats.byCategory.map((r) => ({
            category: r._id,
            count: r.count,
            totalSize: r.totalSize,
            totalSizeLabel: fileService.formatBytes(r.totalSize),
          })),
        },
      });
    } catch (err) {
      logger.error('[FILES] stats:', err);
      res.status(500).json({ success: false, message: 'Loi server' });
    }
  },
);

// GET /api/files/categories
router.get('/categories', authMiddleware, ...filesGuard('categories'), (req, res) => {
  const list = Object.entries(fileService.CATEGORIES).map(([key, cfg]) => ({
    key,
    maxBytes: cfg.maxBytes,
    maxLabel: fileService.formatBytes(cfg.maxBytes),
    exts: cfg.exts,
  }));
  res.json({ success: true, data: list });
});

// GET /api/files
router.get(
  '/',
  authMiddleware,
  ...filesGuard('list'),
  async (req, res) => {
    try {
      const { page, limit, category, status, q, uploadedBy } = req.query;
      const result = await fileService.listAssets({ page, limit, category, status, q, uploadedBy });
      res.json({
        success: true,
        data: result.data.map((f) => ({
          ...f,
          sizeLabel: fileService.formatBytes(f.size),
        })),
        pagination: result.pagination,
      });
    } catch (err) {
      logger.error('[FILES] list:', err);
      res.status(500).json({ success: false, message: 'Loi server' });
    }
  },
);

// POST /api/files/purge-expired
router.post(
  '/purge-expired',
  authMiddleware,
  ...filesGuard('purge_expired'),
  async (req, res) => {
    try {
      const result = await fileService.purgeExpired();
      res.json({ success: true, message: 'Da don ' + result.purged + ' file het han', data: result });
    } catch (err) {
      logger.error('[FILES] purge:', err);
      res.status(500).json({ success: false, message: 'Loi server' });
    }
  },
);

// DELETE /api/files/:id
router.delete('/:id', authMiddleware, ...filesGuard('delete'), async (req, res) => {
  try {
    const asset = await fileService.deleteById(req.params.id, req.user);
    res.json({ success: true, message: 'Da xoa file', data: { id: asset._id, status: asset.status } });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message || 'Loi server' });
  }
});

module.exports = router;
