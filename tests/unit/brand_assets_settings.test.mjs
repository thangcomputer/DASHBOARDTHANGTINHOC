import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  LOGO_UPLOAD_TARGETS,
  FAVICON_UPLOAD_KINDS,
  DEFAULT_WEB_BRAND_ASSETS,
  normalizeLogoTarget,
  normalizeFaviconKind,
  sanitizeBrandAssetUrl,
  pickBrandBranding,
} from '../../shared/branding/brandAssets.mjs';

const require = createRequire(import.meta.url);
const cjsBrand = require('../../shared/branding/brandAssets.cjs');

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Shared brandAssets (ESM & CJS) map all 4 logo targets, 3 favicon kinds, sanitize URLs, and isolate Center vs GiaSuTinHoc24h', () => {
  assert.deepEqual(Object.keys(LOGO_UPLOAD_TARGETS), ['center_web', 'center_mobile', 'dewskill_web', 'dewskill_mobile']);
  assert.deepEqual(Object.keys(cjsBrand.LOGO_UPLOAD_TARGETS), ['center_web', 'center_mobile', 'dewskill_web', 'dewskill_mobile']);
  assert.deepEqual(Object.keys(FAVICON_UPLOAD_KINDS), ['public', 'admin', 'dewskill']);
  assert.deepEqual(Object.keys(cjsBrand.FAVICON_UPLOAD_KINDS), ['public', 'admin', 'dewskill']);

  assert.equal(normalizeLogoTarget('DEWSKILL_MOBILE'), 'dewskill_mobile');
  assert.equal(normalizeLogoTarget('unknown'), 'center_web');
  assert.equal(normalizeFaviconKind('DEWSKILL'), 'dewskill');
  assert.equal(normalizeFaviconKind('admin'), 'admin');
  assert.equal(normalizeFaviconKind('other'), 'public');

  // URL sanitization blocks XSS schemes and protocol-relative URLs
  assert.equal(sanitizeBrandAssetUrl('/uploads/logo/a.png'), '/uploads/logo/a.png');
  assert.equal(sanitizeBrandAssetUrl('https://cdn.example.com/logo.webp'), 'https://cdn.example.com/logo.webp');
  assert.equal(sanitizeBrandAssetUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeBrandAssetUrl('//evil.com/x.png'), '');
  assert.equal(sanitizeBrandAssetUrl('data:text/html,<script>'), '');

  const settings = {
    logoUrl: '/uploads/logo/center-web.png',
    mobileLogoUrl: '/uploads/logo/center-mobile.png',
    dewskillLogoUrl: '/uploads/logo/dew-web.png',
    dewskillMobileLogoUrl: '/uploads/logo/dew-mobile.png',
    faviconUrl: '/uploads/favicon/center.png',
    faviconAdminUrl: '/uploads/favicon/admin.png',
    dewskillFaviconUrl: '/uploads/favicon/dew.png',
  };

  // Center vs GiaSuTinHoc24h strict separation
  assert.equal(pickBrandBranding(settings, { brand: 'center', platform: 'web' }).logoUrl, '/uploads/logo/center-web.png');
  assert.equal(pickBrandBranding(settings, { brand: 'center', platform: 'mobile' }).logoUrl, '/uploads/logo/center-mobile.png');
  assert.equal(pickBrandBranding(settings, { brand: 'dewskill', platform: 'web' }).logoUrl, '/uploads/logo/dew-web.png');
  assert.equal(pickBrandBranding(settings, { brand: 'dewskill', platform: 'mobile' }).logoUrl, '/uploads/logo/dew-mobile.png');
  assert.equal(pickBrandBranding(settings, { brand: 'center', zone: 'public' }).faviconUrl, '/uploads/favicon/center.png');
  assert.equal(pickBrandBranding(settings, { brand: 'center', zone: 'admin' }).faviconUrl, '/uploads/favicon/admin.png');
  assert.equal(pickBrandBranding(settings, { brand: 'dewskill', zone: 'public' }).faviconUrl, '/uploads/favicon/dew.png');

  // Mobile falls back to same-brand Web logo, never cross-brand
  const webOnly = { logoUrl: '/uploads/logo/center-web.png', dewskillLogoUrl: '/uploads/logo/dew-web.png' };
  assert.equal(pickBrandBranding(webOnly, { brand: 'center', platform: 'mobile' }).logoUrl, '/uploads/logo/center-web.png');
  assert.equal(pickBrandBranding(webOnly, { brand: 'dewskill', platform: 'mobile' }).logoUrl, '/uploads/logo/dew-web.png');

  // Defaults when empty
  assert.equal(pickBrandBranding({}, { brand: 'center', platform: 'web' }).logoUrl, DEFAULT_WEB_BRAND_ASSETS.centerWebLogo);
  assert.equal(pickBrandBranding({}, { brand: 'dewskill', platform: 'web' }).logoUrl, DEFAULT_WEB_BRAND_ASSETS.giaSuTinHoc24hWebLogo);
  assert.equal(pickBrandBranding({}, { brand: 'dewskill', zone: 'public' }).faviconUrl, DEFAULT_WEB_BRAND_ASSETS.giaSuTinHoc24hFavicon);
});

