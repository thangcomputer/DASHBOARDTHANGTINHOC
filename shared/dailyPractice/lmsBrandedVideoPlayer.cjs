'use strict';

const YT_BRANDED_PLAYER_VARS = {
  controls: 0,
  disablekb: 1,
  rel: 0,
  modestbranding: 1,
  iv_load_policy: 3,
  cc_load_policy: 0,
  cc_lang_pref: '',
  fs: 0,
  playsinline: 1,
  enablejsapi: 1,
};

const YT_IFRAME_CROP = {
  scale: 1,
  sizePercent: 100,
  translateYPercent: -50,
  webSizePercent: 100,
  webTranslateYPercent: -50,
  topVeilPx: 0,
  nativeTopMaskPx: 0,
  bottomVeilHeightPx: 0,
  bottomVeilWidthPx: 0,
  nativeBottomMaskPx: 0,
  nativeBottomMaskWidthPx: 0,
  veilGradient: 'linear-gradient(180deg,var(--yt-chrome-bg) 0%,var(--yt-chrome-bg) 78%,rgba(0,0,0,0) 100%)',
  playerBg: '#080D19',
};

const PATH_VIDEO_MODAL_LAYOUT = {
  backdrop: 'rgba(255, 255, 255, 0.42)',
  cardBg: '#1C1F26',
  headerBg: '#16181E',
  videoAreaBg: '#23262E',
  headerBorder: 'rgba(255,255,255,0.05)',
};

function buildYtBrandedPlayerVars({ origin, start = 0 }) {
  return {
    ...YT_BRANDED_PLAYER_VARS,
    origin: String(origin || ''),
    start: Math.max(0, Math.floor(Number(start) || 0)),
  };
}

function buildYtMobilePlayerVars(brandedChrome, origin, startAt) {
  const base = {
    ...YT_BRANDED_PLAYER_VARS,
    autoplay: brandedChrome ? 0 : 1,
    origin,
    start: Math.floor(startAt),
  };
  if (!brandedChrome) {
    return { ...base, controls: 1, disablekb: 0, fs: 1 };
  }
  return base;
}

function disableYouTubeCaptions(player) {
  if (!player) return;
  try { player.unloadModule?.('captions'); } catch { /* ignore */ }
  try { player.unloadModule?.('cc'); } catch { /* ignore */ }
  try { player.setOption?.('captions', 'track', {}); } catch { /* ignore */ }
  try { player.setOption?.('cc', 'track', {}); } catch { /* ignore */ }
}

module.exports = {
  YT_BRANDED_PLAYER_VARS,
  YT_IFRAME_CROP,
  PATH_VIDEO_MODAL_LAYOUT,
  buildYtBrandedPlayerVars,
  buildYtMobilePlayerVars,
  disableYouTubeCaptions,
};
