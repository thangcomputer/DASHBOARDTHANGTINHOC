/**
 * Helper dùng chung cho Web (PathView.jsx) và Mobile (DailyPracticeScreen.tsx)
 * để hiển thị danh sách Chủ đề dạng accordion bấm mở bên dưới lộ trình,
 * hiển thị ổ khóa cho chủ đề bị khóa và chỉ hiện Cúp Vàng khi hoàn thành 100% khóa học.
 */

/**
 * Xác định lý do khóa chủ đề để tách bạch rõ:
 * - 'admin': Admin chủ động khóa (kể cả đã mua khóa học, không hiện nút mua gói).
 * - 'subscription': Chưa mua khóa học / hết hạn gói (mới hiện thông báo đăng ký khóa học).
 * - 'sequential': Đã có quyền học nhưng cần hoàn thành chủ đề trước theo trình tự.
 * - null: Đang mở bình thường.
 * @param {any} topicItem
 * @param {Set<string> | null | undefined} [lockedTopicIds]
 * @returns {'subscription' | 'admin' | 'sequential' | null}
 */
export function getTopicLockReason(topicItem, lockedTopicIds = undefined) {
  if (!topicItem) return null;
  if (topicItem?.topic?.unlockMode === 'locked' || topicItem?.topic?.adminLocked) {
    return 'admin';
  }
  const hasFullAccess = topicItem?.topic?.hasFullAccess === true;
  const id = String(topicItem?.topic?.id || '');
  if (!hasFullAccess && id && lockedTopicIds && typeof lockedTopicIds.has === 'function' && lockedTopicIds.has(id)) {
    return 'subscription';
  }
  if (!hasFullAccess && topicItem?.topic?.requiresSubscription) {
    return 'subscription';
  }
  if (topicItem?.topic?.requiresPreviousTopic) {
    return 'sequential';
  }
  const units = Array.isArray(topicItem?.units) ? topicItem.units : [];
  const allUnitsLocked = units.length > 0 && units.every((u) => u?.state === 'locked');
  if (Boolean(topicItem?.locked) || allUnitsLocked) {
    if (!hasFullAccess && units.some((u) => u?.requiresSubscription)) return 'subscription';
    if (units.some((u) => u?.adminLocked)) return 'admin';
    return 'sequential';
  }
  return null;
}

/**
 * @param {any} topicItem
 * @param {Set<string> | null | undefined} [lockedTopicIds]
 * @returns {boolean}
 */
export function isTopicLockedItem(topicItem, lockedTopicIds = undefined) {
  return Boolean(getTopicLockReason(topicItem, lockedTopicIds));
}

/**
 * @param {any} topicItem
 * @param {boolean} [locked]
 * @returns {boolean}
 */
export function isTopicCompletedItem(topicItem, locked = false) {
  if (locked || !topicItem) return false;
  const total = Number(topicItem?.totalUnits) || 0;
  const done = Number(topicItem?.completedUnits) || 0;
  return total > 0 && done >= total;
}

/**
 * @param {any[]} [topics]
 * @param {Set<string> | null | undefined} [lockedTopicIds]
 * @returns {boolean}
 */
export function isEntireCourseCompleted(topics = [], lockedTopicIds = undefined) {
  if (!Array.isArray(topics) || topics.length === 0) return false;
  return topics.every((item) => isTopicCompletedItem(item, isTopicLockedItem(item, lockedTopicIds)));
}

/**
 * @template T
 * @param {T} unit
 * @param {boolean | 'subscription' | 'admin' | 'sequential' | null} [topicLockOrReason]
 * @returns {T}
 */
