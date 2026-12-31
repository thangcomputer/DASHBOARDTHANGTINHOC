// Shared branding asset keys, upload target mapping, and fallback resolvers (ESM)
// Used by Web App (Vite), Mobile App (Expo/RN), and Unit Tests.

export const LOGO_UPLOAD_TARGETS = Object.freeze({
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

export const FAVICON_UPLOAD_KINDS = Object.freeze({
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

export const DEFAULT_WEB_BRAND_ASSETS = Object.freeze({
  centerWebLogo: '/logo-thang-tin-hoc.svg',
  centerWebLogoFallback: '/logo-thang-tin-hoc.png',
  giaSuTinHoc24hWebLogo: '/brand/logo.webp',
  giaSuTinHoc24hWebLogoFallback: '/brand/logo.png',
  centerFavicon: '/favicon.svg',
  adminFavicon: '/favicon-admin.svg',
  giaSuTinHoc24hFavicon: '/brand/favicon.png',
});

export function normalizeLogoTarget(rawTarget) {
  const key = String(rawTarget || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(LOGO_UPLOAD_TARGETS, key) ? key : 'center_web';
}

export function normalizeFaviconKind(rawKind) {
  const key = String(rawKind || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(FAVICON_UPLOAD_KINDS, key) ? key : 'public';
}

export function sanitizeBrandAssetUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  if (/^(?:https?:\/\/|\/(?!\/))/i.test(value)) {
    return value;
  }
  return '';
}

export function pickBrandBranding(settings, { brand = 'center', platform = 'web', zone = 'public' } = {}) {
  const data = settings && typeof settings === 'object' ? settings : {};
  const isDew = brand === 'dewskill';
  const isMobile = platform === 'mobile';
  const isAdmin = zone === 'admin';

  const centerWeb = String(data.logoUrl || '').trim();
  const centerMobile = String(data.mobileLogoUrl || '').trim();
  const dewWeb = String(data.dewskillLogoUrl || '').trim();
  const dewMobile = String(data.dewskillMobileLogoUrl || '').trim();

  const customLogo = isDew
    ? (isMobile ? (dewMobile || dewWeb) : dewWeb)
    : (isMobile ? (centerMobile || centerWeb) : centerWeb);

  const defaultWebLogo = isDew
    ? DEFAULT_WEB_BRAND_ASSETS.giaSuTinHoc24hWebLogo
    : DEFAULT_WEB_BRAND_ASSETS.centerWebLogo;

  const defaultWebLogoFallback = isDew
    ? DEFAULT_WEB_BRAND_ASSETS.giaSuTinHoc24hWebLogoFallback
    : DEFAULT_WEB_BRAND_ASSETS.centerWebLogoFallback;

  const customFavicon = isAdmin
    ? String(data.faviconAdminUrl || '').trim()
    : isDew
      ? String(data.dewskillFaviconUrl || '').trim()
      : String(data.faviconUrl || '').trim();

  const defaultFavicon = isAdmin
    ? DEFAULT_WEB_BRAND_ASSETS.adminFavicon
    : isDew
      ? DEFAULT_WEB_BRAND_ASSETS.giaSuTinHoc24hFavicon
      : DEFAULT_WEB_BRAND_ASSETS.centerFavicon;

  return {
    customLogo,
    logoUrl: customLogo || (isMobile ? '' : defaultWebLogo),
    defaultWebLogo,
    defaultWebLogoFallback,
    customFavicon,
    faviconUrl: customFavicon || defaultFavicon,
    defaultFavicon,
  };
}
