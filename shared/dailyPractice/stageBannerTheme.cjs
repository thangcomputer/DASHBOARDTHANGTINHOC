'use strict';

const DEFAULT_STAGE_BANNER_COLOR = '#0B2340';

const STAGE_BANNER_COLOR_PRESETS = Object.freeze([
  {
    id: 'navy',
    label: 'Xanh Đêm Sapphire (Mặc định)',
    hex: '#0B2340',
    from: '#102F56',
    mid: '#0B2340',
    to: '#06152A',
    accent: '#22D3EE',
  },
  {
    id: 'slate',
    label: 'Xám Đen Tối Giản',
    hex: '#1E293B',
    from: '#1E293B',
    mid: '#0F172A',
    to: '#090F1D',
    accent: '#38BDF8',
  },
  {
    id: 'ocean',
    label: 'Xanh Dương MOS',
    hex: '#0C4A6E',
    from: '#0369A1',
    mid: '#075985',
    to: '#082F49',
    accent: '#38BDF8',
  },
  {
    id: 'emerald',
    label: 'Xanh Ngọc Lục Bảo',
    hex: '#064E3B',
    from: '#047857',
    mid: '#065F46',
    to: '#022C22',
    accent: '#34D399',
  },
  {
    id: 'crimson',
    label: 'Đỏ Đô Thương Hiệu',
    hex: '#881337',
    from: '#B91C1C',
    mid: '#881337',
    to: '#450A0A',
    accent: '#FDE047',
  },
  {
    id: 'indigo',
    label: 'Chàm Học Thuật',
    hex: '#312E81',
    from: '#4338CA',
    mid: '#3730A3',
    to: '#1E1B4B',
    accent: '#A5B4FC',
  },
  {
    id: 'plum',
    label: 'Tím Hoàng Hôn',
    hex: '#581C87',
    from: '#7E22CE',
    mid: '#581C87',
    to: '#3B0764',
    accent: '#F0ABFC',
  },
  {
    id: 'amber',
    label: 'Vàng Đồng Năng Lượng',
    hex: '#78350F',
    from: '#B45309',
    mid: '#92400E',
    to: '#451A03',
    accent: '#FDE047',
  },
]);