export function resolveDisplayUnitForTopic(unit, topicLockOrReason = false) {
  /** @type {'subscription' | 'admin' | 'sequential' | null} */
  const reason = typeof topicLockOrReason === 'string'
    ? /** @type {'subscription' | 'admin' | 'sequential'} */ (topicLockOrReason)
    : (topicLockOrReason ? 'subscription' : null);
  if (!reason || !unit) return unit;
  const raw = /** @type {any} */ (unit);
  return /** @type {T} */ ({
    ...raw,
    state: 'locked',
    requiresSubscription: reason === 'subscription',
    adminLocked: reason === 'admin',
    requiresPreviousTopic: reason === 'sequential',
    steps: Array.isArray(raw.steps)
      ? raw.steps.map((step) => ({ ...step, state: 'locked' }))
      : [],
    pathNodes: Array.isArray(raw.pathNodes)
      ? raw.pathNodes.map((node) => ({
        ...node,
        state: 'locked',
        levels: Array.isArray(node.levels)
          ? node.levels.map((lv) => ({ ...lv, state: 'locked' }))
          : [],
      }))
      : [],
  });
}

/**
 * @template TTopic
 * @param {TTopic[]} [topics]
 * @param {string} [unitId]
 * @param {Set<string> | null | undefined} [lockedTopicIds]
 * @returns {{ topicItem: TTopic; topicLocked: boolean; lockReason: 'subscription' | 'admin' | 'sequential' | null; unit: any } | null}
 */
export function findUnitAndTopic(topics = [], unitId = '', lockedTopicIds = undefined) {
  const targetId = String(unitId || '');
  if (!targetId || !Array.isArray(topics)) return null;
  for (const topicItem of topics) {
    const units = Array.isArray(/** @type {any} */ (topicItem)?.units) ? /** @type {any} */ (topicItem).units : [];
    const rawUnit = units.find((u) => String(u?.id || '') === targetId);
    if (rawUnit) {
      const lockReason = getTopicLockReason(topicItem, lockedTopicIds);
      return {
        topicItem,
        topicLocked: Boolean(lockReason),
        lockReason,
        unit: resolveDisplayUnitForTopic(rawUnit, lockReason),
      };
    }
  }
  return null;
}

/**
 * Chuẩn hóa tiêu đề hiển thị trên banner của từng bài trong lộ trình.
 * Tránh lặp "Bài 1. Bài 1..." nếu tiêu đề đã bắt đầu bằng "Bài"/"Lesson".
 * @param {any} unit
 * @returns {string}
 */
export function formatUnitBannerTitle(unit) {
  const rawTitle = String(unit?.title || '').trim();
  const idx = Number(unit?.index) || 0;
  if (!rawTitle) return idx ? `Bài ${idx}` : 'Bài học';
  if (/^(bài|lesson)\b/i.test(rawTitle)) return rawTitle;
  return idx ? `Bài ${idx}. ${rawTitle}` : rawTitle;
}

/**
 * Chuẩn hóa tiêu đề hiển thị trên Hero Banner của Chủ đề (cấp cha).
 * Tránh lặp "CHỦ ĐỀ 1" + "Chủ đề 1. ..." khi tên đã bắt đầu bằng "Chủ đề"/"Topic".
 * @param {any} topicItem
 * @param {number} [topicIndex]
 * @returns {string}
 */
export function formatTopicBannerTitle(topicItem, topicIndex = 0) {
  const rawName = String(topicItem?.topic?.name || '').trim();
  const num = (Number(topicIndex) || 0) + 1;
  if (!rawName) return `Chủ đề ${num}`;
  if (/^(chủ đề|topic)(?=\s|$|[.:–—-])/i.test(rawName)) return rawName;
  return `Chủ đề ${num}. ${rawName}`;
}

/**
 * Bảng màu thẻ sáng gọn nhẹ (Hình 2) cho cấp con Bài học (UnitStageHeader),
 * giúp banner tối nổi bật (Hình 1) của Chủ đề ở trên tạo phân cấp rõ ràng.
 * @param {any} unit
 * @param {{ locked?: boolean; done?: boolean; activeAndStarted?: boolean }} [opts]
 */
