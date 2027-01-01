// Shared branding asset keys, upload target mapping, and fallback resolvers (CommonJS for Express backend)

const LOGO_UPLOAD_TARGETS = Object.freeze({
  center_web: Object.freeze({
    field: 'logoUrl',
    prefix: 'logo_center_web',
    label: 'Logo Web App (Trung tâm)',
  }),
  center_mobile: Object.freeze({
    field: 'mobileLogoUrl',
    prefix: 'logo_center_mobile',
    label: 'Logo Mobile App (Trung tâm)',
  }),
  dewskill_web: Object.freeze({
    field: 'dewskillLogoUrl',
    prefix: 'logo_dewskill_web',
    label: 'Logo Web App (GiaSuTinHoc24h)',
  }),
  dewskill_mobile: Object.freeze({
    field: 'dewskillMobileLogoUrl',
    prefix: 'logo_dewskill_mobile',
    label: 'Logo Mobile App (GiaSuTinHoc24h)',
  }),
});

const FAVICON_UPLOAD_KINDS = Object.freeze({
  public: Object.freeze({
    field: 'faviconUrl',
    label: 'Favicon Trung tâm (HV / GV / Công khai)',
  }),
  admin: Object.freeze({
    field: 'faviconAdminUrl',
    label: 'Favicon Quản trị (Admin)',
  }),
  dewskill: Object.freeze({
    field: 'dewskillFaviconUrl',
    label: 'Favicon GiaSuTinHoc24h',
  }),
});

const DEFAULT_WEB_BRAND_ASSETS = Object.freeze({
  centerWebLogo: '/logo-thang-tin-hoc.svg',
  centerWebLogoFallback: '/logo-thang-tin-hoc.png',
  giaSuTinHoc24hWebLogo: '/brand/logo.webp',
  giaSuTinHoc24hWebLogoFallback: '/brand/logo.png',
  centerFavicon: '/favicon.svg',
  adminFavicon: '/favicon-admin.svg',
  giaSuTinHoc24hFavicon: '/brand/favicon.png',
});

function normalizeLogoTarget(rawTarget) {
  const key = String(rawTarget || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(LOGO_UPLOAD_TARGETS, key) ? key : 'center_web';
}

function normalizeFaviconKind(rawKind) {
  const key = String(rawKind || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(FAVICON_UPLOAD_KINDS, key) ? key : 'public';
}

function sanitizeBrandAssetUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  if (/^(?:https?:\/\/|\/(?!\/))/i.test(value)) {
    return value;
  }
  return '';
}

function extractPublicBrandingFields(settings) {
  const s = settings && typeof settings === 'object' ? settings : {};
  return {
    logoUrl: s.logoUrl || '',
    mobileLogoUrl: s.mobileLogoUrl || '',
    dewskillLogoUrl: s.dewskillLogoUrl || '',
    dewskillMobileLogoUrl: s.dewskillMobileLogoUrl || '',
    faviconUrl: s.faviconUrl || '',
    faviconAdminUrl: s.faviconAdminUrl || '',
    dewskillFaviconUrl: s.dewskillFaviconUrl || '',
  };
}

module.exports = {
  LOGO_UPLOAD_TARGETS,
  FAVICON_UPLOAD_KINDS,
  DEFAULT_WEB_BRAND_ASSETS,
  normalizeLogoTarget,
  normalizeFaviconKind,
  sanitizeBrandAssetUrl,
  extractPublicBrandingFields,
};