const STAGE_BANNER_MASCOT_PRESETS = Object.freeze([
  { id: 'graduation', label: 'Mũ Tốt nghiệp', group: 'dewdrop', image: '/assets/mascots/mascot-graduation.png' },
  { id: 'coder', label: 'Kính Lập trình', group: 'dewdrop', image: '/assets/mascots/mascot-coder.png' },
  { id: 'astronaut', label: 'Phi hành gia', group: 'dewdrop', image: '/assets/mascots/mascot-astronaut.png' },
  { id: 'gaming', label: 'Tai nghe Gaming', group: 'dewdrop', image: '/assets/mascots/mascot-gaming.png' },
  { id: 'superhero', label: 'Siêu anh hùng', group: 'dewdrop', image: '/assets/mascots/mascot-superhero.png' },
  { id: 'mos_crown', label: 'Vương miện MOS', group: 'dewdrop', image: '/assets/mascots/mascot-mos-crown.png' },
  { id: 'seasonal:normal', label: 'Giọt nước Chuẩn', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-normal.png' },
  { id: 'seasonal:tet', label: 'Tết Nguyên Đán', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-tet.png' },
  { id: 'seasonal:new-year', label: 'Năm mới', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-new-year.png' },
  { id: 'seasonal:8-3', label: 'Quốc tế 8/3', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-8-3.png' },
  { id: 'seasonal:30-4', label: 'Lễ 30/4', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-flag.png' },
  { id: 'seasonal:2-9', label: 'Quốc khánh 2/9', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-2-9.png' },
  { id: 'seasonal:trung-thu', label: 'Trung Thu', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-trung-thu.png' },
  { id: 'seasonal:19-11', label: 'Ngày 19/11', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-19-11.png' },
  { id: 'seasonal:20-11', label: 'Nhà giáo 20/11', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-20-11.png' },
  { id: 'seasonal:noel', label: 'Giáng Sinh', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-noel.png' },
  { id: 'seasonal:van-hoa', label: 'Ngày Văn hóa', group: 'seasonal', image: '/assets/mascots/seasonal/mascot-van-hoa.png' },
]);

const VALID_MASCOT_IDS = new Set(['', 'custom', ...STAGE_BANNER_MASCOT_PRESETS.map((m) => m.id)]);
const MASCOT_BY_ID = new Map(STAGE_BANNER_MASCOT_PRESETS.map((m) => [m.id, m]));
const PRESET_BY_HEX = new Map(STAGE_BANNER_COLOR_PRESETS.map((p) => [p.hex, p]));

function normalizeStageBannerColor(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    const [, r, g, b] = value.toUpperCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^#[0-9a-f]{6}$/i.test(value)) {
    return value.toUpperCase();
  }
  return null;
}

function normalizeStageBannerMascot(raw) {
  const value = String(raw || '').trim();
  if (!value || value === 'auto') return '';
  return VALID_MASCOT_IDS.has(value) ? value : null;
}

function hexToRgb(hex) {
  const clean = String(hex || DEFAULT_STAGE_BANNER_COLOR).replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function shiftHex(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  if (amount >= 0) {
    return rgbToHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount);
  }
  const factor = 1 + amount;
  return rgbToHex(r * factor, g * factor, b * factor);
}

function isLightHex(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

function resolveStageBannerPalette(bannerColor, { locked = false, done = false } = {}) {
  if (locked) {
    return {
      baseHex: '#475569',
      from: '#475569',
      mid: '#334155',
      to: '#1E293B',
      isLightBg: false,
      textColor: '#FFFFFF',
      subTextColor: 'rgba(226, 232, 240, 0.85)',
      dividerColor: 'rgba(255, 255, 255, 0.18)',
      borderColor: 'rgba(148, 163, 184, 0.35)',
      glassBg: 'rgba(255, 255, 255, 0.08)',
      glassBorder: 'rgba(255, 255, 255, 0.18)',
      waveBg: 'rgba(255, 255, 255, 0.06)',
      waveSecondaryBg: 'rgba(255, 255, 255, 0.03)',
      pillBg: 'rgba(255, 255, 255, 0.12)',
      pillBorder: 'rgba(255, 255, 255, 0.24)',
      pillText: '#E2E8F0',
      trackBg: 'rgba(255, 255, 255, 0.16)',
      progressFill: '#94A3B8',
      progressDot: '#CBD5E1',
      countTextColor: '#E2E8F0',
      guideBtnBg: 'rgba(255, 255, 255, 0.10)',
      guideBtnBorder: 'rgba(255, 255, 255, 0.20)',
      guideIconColor: '#FFFFFF',
    };
  }

  const normalized = normalizeStageBannerColor(bannerColor) || DEFAULT_STAGE_BANNER_COLOR;
  const preset = PRESET_BY_HEX.get(normalized);
  const from = preset ? preset.from : shiftHex(normalized, 0.12);
  const mid = preset ? preset.mid : normalized;
  const to = preset ? preset.to : shiftHex(normalized, -0.32);
  const light = preset ? false : isLightHex(normalized);
  const progressFill = done ? '#22C55E' : (preset ? preset.accent : (light ? '#DC2626' : '#2DD4BF'));
  const progressDot = done ? '#4ADE80' : (preset ? preset.accent : (light ? '#EF4444' : '#5EEAD4'));

  if (light) {
    return {
      baseHex: normalized,
      from,
      mid,
      to,
      isLightBg: true,
      textColor: '#0F172A',
      subTextColor: '#475569',
      dividerColor: 'rgba(15, 23, 42, 0.14)',
      borderColor: 'rgba(15, 23, 42, 0.14)',
      glassBg: 'rgba(255, 255, 255, 0.72)',
      glassBorder: 'rgba(15, 23, 42, 0.12)',
      waveBg: 'rgba(255, 255, 255, 0.35)',
      waveSecondaryBg: 'rgba(15, 23, 42, 0.04)',
      pillBg: 'rgba(15, 23, 42, 0.07)',
      pillBorder: 'rgba(15, 23, 42, 0.15)',
      pillText: '#1E293B',
      trackBg: 'rgba(15, 23, 42, 0.12)',
      progressFill,
      progressDot,
      countTextColor: '#1E293B',
      guideBtnBg: 'rgba(255, 255, 255, 0.76)',
      guideBtnBorder: 'rgba(15, 23, 42, 0.14)',
      guideIconColor: '#1E293B',
    };
  }

  return {
    baseHex: normalized,
    from,
    mid,
    to,
    isLightBg: false,
    textColor: '#FFFFFF',
    subTextColor: 'rgba(226, 232, 240, 0.86)',
    dividerColor: 'rgba(255, 255, 255, 0.22)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
    glassBg: 'rgba(255, 255, 255, 0.09)',
    glassBorder: 'rgba(125, 211, 252, 0.28)',
    waveBg: 'rgba(56, 189, 248, 0.10)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.05)',
    pillBg: 'rgba(255, 255, 255, 0.10)',
    pillBorder: 'rgba(255, 255, 255, 0.22)',
    pillText: '#F1F5F9',
    trackBg: 'rgba(255, 255, 255, 0.15)',
    progressFill,
    progressDot,
    countTextColor: '#F8FAFC',
    guideBtnBg: 'rgba(255, 255, 255, 0.10)',
    guideBtnBorder: 'rgba(255, 255, 255, 0.22)',
    guideIconColor: '#FFFFFF',
  };
}

function getStageBannerMascotPreset(id) {
  return MASCOT_BY_ID.get(String(id || '').trim()) || null;
}

function resolveUnitBannerMascot(unit) {
  const mascot = String(unit?.bannerMascot || '').trim();
  const imageUrl = String(unit?.imageUrl || '').trim();
  if (mascot === 'custom') {
    return imageUrl
      ? { mode: 'custom', mascotId: '', customUrl: imageUrl }
      : { mode: 'auto', mascotId: '', customUrl: '' };
  }
  if (mascot && MASCOT_BY_ID.has(mascot)) {
    return { mode: 'preset', mascotId: mascot, customUrl: '' };
  }
  if (imageUrl) {
    return { mode: 'custom', mascotId: '', customUrl: imageUrl };
  }
  return { mode: 'auto', mascotId: '', customUrl: '' };
}

module.exports = {
  DEFAULT_STAGE_BANNER_COLOR,
  STAGE_BANNER_COLOR_PRESETS,
  STAGE_BANNER_MASCOT_PRESETS,
  normalizeStageBannerColor,
  normalizeStageBannerMascot,
  resolveStageBannerPalette,
  getStageBannerMascotPreset,
  resolveUnitBannerMascot,
};