export function resolveLessonCardPalette(unit, { locked = false, done = false, activeAndStarted = false } = {}) {
  const base = {
    isLightBg: true,
    waveBg: 'transparent',
    waveSecondaryBg: 'transparent',
    textColor: '#0F172A',
    subTextColor: '#64748B',
    countTextColor: '#334155',
    dividerColor: 'rgba(15, 23, 42, 0.10)',
    trackBg: '#E2E8F0',
    guideBtnBg: '#F8FAFC',
    guideBtnBorder: '#CBD5E1',
    guideIconColor: '#334155',
  };
  if (done) {
    return {
      ...base,
      from: '#FFFFFF',
      mid: '#FFFFFF',
      to: '#F0FDF4',
      borderColor: '#86EFAC',
      glassBg: '#DCFCE7',
      glassBorder: '#BBF7D0',
      progressFill: '#16A34A',
      progressDot: '#22C55E',
      pillBg: '#DCFCE7',
      pillBorder: '#86EFAC',
      pillText: '#15803D',
    };
  }
  if (activeAndStarted) {
    return {
      ...base,
      from: '#FFFFFF',
      mid: '#FFFFFF',
      to: '#F8FCFF',
      borderColor: '#7DD3FC',
      glassBg: '#E0F2FE',
      glassBorder: '#BAE6FD',
      progressFill: '#0284C7',
      progressDot: '#0EA5E9',
      pillBg: '#E0F2FE',
      pillBorder: '#7DD3FC',
      pillText: '#0369A1',
    };
  }
  if (locked && unit?.requiresSubscription) {
    return {
      ...base,
      from: '#FFFDF7',
      mid: '#FFFDF7',
      to: '#FEF9EC',
      borderColor: '#FDE68A',
      glassBg: '#FEF3C7',
      glassBorder: '#FDE68A',
      progressFill: '#94A3B8',
      progressDot: '#CBD5E1',
      pillBg: '#FEF3C7',
      pillBorder: '#FDE68A',
      pillText: '#B45309',
    };
  }
  if (locked) {
    return {
      ...base,
      from: '#FFFFFF',
      mid: '#FFFFFF',
      to: '#F8FAFC',
      borderColor: '#CBD5E1',
      glassBg: '#F1F5F9',
      glassBorder: '#E2E8F0',
      progressFill: '#94A3B8',
      progressDot: '#CBD5E1',
      pillBg: '#F1F5F9',
      pillBorder: '#CBD5E1',
      pillText: '#475569',
    };
  }
  return {
    ...base,
    from: '#FFFFFF',
    mid: '#FFFFFF',
    to: '#F8FAFC',
    borderColor: '#E2E8F0',
    glassBg: '#F1F5F9',
    glassBorder: '#E2E8F0',
    progressFill: '#0284C7',
    progressDot: '#38BDF8',
    pillBg: '#F1F5F9',
    pillBorder: '#E2E8F0',
    pillText: '#475569',
  };
}

/**
 * 8 bảng màu riêng biệt (Hero Banner màu đậm + khung nền pastel dịu cùng tông)
 * giúp phân biệt rõ từng Chủ đề khi mở rộng nhiều chủ đề liền kề.
 */