test('Backend model, settings routes, Admin UI, Web App, and Mobile App wire separate Center & GiaSuTinHoc24h logos and favicons', () => {
  const model = read('models/SystemSettings.js');
  const routes = read('routes/settingsRoutes.js');
  const apiJs = read('client/src/services/api.js');
  const adminTab = read('client/src/components/WebSettingsTab.jsx');
  const faviconSwitcher = read('client/src/components/FaviconSwitcher.jsx');
  const dashboardLayout = read('client/src/components/DashboardLayout.jsx');
  const freePortalPage = read('client/src/components/FreePortalPage.jsx');
  const mobileApi = read('thang-tin-hoc-mobile/src/services/webSettingsApi.ts');
  const mobileUi = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  const mobileLogin = read('thang-tin-hoc-mobile/src/screens/LoginScreen.tsx');
  const mobileApp = read('thang-tin-hoc-mobile/App.tsx');

  for (const field of ['logoUrl:', 'mobileLogoUrl:', 'dewskillLogoUrl:', 'dewskillMobileLogoUrl:', 'faviconUrl:', 'faviconAdminUrl:', 'dewskillFaviconUrl:']) {
    assert.ok(model.includes(field), `SystemSettings model missing ${field}`);
  }

  assert.ok(routes.includes('extractPublicBrandingFields'), 'GET /web must return all public branding fields');
  assert.ok(routes.includes("emitSystemWide(io, 'web-settings:updated'"), 'Backend must broadcast web-settings:updated on branding changes');
  assert.ok(routes.includes('normalizeLogoTarget'), 'POST /upload-logo must support target selection');
  assert.ok(routes.includes('normalizeFaviconKind'), 'POST /upload-favicon must support dewskill/admin/public kinds');

  assert.ok(apiJs.includes("'dewskill_mobile'"), 'Client api.settings.uploadLogo must allow dewskill_mobile target');
  assert.ok(apiJs.includes("'dewskill'"), 'Client api.settings.uploadFavicon must allow dewskill kind');

  // Admin WebSettingsTab exposes all 7 fields clearly separated
  for (const needle of [
    'Logo Web App (Trung tâm)',
    'Logo Mobile App (Trung tâm)',
    'Favicon Trung tâm (HV / GV / Công khai)',
    'Favicon Quản trị (Admin / Nhân viên)',
    'Logo Web App (GiaSuTinHoc24h)',
    'Logo Mobile App (GiaSuTinHoc24h)',
    'Favicon GiaSuTinHoc24h',
  ]) {
    assert.ok(adminTab.includes(needle), `WebSettingsTab missing "${needle}"`);
  }

  // Web App dynamic consumers
  assert.ok(faviconSwitcher.includes('dewskillFaviconUrl'), 'FaviconSwitcher must read dynamic dewskillFaviconUrl');
  assert.ok(faviconSwitcher.includes("socket.on('web-settings:updated'"), 'FaviconSwitcher must sync realtime via socket');
  assert.ok(dashboardLayout.includes('giaSuTinHoc24hBrandLogo'), 'DashboardLayout must render dynamic DewSkill logo separately from Center logo');
  assert.ok(freePortalPage.includes('dewskillLogoUrl'), 'FreePortalPage must render dynamic DewSkill logo');
  assert.ok(!freePortalPage.includes('favLink.setAttribute'), 'FreePortalPage must not overwrite dynamic FaviconSwitcher with hardcoded favicon');

  // Mobile App dynamic consumers
  assert.ok(mobileApi.includes('dewskillMobileLogoUrl') && mobileApi.includes('centerMobileLogoUrl'), 'Mobile webSettingsApi must map both Center and DewSkill mobile logos');
  assert.ok(mobileApi.includes('resolveMobileWebFavicon') && mobileApi.includes('mapBrandAssetsFromData'), 'Mobile webSettingsApi must resolve brand-isolated favicons and map realtime socket payloads');
  assert.ok(mobileUi.includes('getMobileBrandLogoUrl(activeBrand'), 'Mobile BrandingTopBar must load separate Center vs DewSkill mobile logo');
  assert.ok(mobileLogin.includes('brandAssets?.dewskillMobileLogoUrl') && mobileLogin.includes('brandAssets?.centerMobileLogoUrl'), 'Mobile LoginScreen must pick dynamic brand logo');
  assert.ok(mobileApp.includes('MobileWebFaviconBridge'), 'Mobile App.tsx must sync web favicon by account brand');
  assert.ok(mobileApp.includes('apple-touch-icon') && mobileApp.includes('shortcut icon'), 'Mobile App.tsx must update icon, shortcut icon, and apple-touch-icon links');
  assert.ok(mobileApp.includes('visibilitychange') && mobileApp.includes('appendCacheBuster'), 'Mobile App.tsx must bust favicon cache and refresh on focus/visibilitychange');

  const serverJs = read('server.js');
  assert.ok(serverJs.includes("isPublicMediaAsset") && serverJs.includes("'Cross-Origin-Resource-Policy', 'cross-origin'"), 'server.js must allow cross-origin loading of public favicon/logo uploads');
});
