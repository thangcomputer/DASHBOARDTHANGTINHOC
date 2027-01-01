import { brandScale } from '../theme/tokens';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fixedColor } from '../theme/darkAdapt';
import {
  ActivityIndicator,
  Alert,
  AppState,
  DeviceEventEmitter,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gamepad2,
  Gift,
  Lock,
  Play,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react-native';
import Svg, { Circle, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { AppScreen, ChromeScrollView } from '../components/ui';
import { useAuth } from '../app/AuthContext';
import { useSafeIsFocused } from '../hooks/useSafeIsFocused';
import { DewButton } from '../components/giasutinhoc24h/DewButton';
import { DewCard } from '../components/giasutinhoc24h/DewCard';
import { DewCourseEnrollmentModal } from '../components/giasutinhoc24h/DewCourseEnrollmentModal';
import { DewGradientFill } from '../components/giasutinhoc24h/DewGradientFill';
import { DewScreenBackdrop } from '../components/giasutinhoc24h/DewScreenBackdrop';
import { DewWaterOrb } from '../components/giasutinhoc24h/DewWaterOrb';
import type { AppStackParamList } from '../navigation/types';
import { getMobileImageSource } from '../services/apiClient';
import { isNativeCompanionMode } from '../services/nativeIapService';
import { addTrialCourseId, writeActiveCourseId } from '../utils/trialCoursesStorage';
import {
  CATALOG_CATEGORY_FILTERS,
  CATALOG_LEVEL_FILTERS,
  cleanCourseShortTitle,
  giaSuTinHoc24hClassApi,
  FEATURED_BANNER_FALLBACK,
  filterCatalogCourses,
  formatPriceVnd,
  getCourseTimeRemaining,
  HERO_MINI_BANNERS_FALLBACK,
  HERO_SLIDES_FALLBACK,
  TIER_STYLES_MOBILE,
  type GiaSuTinHoc24hCatalogUi,
  type GiaSuTinHoc24hClassItem,
  type GiaSuTinHoc24hReferralDiscount,
} from '../services/giaSuTinHoc24hClassApi';
import { SOCKET_EVENTS } from '../services/socketService';
import { dewColors, dewGradients, dewShadows } from '../theme/giaSuTinHoc24hTokens';

type Navigation = NativeStackNavigationProp<AppStackParamList>;

const LOCAL_MASCOT_MAP: Record<string, ReturnType<typeof require>> = {
  '/mascot/wor-excel-powerpoint-mascot.gif': require('../../assets/mascot/wor-excel-powerpoint-mascot.gif'),
  '/mascot/tot-nghiep-vui-ve.gif': require('../../assets/mascot/tot-nghiep-vui-ve.gif'),
  '/mascot/nang-dong.gif': require('../../assets/mascot/nang-dong.gif'),
  '/mascot/cam-xuc-vui.gif': require('../../assets/mascot/cam-xuc-vui.gif'),
  '/mascot/doc-sach.gif': require('../../assets/mascot/doc-sach.gif'),
};

function resolveMascotSource(url?: string, fallbackKey = '/mascot/wor-excel-powerpoint-mascot.gif') {
  const clean = String(url || '').trim();
  if (clean && LOCAL_MASCOT_MAP[clean]) return LOCAL_MASCOT_MAP[clean];
  if (clean && !clean.startsWith('/mascot/')) {
    return getMobileImageSource(clean);
  }
  return LOCAL_MASCOT_MAP[fallbackKey] || LOCAL_MASCOT_MAP['/mascot/nang-dong.gif'];
}

const LEGACY_GREEN_RE = /(#16C172|#0EA885|#08949E|#10B981|#059669|#22C55E|#16A34A|#15803D|#047857|#0D9488|#14B8A6|#34D399|#4ADE80)/i;
const BRAND_RED_GRADIENT = [brandScale[600], brandScale[700]] as const;

function parseCssGradientColors(rawGradient: string | undefined, fallback: readonly string[]): readonly string[] {
  if (!rawGradient) return fallback;
  if (LEGACY_GREEN_RE.test(rawGradient)) return BRAND_RED_GRADIENT;
  const matches = rawGradient.match(/#[0-9A-Fa-f]{6}/g);
  if (matches && matches.length >= 2) return matches.slice(0, 3);
  return fallback;
}

function CourseThumbnailGraphic({ cls }: { cls: GiaSuTinHoc24hClassItem }) {
  const tierInfo = TIER_STYLES_MOBILE[cls.tier] || TIER_STYLES_MOBILE['cap-2'];
  const rawThumb = String(cls.thumbnail || '').trim();
  const [failedThumb, setFailedThumb] = useState('');
  const showImage = Boolean(rawThumb && rawThumb !== failedThumb);
  const track = String(cls.track || '').toLowerCase();
  const nameLower = String(cls.name || '').toLowerCase();
  const isExcel = track === 'excel' || nameLower.includes('excel') || cls.tier === 'nguoi-di-lam';
  const isWordPpt = track === 'word' || track === 'powerpoint' || nameLower.includes('word') || nameLower.includes('powerpoint');
  const isGrade3 = /lớp\s*3|lop\s*3/i.test(nameLower);
  const isGrade4 = /lớp\s*4|lop\s*4/i.test(nameLower);
  const isGrade5 = /lớp\s*5|lop\s*5/i.test(nameLower);
  const isStudent = cls.tier === 'hs-sv';

  return (
    <View style={styles.thumbBox}>
      <DewGradientFill colors={tierInfo.thumbBg} direction="diagonal" borderRadius={16} />
      {showImage ? (
        <Image
          source={getMobileImageSource(rawThumb)}
          style={styles.thumbImg}
          resizeMode="cover"
          onError={() => setFailedThumb(rawThumb)}
        />
      ) : (
        <View style={styles.thumbFg} pointerEvents="none">
        {isExcel && !isWordPpt ? (
          <Svg width={86} height={54} viewBox="0 0 110 70">
            <Rect x="8" y="10" width="94" height="50" rx="8" fill="#FFFFFF" fillOpacity={0.95} />
            <Rect x="14" y="16" width="38" height="38" rx="4" fill="#DCFCE7" />
            <Rect x="18" y="21" width="12" height="5" rx="1.5" fill="#16A34A" />
            <Rect x="33" y="21" width="14" height="5" rx="1.5" fill="#4ADE80" />
            <Rect x="18" y="30" width="29" height="4" rx="1.5" fill="#86EFAC" />
            <Rect x="18" y="38" width="29" height="4" rx="1.5" fill="#BBF7D0" />
            <Rect x="58" y="32" width="8" height="20" rx="2" fill="#22C55E" />
            <Rect x="70" y="24" width="8" height="28" rx="2" fill="#16A34A" />
            <Rect x="82" y="18" width="8" height="34" rx="2" fill="#F59E0B" />
          </Svg>
        ) : isWordPpt ? (
          <Svg width={86} height={54} viewBox="0 0 110 70">
            <Rect x="12" y="12" width="42" height="46" rx="6" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2" />
            <Rect x="18" y="18" width="18" height="10" rx="2" fill="#2563EB" />
            <SvgText x="23" y="26" fill="#FFFFFF" fontSize="8" fontWeight="900">W</SvgText>
            <Rect x="18" y="32" width="30" height="4" rx="2" fill="#CBD5E1" />
            <Rect x="18" y="40" width="24" height="4" rx="2" fill="#CBD5E1" />
            <Rect x="50" y="16" width="48" height="40" rx="7" fill="#FFF7ED" stroke="#FDBA74" strokeWidth="2" />
            <Rect x="56" y="22" width="16" height="10" rx="2" fill="#EA580C" />
            <SvgText x="61" y="30" fill="#FFFFFF" fontSize="8" fontWeight="900">P</SvgText>
            <Rect x="56" y="37" width="34" height="12" rx="3" fill="#FED7AA" />
          </Svg>
        ) : isGrade3 ? (
          <Svg width={86} height={54} viewBox="0 0 110 70">
            <Rect x="20" y="12" width="70" height="38" rx="7" fill="#EEF2FF" stroke="#FFFFFF" strokeWidth="2.5" />
            <Rect x="26" y="18" width="58" height="26" rx="4" fill="#6366F1" />
            <Rect x="32" y="24" width="26" height="5" rx="2.5" fill="#FFFFFF" />
            <Rect x="32" y="33" width="42" height="4" rx="2" fill="#C7D2FE" />
            <Rect x="12" y="51" width="86" height="8" rx="4" fill="#E0E7FF" stroke="#FFFFFF" strokeWidth="1.5" />
          </Svg>
        ) : isGrade4 ? (
          <Svg width={86} height={54} viewBox="0 0 110 70">
            <Rect x="18" y="14" width="46" height="44" rx="8" fill="#F0FDF4" stroke="#FFFFFF" strokeWidth="2.5" />
            <Rect x="24" y="21" width="34" height="6" rx="2.5" fill="#22C55E" />
            <Rect x="24" y="31" width="28" height="4" rx="2" fill="#86EFAC" />
            <Rect x="24" y="39" width="22" height="4" rx="2" fill="#BBF7D0" />
            <Rect x="60" y="18" width="32" height="38" rx="7" fill="#FEF3C7" stroke="#FFFFFF" strokeWidth="2" />
            <Circle cx="76" cy="34" r="7" fill="#F59E0B" />
          </Svg>
        ) : isGrade5 ? (
          <Svg width={86} height={54} viewBox="0 0 110 70">
            <Rect x="16" y="14" width="78" height="42" rx="9" fill="#FFF1F2" stroke="#FFFFFF" strokeWidth="2.5" />
            <Rect x="24" y="22" width="28" height="10" rx="5" fill="#EC4899" />
            <Rect x="24" y="36" width="42" height="10" rx="5" fill="#8B5CF6" />
            <Circle cx="78" cy="32" r="9" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="2" />
          </Svg>
        ) : isStudent ? (
          <Svg width={86} height={54} viewBox="0 0 110 70">
            <Rect x="16" y="12" width="78" height="46" rx="8" fill="#EEF2FF" stroke="#FFFFFF" strokeWidth="2" />
            <Rect x="22" y="18" width="40" height="28" rx="4" fill="#FFFFFF" />
            <Rect x="27" y="23" width="14" height="14" rx="3" fill="#6366F1" />
            <Rect x="45" y="24" width="13" height="4" rx="2" fill="#C7D2FE" />
            <Rect x="45" y="31" width="10" height="4" rx="2" fill="#E0E7FF" />
            <Rect x="66" y="18" width="22" height="16" rx="4" fill="#C4B5FD" />
            <Rect x="66" y="38" width="22" height="8" rx="3" fill="#4ADE80" />
          </Svg>
        ) : (
          <Svg width={86} height={54} viewBox="0 0 110 70">
            <Rect x="16" y="12" width="54" height="36" rx="6" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2.5" />
            <Rect x="21" y="17" width="44" height="26" rx="3" fill="#BAE6FD" />
            <Rect x="37" y="48" width="12" height="6" rx="1" fill="#94A3B8" />
            <Rect x="29" y="54" width="28" height="4" rx="2" fill="#64748B" />
            <Rect x="75" y="20" width="20" height="36" rx="4" fill="#FDBA74" stroke="#FFFFFF" strokeWidth="2" />
            <Circle cx="85" cy="48" r="2.5" fill="#FFFFFF" />
          </Svg>
        )}
      </View>
      )}
    </View>
  );
}

function MiniBannerIcon({ visual, customImageUrl }: { visual?: string; customImageUrl?: string }) {
  if (customImageUrl && !customImageUrl.startsWith('/mascot/')) {
    return (
      <View style={styles.miniGraphicBox}>
        <Image source={getMobileImageSource(customImageUrl)} style={styles.miniCustomImg} resizeMode="cover" />
      </View>
    );
  }
  if (visual === 'trophy') {
    return (
      <View style={styles.miniGraphicBox}>
        <Svg width={44} height={44} viewBox="0 0 64 64">
          <Polygon points="32,12 37,24 50,26 40,35 43,48 32,42 21,48 24,35 14,26 27,24" fill="#FDE047" stroke="#FFFFFF" strokeWidth="2" />
        </Svg>
      </View>
    );
  }
  return (
    <View style={styles.miniGraphicBox}>
      <Svg width={44} height={44} viewBox="0 0 64 64">
        <Rect x="10" y="10" width="44" height="44" rx="11" fill="#22C55E" stroke="#FFFFFF" strokeWidth="2.5" />
        <SvgText x="17" y="27" fill="#FFFFFF" fontSize="13" fontWeight="900">Ex=</SvgText>
        <Rect x="17" y="38" width="6" height="10" rx="2" fill="#FEF08A" />
        <Rect x="27" y="32" width="6" height="16" rx="2" fill="#FFFFFF" />
        <Rect x="37" y="26" width="6" height="22" rx="2" fill="#BBF7D0" />
      </Svg>
    </View>
  );
}

/**
 * Danh mục khóa học GiaSuTinHoc24h trên Mobile - đồng bộ 100% Web StudentCoursesCatalogPage.jsx
 * về phong cách Giọt Nước 3D, lọc Danh mục/Trình độ, Banner từ server, ưu đãi giới thiệu & Checkout QR/Mã.
 */
export function StudentCoursesScreen() {
  const { user } = useAuth();
  const studentId = String(user?.id || (user as { _id?: string } | null)?._id || '').trim();
  const navigation = useNavigation<Navigation>();
  const { width: windowWidth } = useWindowDimensions();
  const isWide = windowWidth >= 820;
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState<GiaSuTinHoc24hClassItem[]>([]);
  const [catalogUi, setCatalogUi] = useState<GiaSuTinHoc24hCatalogUi | null>(null);
  const [referralDiscount, setReferralDiscount] = useState<GiaSuTinHoc24hReferralDiscount | null>(null);
  const [previewAsAdmin, setPreviewAsAdmin] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedLevel, setSelectedLevel] = useState('all');
  const [filterPicker, setFilterPicker] = useState<'category' | 'level' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<GiaSuTinHoc24hClassItem | null>(null);
  const [enrollingClass, setEnrollingClass] = useState<GiaSuTinHoc24hClassItem | null>(null);
  const [showAllCourses, setShowAllCourses] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  const loadCatalog = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await giaSuTinHoc24hClassApi.myVisible();
      setItems(Array.isArray(res.data) ? res.data : []);
      setPreviewAsAdmin(Boolean(res.meta?.previewAsAdmin));
      if (res.meta?.catalogUi) setCatalogUi(res.meta.catalogUi);
      setReferralDiscount(res.meta?.referralDiscount || null);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Không tải được danh mục khóa học.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  useEffect(() => {
    const subs = [
      DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CATALOG_UI_UPDATED, (nextUi: GiaSuTinHoc24hCatalogUi) => {
        if (nextUi && typeof nextUi === 'object') setCatalogUi(nextUi);
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_PAID, () => {
        void loadCatalog(true);
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_EXPIRED, () => {
        void loadCatalog(true);
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [loadCatalog]);

  const heroSlides = useMemo(() => {
    const raw = Array.isArray(catalogUi?.heroSlides) ? catalogUi.heroSlides : HERO_SLIDES_FALLBACK;
    const active = raw.filter((s) => s && s.isActive !== false);
    return active.length > 0 ? active : HERO_SLIDES_FALLBACK;
  }, [catalogUi]);

  const miniBanners = useMemo(() => {
    if (!catalogUi || !Array.isArray(catalogUi.miniBanners)) return HERO_MINI_BANNERS_FALLBACK;
    return catalogUi.miniBanners.filter((m) => m && m.isActive !== false).slice(0, 2);
  }, [catalogUi]);

  const featuredBanner = useMemo(() => ({
    ...FEATURED_BANNER_FALLBACK,
    ...(catalogUi?.featuredBanner || {}),
  }), [catalogUi]);

  const showHeroSection = catalogUi?.showHeroSection !== false;
  const showFilterBar = catalogUi?.showFilterBar !== false;
  const showFeaturedBanner = catalogUi?.showFeaturedBanner !== false;
  const autoPlayMs = Math.min(20000, Math.max(2500, (Number(catalogUi?.autoPlaySeconds) || 5.5) * 1000));

  useEffect(() => {
    setSlideIndex((prev) => (prev >= heroSlides.length ? 0 : prev));
  }, [heroSlides.length]);

  const isCatalogFocused = useSafeIsFocused();

  useEffect(() => {
    if (!isCatalogFocused || !showHeroSection || heroSlides.length <= 1) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      setSlideIndex((prev) => (prev + 1) % heroSlides.length);
    }, autoPlayMs);
    return () => clearInterval(timer);
  }, [isCatalogFocused, showHeroSection, heroSlides.length, autoPlayMs]);

  const myCourseIds = useMemo(() => {
    const ids = new Set<string>();
    items.forEach((cls) => {
      if (cls.accessLevel === 'full' && cls._id) ids.add(String(cls._id));
    });
    return ids;
  }, [items]);

  const filteredItems = useMemo(
    () =>
      filterCatalogCourses(items, {
        selectedCategory,
        selectedLevel,
        searchQuery,
        myCourseIds,
      }),
    [items, selectedCategory, selectedLevel, searchQuery, myCourseIds],
  );

  const hasActiveFilter = selectedCategory !== 'all' || selectedLevel !== 'all' || Boolean(searchQuery.trim());
  const isDefaultAllView = !hasActiveFilter;
  const visibleLimit = isDefaultAllView && !showAllCourses ? 4 : filteredItems.length;
  const displayedItems = filteredItems.slice(0, visibleLimit);
  const remainingCount = Math.max(0, filteredItems.length - displayedItems.length);

  const activeSlide = heroSlides[slideIndex] || heroSlides[0];
  const slideGradient = parseCssGradientColors(activeSlide?.gradient, BRAND_RED_GRADIENT);
  const isCoverSlide = activeSlide?.imageMode === 'cover' && Boolean(String(activeSlide?.mascotUrl || '').trim());

  const scrollToCourses = () => {
    scrollRef.current?.scrollTo({ y: showHeroSection ? 260 : 0, animated: true });
  };

  const resetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedLevel('all');
    setSearchQuery('');
    setShowAllCourses(true);
  };

  const handleOpenCourseModal = (cls: GiaSuTinHoc24hClassItem) => {
    setSelectedClass(null);
    setEnrollingClass(cls);
  };

  const handleStartTrial = (cls: GiaSuTinHoc24hClassItem) => {
    const cid = String(cls?._id || cls?.id || '').trim();
    if (cid && cls.accessLevel !== 'full') {
      void addTrialCourseId(studentId, cid);
    }
    setSelectedClass(cls);
  };

  const handleEnterCourse = (cls: GiaSuTinHoc24hClassItem) => {
    setSelectedClass(null);
    const cid = String(cls?._id || cls?.id || '').trim();
    if (cid) {
      if (cls.accessLevel === 'full') void writeActiveCourseId(studentId, cid);
      else void addTrialCourseId(studentId, cid);
    }
    const firstTopic = cls?.dailyPracticeTopicIds?.[0] || cls?.topicIds?.[0];
    const topicId = String(firstTopic?._id || '').trim();
    navigation.navigate('MainTabs', {
      screen: 'DailyPractice',
      params: topicId || cid
        ? {
          ...(topicId ? { topicId } : {}),
          ...(cid ? { courseId: cid } : {}),
        }
        : undefined,
    });
  };

  return (
    <AppScreen scroll={false} contentStyle={styles.screenRoot}>
      <DewScreenBackdrop />

      <ChromeScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {previewAsAdmin ? (
          <View style={styles.adminPreviewBanner}>
            <Text style={styles.adminPreviewText}>
              Bạn đang xem trước với tài khoản Quản trị (hiển thị toàn bộ lớp đang hoạt động).
            </Text>
          </View>
        ) : null}

        {/* TẦNG 1 - BANNER QUẢNG CÁO GIỌT NƯỚC 3D */}
        {showHeroSection && activeSlide ? (
          <View style={isWide ? styles.heroRowWide : styles.heroColStack}>
            <View style={[styles.heroBanner, isWide && styles.heroBannerWide, dewShadows.card]}>
              <DewGradientFill colors={slideGradient} direction="diagonal" borderRadius={28} />
              {isCoverSlide ? (
                <>
                  <Image
                    source={resolveMascotSource(activeSlide.mascotUrl)}
                    style={styles.heroCoverImg}
                    resizeMode="cover"
                  />
                  <View pointerEvents="none" style={styles.heroCoverScrim} />
                </>
              ) : null}
              <DewWaterOrb size={40} opacity={0.4} style={{ position: 'absolute', top: 14, right: 20 }} />
              <DewWaterOrb size={24} opacity={0.35} style={{ position: 'absolute', bottom: 20, left: 20 }} />

              {heroSlides.length > 1 ? (
                <>
                  <Pressable
                    onPress={() => setSlideIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                    style={[styles.slideArrow, { left: 10 }]}
                    accessibilityLabel="Slide trước"
                  >
                    <ChevronLeft size={18} color="#FFFFFF" />
                  </Pressable>
                  <Pressable
                    onPress={() => setSlideIndex((prev) => (prev + 1) % heroSlides.length)}
                    style={[styles.slideArrow, { right: 10 }]}
                    accessibilityLabel="Slide tiếp theo"
                  >
                    <ChevronRight size={18} color="#FFFFFF" />
                  </Pressable>
                </>
              ) : null}

              <View style={styles.heroInner}>
                {!isCoverSlide ? (
                  <Image
                    source={resolveMascotSource(activeSlide.mascotUrl)}
                    style={styles.heroMascot}
                    resizeMode="contain"
                  />
                ) : null}
                <View style={styles.heroCopy}>
                  <Text style={styles.heroTitle} numberOfLines={2}>{activeSlide.title}</Text>
                  <Text style={styles.heroDesc} numberOfLines={2}>{activeSlide.description}</Text>
                  <View style={styles.heroCtaWrap}>
                    <DewButton
                      variant="onColor"
                      size="sm"
                      label={activeSlide.ctaLabel || 'Khám phá ngay'}
                      rightIcon={<ArrowRight size={14} color={fixedColor('#0F172A')} />}
                      onPress={() => {
                        if (activeSlide.action?.type === 'tier' && activeSlide.action.tier) {
                          setSelectedCategory(activeSlide.action.tier);
                        }
                        scrollToCourses();
                      }}
                    />
                  </View>
                </View>
              </View>

              {heroSlides.length > 1 ? (
                <View style={styles.dotsRow}>
                  {heroSlides.map((s, idx) => (
                    <Pressable
                      key={s.id || String(idx)}
                      onPress={() => setSlideIndex(idx)}
                      style={[styles.dot, idx === slideIndex ? styles.dotActive : styles.dotIdle]}
                    />
                  ))}
                </View>
              ) : null}
            </View>

            {miniBanners.length > 0 ? (
              <View style={[styles.miniColumn, isWide && styles.miniColumnWide]}>
                {miniBanners.map((mini, idx) => {
                  const miniGrad = parseCssGradientColors(
                    mini.gradient,
                    idx === 0 ? ['#3B82F6', '#2563EB', '#60A5FA'] : ['#F59E0B', '#EA580C', '#FBBF24'],
                  );
                  return (
                    <Pressable
                      key={mini.id}
                      onPress={() => {
                        setSelectedCategory(mini.targetTier || 'all');
                        scrollToCourses();
                      }}
                      style={[styles.miniBanner, dewShadows.card]}
                    >
                      <DewGradientFill colors={miniGrad} direction="diagonal" borderRadius={22} />
                      <View style={styles.miniCopy}>
                        <Text style={styles.miniTitle} numberOfLines={2}>{mini.title}</Text>
                        <Text style={styles.miniSub} numberOfLines={2}>{mini.subtitle}</Text>
                      </View>
                      <MiniBannerIcon visual={mini.visual} customImageUrl={mini.customImageUrl} />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* TẦNG 2 - BỘ LỌC TÌM KIẾM, ĐỐI TƯỢNG & TRÌNH ĐỘ GỌN ĐẸP */}
        {showFilterBar ? (() => {
          const activeCategoryLabel = CATALOG_CATEGORY_FILTERS.find((c) => c.id === selectedCategory)?.label || 'Tất cả';
          const activeLevelLabel = CATALOG_LEVEL_FILTERS.find((l) => l.id === selectedLevel)?.label || 'Mọi trình độ';
          const isCatFiltered = selectedCategory !== 'all';
          const isLvlFiltered = selectedLevel !== 'all';
          return (
            <DewCard contentStyle={styles.filterCardInner}>
              <View style={styles.searchWrap}>
                <Search size={16} color="#64748B" />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Tìm khóa học (Word, Excel, MOS...)"
                  placeholderTextColor="#94A3B8"
                  style={styles.searchInput}
                  returnKeyType="search"
                />
                {searchQuery ? (
                  <Pressable onPress={() => setSearchQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Xóa từ khóa">
                    <X size={16} color="#64748B" />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.filterSelectRow}>
                <View style={styles.filterSelectCol}>
                  <Text style={styles.filterFieldLabel}>ĐỐI TƯỢNG</Text>
                  <Pressable
                    onPress={() => setFilterPicker('category')}
                    style={[styles.filterSelectBtn, isCatFiltered && styles.filterSelectBtnActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`Chọn đối tượng học: ${activeCategoryLabel}`}
                  >
                    <Text
                      numberOfLines={1}
                      style={[styles.filterSelectValue, isCatFiltered && styles.filterSelectValueActive]}
                    >
                      {activeCategoryLabel}
                    </Text>
                    <ChevronDown size={16} color={isCatFiltered ? '#C62828' : '#64748B'} strokeWidth={2} />
                  </Pressable>
                </View>

                <View style={styles.filterSelectCol}>
                  <Text style={styles.filterFieldLabel}>TRÌNH ĐỘ</Text>
                  <Pressable
                    onPress={() => setFilterPicker('level')}
                    style={[styles.filterSelectBtn, isLvlFiltered && styles.filterSelectBtnActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`Chọn trình độ: ${activeLevelLabel}`}
                  >
                    <Text
                      numberOfLines={1}
                      style={[styles.filterSelectValue, isLvlFiltered && styles.filterSelectValueActive]}
                    >
                      {activeLevelLabel}
                    </Text>
                    <ChevronDown size={16} color={isLvlFiltered ? '#C62828' : '#64748B'} strokeWidth={2} />
                  </Pressable>
                </View>
              </View>
            </DewCard>
          );
        })() : null}

        {/* BANNER ƯU ĐÃI GIỚI THIỆU */}
        {!isNativeCompanionMode()
          && referralDiscount?.enabled !== false
          && referralDiscount?.applyToCourses !== false
          && Number(referralDiscount?.availableDiscountVnd) > 0 ? (
          <View style={styles.referralNotice}>
            <View style={styles.referralIconBox}>
              <Gift size={16} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.referralText}>
                Bạn đang có ưu đãi giới thiệu giảm{' '}
                <Text style={styles.referralStrong}>
                  {`${Number(referralDiscount?.availableDiscountVnd || 0).toLocaleString('vi-VN')}đ`}
                </Text>
                {Platform.OS === 'ios' || Platform.OS === 'android'
                  ? ' - áp dụng theo chính sách ưu đãi khóa học trên tài khoản của bạn.'
                  : ' - áp dụng theo chính sách ưu đãi khóa học trên tài khoản của bạn.'}
              </Text>
            </View>
            {referralDiscount?.referredByCode ? (
              <View style={styles.referralCodeBadge}>
                <Text style={styles.referralCodeText}>{`Mã ${referralDiscount?.referredByCode}`}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* TẦNG 3 - DANH SÁCH KHÓA HỌC PHÙ HỢP */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>
            {String(catalogUi?.sectionTitle || '').trim() || 'KHÓA HỌC PHÙ HỢP'}
          </Text>
          {hasActiveFilter ? (
            <Pressable onPress={resetAllFilters}>
              <Text style={styles.resetFilterLink}>Xóa bộ lọc ({filteredItems.length})</Text>
            </Pressable>
          ) : null}
        </View>

        {loading ? (
          <DewCard contentStyle={styles.centerBox}>
            <ActivityIndicator size="large" color={brandScale[600]} />
            <Text style={styles.mutedText}>Đang tải danh mục khóa học của bạn...</Text>
          </DewCard>
        ) : error ? (
          <DewCard accent="rose" contentStyle={styles.centerBox}>
            <Text style={styles.errorText}>{error}</Text>
            <DewButton variant="primary" size="sm" label="Thử lại" onPress={() => { void loadCatalog(false); }} />
          </DewCard>
        ) : items.length === 0 ? (
          <DewCard contentStyle={styles.centerBox}>
            <Image source={LOCAL_MASCOT_MAP['/mascot/doc-sach.gif']} style={styles.emptyMascot} resizeMode="contain" />
            <Text style={styles.emptyTitle}>Chưa có lớp học nào được mở cho tài khoản của bạn</Text>
            <Text style={styles.emptyDesc}>
              Lộ trình khóa học phù hợp với bạn đang được cập nhật. Trong lúc chờ, bạn vẫn có thể vào khu Luyện tập ngay nhé.
            </Text>
            <DewButton
              variant="primary"
              size="sm"
              label="Vào khu Luyện tập"
              icon={<Gamepad2 size={16} color="#FFFFFF" />}
              onPress={() => navigation.navigate('MainTabs', { screen: 'DailyPractice' })}
            />
          </DewCard>
        ) : filteredItems.length === 0 ? (
          <DewCard contentStyle={styles.centerBox}>
            <Text style={styles.emptyTitle}>Không tìm thấy khóa học phù hợp</Text>
            <DewButton variant="white" size="sm" label="Xem tất cả khóa học" onPress={resetAllFilters} />
          </DewCard>
        ) : (
          <View style={isWide ? styles.gridRowWide : styles.gridColStack}>
            {displayedItems.map((cls) => {
              const tierInfo = TIER_STYLES_MOBILE[cls.tier] || TIER_STYLES_MOBILE['cap-2'];
              const isFull = cls.accessLevel === 'full';
              const allowTrial = cls.allowTrial !== false;
              const allowReg = cls.allowRegistration !== false;
              const priceText = formatPriceVnd(cls.price);
              const origPriceText = formatPriceVnd(cls.originalPrice);
              const nativeCompanion = isNativeCompanionMode();
              const primaryBadge = cls.badge || tierInfo.cardTag || tierInfo.shortLabel;
              const durationMonths = Math.max(1, Number(cls.durationMonths) || 12);
              const includesMeet = cls.includesMeet !== false;
              const timeInfo = getCourseTimeRemaining(cls.accessExpiresAt);

              return (
                <Pressable
                  key={cls._id}
                  onPress={() => setSelectedClass(cls)}
                  style={isWide ? styles.cardColWide : undefined}
                >
                  <DewCard
                    accent="none"
                    contentStyle={styles.courseCardInner}
                  >
                    <View style={styles.courseTopRow}>
                      <CourseThumbnailGraphic cls={cls} />
                      <View style={styles.courseBadgesCol}>
                        <View
                          style={[
                            styles.tierPill,
                            { backgroundColor: tierInfo.pillBg, borderColor: tierInfo.pillBorder },
                          ]}
                        >
                          <Text style={[styles.tierPillText, { color: tierInfo.pillText }]}>
                            {primaryBadge}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.accessBadge,
                            isFull ? styles.accessBadgeOwned : styles.accessBadgeTrial,
                          ]}
                        >
                          <Text
                            style={[
                              styles.accessBadgeText,
                              isFull ? styles.accessBadgeOwnedText : styles.accessBadgeTrialText,
                            ]}
                          >
                            {isFull ? 'Đã sở hữu' : 'Học thử'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Text style={styles.courseName} numberOfLines={2}>{cleanCourseShortTitle(cls.name)}</Text>

                    {!isFull && priceText && !nativeCompanion ? (
                      <View style={{ gap: 2 }}>
                        <View style={styles.priceRow}>
                          <Text style={styles.coursePrice}>{priceText}</Text>
                          {origPriceText && Number(cls.originalPrice) > Number(cls.price) ? (
                            <Text style={styles.courseOrigPrice}>{origPriceText}</Text>
                          ) : null}
                        </View>
                        <Text style={styles.courseMetaNote}>
                          {`Gói ${durationMonths} tháng${includesMeet ? ' · Có học Meet cùng GV' : ''}`}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ gap: 3 }}>
                        <Text style={styles.courseDesc} numberOfLines={2}>
                          {cls.shortDescription || tierInfo.curriculum}
                        </Text>
                        {!isFull && !nativeCompanion ? (
                          <Text style={styles.courseMetaNote}>
                            {`Gói ${durationMonths} tháng${includesMeet ? ' · Có học Meet cùng GV' : ''}`}
                          </Text>
                        ) : null}
                      </View>
                    )}

                    {isFull ? (
                      <View style={{ gap: 8 }}>
                        <View
                          style={[
                            styles.expiryBox,
                            timeInfo.isExpiringSoon ? styles.expiryBoxWarn : styles.expiryBoxOk,
                          ]}
                        >
                          <View style={styles.expiryLeft}>
                            <Clock size={12} color={timeInfo.isExpiringSoon ? '#B45309' : '#475569'} />
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.expiryText,
                                { color: timeInfo.isExpiringSoon ? '#92400E' : '#334155' },
                              ]}
                            >
                              {timeInfo.detailNote}
                            </Text>
                          </View>
                          {includesMeet ? (
                            <View style={styles.meetInlineBadge}>
                              <Video size={12} color="#334155" />
                              <Text style={styles.meetInlineText}>Meet GV</Text>
                            </View>
                          ) : null}
                        </View>

                        <DewButton
                          variant="primary"
                          size="sm"
                          fullWidth
                          label="Vào học ngay"
                          icon={<Play size={14} color="#FFFFFF" fill="#FFFFFF" />}
                          onPress={() => handleEnterCourse(cls)}
                        />
                      </View>
                    ) : (
                      <View style={styles.actionsRow}>
                        {allowTrial ? (
                          <View style={{ flex: 1 }}>
                            <DewButton
                              variant="white"
                              size="sm"
                              fullWidth
                              label="Học thử"
                              onPress={() => handleStartTrial(cls)}
                            />
                          </View>
                        ) : null}
                        {allowReg && !nativeCompanion ? (
                          <View style={{ flex: 1 }}>
                            <DewButton
                              variant="primary"
                              size="sm"
                              fullWidth
                              label="Đăng ký"
                              onPress={() => handleOpenCourseModal(cls)}
                            />
                          </View>
                        ) : null}
                      </View>
                    )}
                  </DewCard>
                </Pressable>
              );
            })}
          </View>
        )}

        {remainingCount > 0 ? (
          <View style={{ alignItems: 'center' }}>
            <DewButton
              variant="white"
              size="sm"
              label={`Xem thêm ${remainingCount} khóa học`}
              rightIcon={<ChevronRight size={14} color="#0F172A" />}
              onPress={() => setShowAllCourses(true)}
            />
          </View>
        ) : null}

        {/* TẦNG 4 - BANNER DEWSKILL CHỌN LỌC */}
        {isDefaultAllView && showFeaturedBanner && items.length > 0 ? (
          <View style={[styles.featuredBanner, dewShadows.card]}>
            <DewGradientFill colors={BRAND_RED_GRADIENT} direction="horizontal" borderRadius={26} />
            <DewWaterOrb size={36} opacity={0.35} style={{ position: 'absolute', top: 10, right: 16 }} />
            <Image
              source={resolveMascotSource(featuredBanner.mascotUrl, '/mascot/cam-xuc-vui.gif')}
              style={styles.featuredMascot}
              resizeMode="contain"
            />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.featuredTitle}>
                {`${featuredBanner.titleLine1 || 'GIASUTINHOC24H'} ${featuredBanner.titleLine2 || 'CHỌN LỌC'}`}
              </Text>
              <Text style={styles.featuredSub}>{featuredBanner.subtitle}</Text>
              <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                <DewButton
                  variant="onColor"
                  size="xs"
                  label={featuredBanner.ctaLabel || 'Nhận tư vấn lộ trình'}
                  rightIcon={<ArrowRight size={14} color={fixedColor('#0F172A')} />}
                  onPress={() => navigation.navigate('Support')}
                />
              </View>
            </View>
          </View>
        ) : null}
      </ChromeScrollView>

      {/* Modal chi tiết & Học thử khóa học */}
      <Modal
        visible={Boolean(selectedClass)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedClass(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSelectedClass(null)}>
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            {selectedClass ? (
              <>
                <View style={[styles.modalAccent, { backgroundColor: brandScale[600] }]} />
                <View style={styles.modalHeader}>
                  <View style={styles.modalHeaderText}>
                    <Text style={styles.modalTierLabel}>
                      {(TIER_STYLES_MOBILE[selectedClass.tier] || TIER_STYLES_MOBILE['cap-2']).label}
                    </Text>
                    <Text style={styles.modalTitle}>{cleanCourseShortTitle(selectedClass.name)}</Text>
                  </View>
                  <TouchableOpacity onPress={() => setSelectedClass(null)} style={styles.closeBtn}>
                    <X size={18} color="#475569" />
                  </TouchableOpacity>
                </View>

                <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
                  {selectedClass.accessLevel !== 'full' && selectedClass.allowRegistration !== false && !isNativeCompanionMode() ? (
                    <View style={styles.trialBanner}>
                      <Text style={styles.trialBannerTitle}>
                        {`Đang học thử (${Math.max(0, Number(selectedClass.freePreviewTopics ?? 1))} chủ đề đầu)`}
                      </Text>
                      <Text style={styles.trialBannerDesc}>
                        Đăng ký mở toàn bộ chủ đề luyện tập và phòng thi chứng chỉ
                        {Number(selectedClass.price) > 0
                          ? ` (${Math.round(Number(selectedClass.price)).toLocaleString('vi-VN')}đ)`
                          : ''}
                        .
                      </Text>
                      <DewButton
                        variant="primary"
                        size="sm"
                        fullWidth
                        label="Đăng ký & Kích hoạt ngay"
                        icon={<Sparkles size={14} color="#FFFFFF" />}
                        onPress={() => handleOpenCourseModal(selectedClass)}
                      />
                    </View>
                  ) : null}

                  {selectedClass.description || selectedClass.shortDescription ? (
                    <Text style={styles.modalDesc}>
                      {selectedClass.description || selectedClass.shortDescription}
                    </Text>
                  ) : null}

                  <Text style={styles.sectionLabel}>Chủ đề bài học & Luyện tập</Text>
                  {(selectedClass.dailyPracticeTopicIds || []).length === 0 ? (
                    <DewButton
                      variant="primary"
                      size="md"
                      fullWidth
                      label="Đi tới khu Luyện tập chung"
                      icon={<Gamepad2 size={16} color="#FFFFFF" />}
                      onPress={() => {
                        const cid = String(selectedClass?._id || selectedClass?.id || '').trim();
                        if (cid) {
                          if (selectedClass.accessLevel === 'full') void writeActiveCourseId(studentId, cid);
                          else void addTrialCourseId(studentId, cid);
                        }
                        setSelectedClass(null);
                        navigation.navigate('MainTabs', {
                          screen: 'DailyPractice',
                          params: cid ? { courseId: cid } : undefined,
                        });
                      }}
                    />
                  ) : (
                    <View style={styles.modalList}>
                      {(selectedClass.dailyPracticeTopicIds || []).map((t, i) => {
                        const isFull = selectedClass.accessLevel === 'full';
                        const previewCap = Math.max(0, Number(selectedClass.freePreviewTopics ?? 1));
                        const locked = !isFull && i >= previewCap;
                        return (
                          <TouchableOpacity
                            key={t._id}
                            onPress={() => {
                              if (locked) {
                                if (isNativeCompanionMode()) {
                                  Alert.alert(
                                    'Nội dung thuộc khóa học đã đăng ký',
                                    'Bạn đang xem chế độ học thử. Nếu tài khoản của bạn đã có quyền truy cập khóa học này, hãy vào Hồ sơ → Đồng bộ khóa học & quyền học để cập nhật.',
                                  );
                                } else if (selectedClass.allowRegistration !== false) {
                                  handleOpenCourseModal(selectedClass);
                                } else {
                                  Alert.alert(
                                    'Nội dung đang khóa',
                                    'Khóa học này chưa được mở khóa cho tài khoản của bạn. Vui lòng liên hệ trung tâm để được hỗ trợ.',
                                  );
                                }
                                return;
                              }
                              const tid = String(t._id);
                              const cid = String(selectedClass?._id || selectedClass?.id || '').trim();
                              if (cid) {
                                if (selectedClass.accessLevel === 'full') void writeActiveCourseId(studentId, cid);
                                else void addTrialCourseId(studentId, cid);
                              }
                              setSelectedClass(null);
                              navigation.navigate('MainTabs', {
                                screen: 'DailyPractice',
                                params: { topicId: tid, ...(cid ? { courseId: cid } : {}) },
                              });
                            }}
                            style={[styles.topicRow, locked && styles.topicRowLocked]}
                          >
                            <View style={[styles.topicBadge, locked && styles.topicBadgeLocked]}>
                              {locked ? <Lock size={14} color="#B45309" /> : <Text style={styles.topicBadgeText}>{i + 1}</Text>}
                            </View>
                            <Text style={styles.topicTitle}>{t.name}</Text>
                            <ChevronRight size={16} color={locked ? '#D97706' : brandScale[600]} />
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}

                  {(selectedClass.certPrepCourseIds || []).length > 0 ? (
                    <>
                      <Text style={[styles.sectionLabel, { marginTop: 16 }]}>Phòng thi chứng chỉ</Text>
                      <View style={styles.modalList}>
                        {(selectedClass.certPrepCourseIds || []).map((c) => {
                          const isFull = selectedClass.accessLevel === 'full';
                          return (
                            <TouchableOpacity
                              key={c._id}
                              onPress={() => {
                                if (!isFull) {
                                  if (isNativeCompanionMode()) {
                                    Alert.alert(
                                      'Nội dung thuộc khóa học đã đăng ký',
                                      'Bạn đang xem chế độ học thử. Nếu tài khoản của bạn đã có quyền truy cập khóa học này, hãy vào Hồ sơ → Đồng bộ khóa học & quyền học để cập nhật.',
                                    );
                                  } else if (selectedClass.allowRegistration !== false) {
                                    handleOpenCourseModal(selectedClass);
                                  } else {
                                    Alert.alert(
                                      'Nội dung đang khóa',
                                      'Khóa học này chưa được mở khóa cho tài khoản của bạn. Vui lòng liên hệ trung tâm để được hỗ trợ.',
                                    );
                                  }
                                  return;
                                }
                                setSelectedClass(null);
                                navigation.navigate('CertPrepCatalog');
                              }}
                              style={styles.certRow}
                            >
                              {!isFull ? <Lock size={16} color="#D97706" /> : <Award size={18} color="#D97706" />}
                              <Text style={styles.topicTitle}>{c.name}</Text>
                              <Text style={styles.certGoText}>{!isFull ? (isNativeCompanionMode() ? 'Đã khóa' : 'Đăng ký') : 'Vào thi'}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </>
                  ) : null}
                </ScrollView>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal chọn bộ lọc Đối tượng / Trình độ gọn rõ không cắt chữ */}
      <Modal
        visible={filterPicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterPicker(null)}
      >
        <Pressable style={styles.pickerBackdrop} onPress={() => setFilterPicker(null)}>
          <Pressable style={styles.pickerSheet} onPress={() => undefined}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>
                {filterPicker === 'category' ? 'Chọn đối tượng học' : 'Chọn trình độ'}
              </Text>
              <Pressable
                onPress={() => setFilterPicker(null)}
                style={styles.pickerCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <X size={16} color="#475569" />
              </Pressable>
            </View>
            <View style={styles.pickerList}>
              {(filterPicker === 'category' ? CATALOG_CATEGORY_FILTERS : CATALOG_LEVEL_FILTERS).map((opt) => {
                const isSelected = filterPicker === 'category'
                  ? selectedCategory === opt.id
                  : selectedLevel === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      if (filterPicker === 'category') setSelectedCategory(opt.id);
                      else setSelectedLevel(opt.id);
                      setFilterPicker(null);
                    }}
                    style={[styles.pickerOption, isSelected && styles.pickerOptionActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text style={[styles.pickerOptionText, isSelected && styles.pickerOptionTextActive]}>
                      {opt.label}
                    </Text>
                    {isSelected ? <Check size={16} color="#FFFFFF" strokeWidth={2} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal Đồng bộ quyền khóa học chuẩn Store */}
      <DewCourseEnrollmentModal
        open={Boolean(enrollingClass)}
        course={enrollingClass}
        onClose={() => setEnrollingClass(null)}
        onActivated={() => {
          void loadCatalog(true);
        }}
        onEnterCourse={(activatedCourse) => {
          handleEnterCourse(activatedCourse);
        }}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 20,
    gap: 14,
  },
  adminPreviewBanner: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  adminPreviewText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  heroRowWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  heroColStack: {
    gap: 12,
  },
  heroBanner: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 164,
    justifyContent: 'space-between',
  },
  heroBannerWide: {
    flex: 7,
  },
  slideArrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -16,
    zIndex: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
  },
  heroMascot: {
    width: 82,
    height: 82,
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 24,
  },
  heroCoverImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroCoverScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  heroDesc: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(240, 253, 244, 0.96)',
    lineHeight: 17,
  },
  heroCtaWrap: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    height: 7,
    borderRadius: 999,
  },
  dotActive: {
    width: 22,
    backgroundColor: fixedColor('#FFFFFF'),
  },
  dotIdle: {
    width: 7,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  miniColumn: {
    gap: 10,
  },
  miniColumnWide: {
    flex: 4,
    justifyContent: 'space-between',
  },
  miniBanner: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 88,
  },
  miniCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  miniTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  miniSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.92)',
  },
  miniGraphicBox: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  miniCustomImg: {
    width: '100%',
    height: '100%',
  },
  filterCardInner: {
    padding: 12,
    gap: 10,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    paddingVertical: 0,
    outlineStyle: 'none' as never,
  },
  filterSelectRow: {
    flexDirection: 'row',
    gap: 10,
  },
  filterSelectCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  filterFieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    paddingHorizontal: 2,
  },
  filterSelectBtn: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    outlineStyle: 'none' as never,
  },
  filterSelectBtnActive: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  filterSelectValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  filterSelectValueActive: {
    color: brandScale[700],
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  pickerSheet: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  pickerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  pickerCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    outlineStyle: 'none' as never,
  },
  pickerList: {
    gap: 4,
  },
  pickerOption: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  pickerOptionActive: {
    backgroundColor: brandScale[600],
  },
  pickerOptionText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  pickerOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  referralNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    padding: 12,
  },
  referralIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  referralText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 17,
  },
  referralStrong: {
    fontWeight: '900',
    color: '#0F172A',
  },
  referralCodeBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  referralCodeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  resetFilterLink: {
    fontSize: 12.5,
    fontWeight: '800',
    color: brandScale[600],
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    gap: 10,
  },
  mutedText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '700',
    color: brandScale[600],
    textAlign: 'center',
  },
  emptyMascot: {
    width: 84,
    height: 84,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 360,
  },
  gridColStack: {
    gap: 12,
  },
  gridRowWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  cardColWide: {
    width: '48.8%',
  },
  courseCardInner: {
    padding: 15,
    gap: 10,
  },
  courseTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  thumbBox: {
    position: 'relative',
    overflow: 'hidden',
    width: 92,
    height: 60,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  thumbFg: {
    position: 'relative',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseBadgesCol: {
    alignItems: 'flex-end',
    gap: 5,
  },
  tierPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tierPillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  accessBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  accessBadgeOwned: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  accessBadgeTrial: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  accessBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  accessBadgeOwnedText: {
    color: '#15803D',
  },
  accessBadgeTrialText: {
    color: '#475569',
  },
  courseName: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 20,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  coursePrice: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  courseOrigPrice: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    textDecorationLine: 'line-through',
  },
  courseMetaNote: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  courseDesc: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    lineHeight: 17,
  },
  expiryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  expiryBoxOk: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  expiryBoxWarn: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  expiryLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  expiryText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '700',
  },
  meetInlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  meetInlineText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  featuredBanner: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  featuredMascot: {
    width: 58,
    height: 58,
  },
  featuredTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  featuredSub: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(226, 232, 240, 0.95)',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    paddingBottom: 24,
  },
  modalAccent: {
    height: 4,
    width: '100%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  modalHeaderText: {
    flex: 1,
    gap: 3,
  },
  modalTierLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  modalBody: {
    padding: 18,
  },
  trialBanner: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  trialBannerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#92400E',
  },
  trialBannerDesc: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  modalDesc: {
    fontSize: 13.5,
    color: '#475569',
    lineHeight: 20,
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
  },
  modalList: {
    gap: 8,
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  topicRowLocked: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  topicBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicBadgeLocked: {
    backgroundColor: '#FEF3C7',
  },
  topicBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  topicTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  certRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 12,
  },
  certGoText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
});