export const TOPIC_GROUP_THEMES = Object.freeze([
  {
    key: 'ocean',
    from: '#12467B',
    mid: '#0C2F57',
    to: '#071D38',
    accent: '#38BDF8',
    waveBg: 'rgba(56, 189, 248, 0.14)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#EFF6FF',
    shellBgEnd: '#F8FBFF',
    shellBorder: '#BFDBFE',
    accentStripe: '#2563EB',
    badgeBg: '#DBEAFE',
    badgeText: '#1D4ED8',
  },
  {
    key: 'teal',
    from: '#0F6B62',
    mid: '#0B4D47',
    to: '#06302D',
    accent: '#2DD4BF',
    waveBg: 'rgba(45, 212, 191, 0.14)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#ECFEFB',
    shellBgEnd: '#F6FFFD',
    shellBorder: '#99F6E4',
    accentStripe: '#0D9488',
    badgeBg: '#CCFBF1',
    badgeText: '#0F766E',
  },
  {
    key: 'indigo',
    from: '#4338CA',
    mid: '#312E81',
    to: '#1E1B4B',
    accent: '#A5B4FC',
    waveBg: 'rgba(165, 180, 252, 0.15)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#EEF2FF',
    shellBgEnd: '#F8F9FF',
    shellBorder: '#C7D2FE',
    accentStripe: '#4F46E5',
    badgeBg: '#E0E7FF',
    badgeText: '#4338CA',
  },
  {
    key: 'crimson',
    from: '#B42343',
    mid: '#881337',
    to: '#4C0D21',
    accent: '#FDE047',
    waveBg: 'rgba(253, 164, 175, 0.15)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#FFF1F2',
    shellBgEnd: '#FFF9FA',
    shellBorder: '#FECDD3',
    accentStripe: '#E11D48',
    badgeBg: '#FFE4E6',
    badgeText: '#BE123C',
  },
  {
    key: 'amber',
    from: '#B45309',
    mid: '#85380B',
    to: '#4D1F06',
    accent: '#FDE047',
    waveBg: 'rgba(253, 224, 71, 0.14)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#FFFBEB',
    shellBgEnd: '#FFFDF5',
    shellBorder: '#FDE68A',
    accentStripe: '#D97706',
    badgeBg: '#FEF3C7',
    badgeText: '#B45309',
  },
  {
    key: 'emerald',
    from: '#15803D',
    mid: '#14532D',
    to: '#0A311B',
    accent: '#4ADE80',
    waveBg: 'rgba(74, 222, 128, 0.14)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#F0FDF4',
    shellBgEnd: '#F8FEF9',
    shellBorder: '#BBF7D0',
    accentStripe: '#16A34A',
    badgeBg: '#DCFCE7',
    badgeText: '#15803D',
  },
  {
    key: 'plum',
    from: '#7E22CE',
    mid: '#581C87',
    to: '#360F57',
    accent: '#F0ABFC',
    waveBg: 'rgba(240, 171, 252, 0.14)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#FAF5FF',
    shellBgEnd: '#FDFBFF',
    shellBorder: '#E9D5FF',
    accentStripe: '#9333EA',
    badgeBg: '#F3E8FF',
    badgeText: '#7E22CE',
  },
  {
    key: 'cyan',
    from: '#0E7490',
    mid: '#155E75',
    to: '#0B3A4A',
    accent: '#67E8F9',
    waveBg: 'rgba(103, 232, 249, 0.14)',
    waveSecondaryBg: 'rgba(255, 255, 255, 0.06)',
    shellBg: '#ECFEFF',
    shellBgEnd: '#F7FEFF',
    shellBorder: '#A5F3FC',
    accentStripe: '#0891B2',
    badgeBg: '#CFFAFE',
    badgeText: '#0E7490',
  },
]);

const TOPIC_THEME_BY_KEY = new Map(TOPIC_GROUP_THEMES.map((t) => [t.key, t]));

const TOPIC_COLOR_ALIAS = {
  blue: 'ocean',
  navy: 'ocean',
  slate: 'ocean',
  teal: 'teal',
  mint: 'teal',
  purple: 'indigo',
  indigo: 'indigo',
  red: 'crimson',
  rose: 'crimson',
  coral: 'crimson',
  amber: 'amber',
  orange: 'amber',
  yellow: 'amber',
  gold: 'amber',
  green: 'emerald',
  emerald: 'emerald',
  lime: 'emerald',
  plum: 'plum',
  violet: 'plum',
  pink: 'plum',
  cyan: 'cyan',
  sky: 'cyan',
};

/**
 * @param {string} [rawColor]
 * @returns {string}
 */
function mapColorTokenToTopicThemeKey(rawColor = '') {
  const clean = String(rawColor || '').trim().toLowerCase();
  if (!clean) return '';
  if (TOPIC_COLOR_ALIAS[clean]) return TOPIC_COLOR_ALIAS[clean];
  if (clean.startsWith('#') && clean.length >= 4) {
    const full = clean.length === 4
      ? `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`
      : clean.slice(0, 7);
    const r = parseInt(full.slice(1, 3), 16) || 0;
    const g = parseInt(full.slice(3, 5), 16) || 0;
    const b = parseInt(full.slice(5, 7), 16) || 0;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (d < 18) return 'ocean';
    let hue = 0;
    if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) hue = ((b - r) / d + 2) * 60;
    else hue = ((r - g) / d + 4) * 60;
    if (hue < 25 || hue >= 335) return 'crimson';
    if (hue < 65) return 'amber';
    if (hue < 155) return 'emerald';
    if (hue < 185) return 'teal';
    if (hue < 205) return 'cyan';
    if (hue < 238) return 'ocean';
    if (hue < 275) return 'indigo';
    return 'plum';
  }
  return '';
}

/**
 * @param {any} topicItem
 * @param {number} [topicIndex]
 * @param {{ locked?: boolean; done?: boolean; prevThemeKey?: string }} [opts]
 */
export function resolveTopicGroupTheme(topicItem, topicIndex = 0, { locked = false, done = false, prevThemeKey = '' } = {}) {
  const mappedKey = mapColorTokenToTopicThemeKey(topicItem?.topic?.color);
  let theme = mappedKey ? TOPIC_THEME_BY_KEY.get(mappedKey) : null;
  if (!theme || theme.key === prevThemeKey) {
    let idx = Math.abs(Number(topicIndex) || 0) % TOPIC_GROUP_THEMES.length;
    if (TOPIC_GROUP_THEMES[idx].key === prevThemeKey) {
      idx = (idx + 1) % TOPIC_GROUP_THEMES.length;
    }
    theme = TOPIC_GROUP_THEMES[idx];
  }

  const shell = {
    bg: theme.shellBg,
    bgEnd: theme.shellBgEnd,
    borderColor: theme.shellBorder,
    dashed: Boolean(locked),
    accentStripe: theme.accentStripe,
    badgeBg: theme.badgeBg,
    badgeText: theme.badgeText,
  };

  if (locked) {
    return {
      key: theme.key,
      shell,
      hero: {
        baseHex: '#475569',
        from: '#475569',
        mid: '#334155',
        to: '#1E293B',
        isLightBg: false,
        textColor: '#FFFFFF',
        subTextColor: 'rgba(226, 232, 240, 0.88)',
        dividerColor: 'rgba(255, 255, 255, 0.18)',
        borderColor: theme.shellBorder,
        glassBg: 'rgba(255, 255, 255, 0.10)',
        glassBorder: theme.shellBorder,
        waveBg: theme.waveBg,
        waveSecondaryBg: 'rgba(255, 255, 255, 0.04)',
        pillBg: 'rgba(255, 255, 255, 0.12)',
        pillBorder: 'rgba(255, 255, 255, 0.24)',
        pillText: '#E2E8F0',
        trackBg: 'rgba(255, 255, 255, 0.16)',
        progressFill: '#94A3B8',
        progressDot: '#CBD5E1',
        countTextColor: '#E2E8F0',
        guideBtnBg: 'rgba(255, 255, 255, 0.10)',
        guideBtnBorder: 'rgba(255, 255, 255, 0.22)',
        guideIconColor: '#FFFFFF',
      },
    };
  }

  return {
    key: theme.key,
    shell,
    hero: {
      baseHex: theme.mid,
      from: theme.from,
      mid: theme.mid,
      to: theme.to,
      isLightBg: false,
      textColor: '#FFFFFF',
      subTextColor: 'rgba(241, 245, 249, 0.88)',
      dividerColor: 'rgba(255, 255, 255, 0.24)',
      borderColor: 'rgba(255, 255, 255, 0.22)',
      glassBg: 'rgba(255, 255, 255, 0.12)',
      glassBorder: 'rgba(255, 255, 255, 0.30)',
      waveBg: theme.waveBg,
      waveSecondaryBg: theme.waveSecondaryBg,
      pillBg: 'rgba(255, 255, 255, 0.12)',
      pillBorder: 'rgba(255, 255, 255, 0.26)',
      pillText: '#F8FAFC',
      trackBg: 'rgba(255, 255, 255, 0.18)',
      progressFill: done ? '#22C55E' : theme.accent,
      progressDot: done ? '#4ADE80' : theme.accent,
      countTextColor: '#F8FAFC',
      guideBtnBg: 'rgba(255, 255, 255, 0.14)',
      guideBtnBorder: 'rgba(255, 255, 255, 0.28)',
      guideIconColor: '#FFFFFF',
    },
  };
}

/**
 * Gán bảng màu cho danh sách chủ đề, đảm bảo 2 chủ đề liền kề không bao giờ trùng màu.
 * @param {any[]} [topics]
 * @param {Set<string> | null | undefined} [lockedTopicIds]
 */
export function resolveTopicThemesForList(topics = [], lockedTopicIds = undefined) {
  if (!Array.isArray(topics)) return [];
  let prevThemeKey = '';
  return topics.map((topicItem, idx) => {
    const locked = isTopicLockedItem(topicItem, lockedTopicIds);
    const done = isTopicCompletedItem(topicItem, locked);
    const theme = resolveTopicGroupTheme(topicItem, idx, { locked, done, prevThemeKey });
    prevThemeKey = theme.key;
    return theme;
  });
}

/**
 * Chọn khóa học cần mở thanh toán/kích hoạt trên Web:
 * 1. Nếu khóa học đang mở (`activeCourse`) chưa sở hữu (ví dụ đang Học thử) -> ưu tiên mở thanh toán chính khóa đó.
 * 2. Ngược lại, nếu chủ đề vừa bấm thuộc một khóa học chưa sở hữu -> mở khóa học đó.
 * 3. Cuối cùng, lấy khóa học chưa sở hữu đầu tiên nếu còn; không bao giờ trả về khóa đã sở hữu (`accessLevel === 'full'`).
 * @param {any[]} [allVisibleClasses]
 * @param {any} [activeCourse]
 * @param {string} [currentTopicId]
 * @returns {any | null}
 */
export function resolveUpgradeCourse(allVisibleClasses = [], activeCourse = null, currentTopicId = '') {
  const classes = Array.isArray(allVisibleClasses) ? allVisibleClasses : [];
  const classTopicIds = (cls) => (Array.isArray(cls?.dailyPracticeTopicIds) ? cls.dailyPracticeTopicIds : [])
    .map((item) => String(item?._id || item?.id || item || '').trim())
    .filter(Boolean);

  const activeId = String(activeCourse?.id || activeCourse?._id || '').trim();
  const activeFromList = activeId
    ? classes.find((cls) => String(cls?._id || cls?.id || '').trim() === activeId)
    : null;
  const activeRaw = activeFromList
    || activeCourse?.rawClass
    || (activeCourse?._id ? activeCourse : null);
  const activeIsUnowned = Boolean(activeRaw && activeRaw.accessLevel !== 'full');
  if (activeIsUnowned) return activeRaw;

  const tid = String(currentTopicId || '').trim();
  if (tid) {
    const unownedMatching = classes.find(
      (cls) => cls?.accessLevel !== 'full' && classTopicIds(cls).includes(tid),
    );
    if (unownedMatching) return unownedMatching;
  }

  return classes.find((cls) => cls?.accessLevel !== 'full') || null;
}
