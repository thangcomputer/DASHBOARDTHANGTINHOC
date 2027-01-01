import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  DeviceEventEmitter,
  Easing,
  Image,
  Keyboard,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type ImageSourcePropType,
  type StyleProp,
  type TextStyle,
  useWindowDimensions,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Bell, ChevronLeft, ChevronRight, CircleAlert, Inbox, Menu, Search, type LucideIcon } from 'lucide-react-native';
import { AiSearchHeaderButton } from './ai/AiSearchHeaderButton';
import { useFocusEffect, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { brandScale, colors, darkColors, droplet, radius, spacing, typography, theme, createThemedStyles } from '../theme/tokens';
import { useAppTheme } from '../theme/ThemeContext';
import type { Assignment, ScheduleItem } from '../types';
import { fixedColor } from '../theme/darkAdapt';
import { getMobileBrandLogoUrl, peekCachedMobileBrandLogoUrl } from '../services/webSettingsApi';
import { SOCKET_EVENTS } from '../services/socketService';
import { getMobileImageSource, resolveMobilePublicUrl } from '../services/apiClient';
import { getAvatarInitials, hasCustomAvatarUri } from '../utils/contactAvatars';
import type { AppStackParamList } from '../navigation/types';
import { useAuth } from '../app/AuthContext';
import { hasRealCourseEnrollment, isFreePortalMenu } from '../utils/freePortalHelper';
import { useIsGiaSuTinHoc24hAccount } from '../utils/giaSuTinHoc24hTheme';
import { dewShadows } from '../theme/giaSuTinHoc24hTokens';
import { DewButton } from './giasutinhoc24h/DewButton';
import { DewGradientFill } from './giasutinhoc24h/DewGradientFill';
import { DewBackdropProvider, DewScreenBackdrop } from './giasutinhoc24h/DewScreenBackdrop';
import { KineticDotsLoader } from './KineticDotsLoader';

export { KineticDotsLoader };

export function LoadingScreen({ message = 'Đang tải dữ liệu…' }: { message?: string }) {
  const { isDark } = useAppTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? darkColors.canvas : colors.canvas }}>
      <KineticDotsLoader message={message} />
    </View>
  );
}

/** Học viên đăng ký theo khóa → tone đỏ (đồng bộ web app); học viên miễn phí & giảng viên giữ tone xanh. */
export function useIsBrandStudent(): boolean {
  const auth = useAuth();
  const user = auth?.user;
  return Boolean(user && user.role === 'student' && !isFreePortalMenu(user));
}

const BRANDING_HEADER_VISIBILITY_EVENT = 'mobile:branding-header-visibility';
export const MOBILE_NAVIGATION_BAR_VISIBILITY_EVENT = 'mobile:navigation-bar-visibility';
export const MOBILE_OPEN_MENU_EVENT = 'mobile:open-menu';
const BRANDING_HEADER_HEIGHT = 58;

const SCROLL_TOGGLE_DISTANCE = 8;
/** Trang chỉ dài hơn màn hình chưa tới chiều cao tối thiểu thì giữ nguyên, tránh ẩn/hiện qua lại. */
const MIN_OVERFLOW_TO_HIDE_CHROME = 72;
const CHROME_ANIMATION_MS = 220;

/** Header và thanh điều hướng dưới dùng chung một nhịp chuyển động để ẩn/hiện cùng lúc. */
export function animateChrome(value: Animated.Value, visible: boolean, useNativeDriver = false) {
  Animated.timing(value, {
    toValue: visible ? 1 : 0,
    duration: CHROME_ANIMATION_MS,
    easing: Easing.out(Easing.cubic),
    useNativeDriver,
  }).start();
}

let latestUnreadNotificationCount = 0;
let lastEmittedChromeVisible: boolean | null = null;
let lastEmittedChromeAt = 0;

function emitChromeVisibility(visible: boolean) {
  const now = Date.now();
  if (lastEmittedChromeVisible === visible && now - lastEmittedChromeAt < 1500) {
    return;
  }
  lastEmittedChromeVisible = visible;
  lastEmittedChromeAt = now;
  DeviceEventEmitter.emit(BRANDING_HEADER_VISIBILITY_EVENT, visible);
  DeviceEventEmitter.emit(MOBILE_NAVIGATION_BAR_VISIBILITY_EVENT, visible);
}

/** Cuộn xuống thì ẩn header và thanh dưới, cuộn lên mới hiện; đáy trang không tự hiện lại. */
export function useBrandingHeaderScrollHandler() {
  const previousScrollOffset = useRef(0);
  const previousViewportHeight = useRef(0);
  const directionTravel = useRef(0);
  return useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const offsetY = Math.max(0, contentOffset.y);
    const offsetDelta = offsetY - previousScrollOffset.current;
    previousScrollOffset.current = offsetY;
    const viewportChanged = Math.abs(layoutMeasurement.height - previousViewportHeight.current) > 1;
    previousViewportHeight.current = layoutMeasurement.height;
    if (offsetY <= 8 || contentSize.height - layoutMeasurement.height < MIN_OVERFLOW_TO_HIDE_CHROME) {
      directionTravel.current = 0;
      emitChromeVisibility(true);
      return;
    }
    // Header co giãn làm vùng cuộn đổi chiều cao và kéo vị trí cuộn theo; không coi đó là người dùng cuộn.
    if (viewportChanged) {
      directionTravel.current = 0;
      return;
    }
    if (!offsetDelta) return;
    if (Math.sign(offsetDelta) !== Math.sign(directionTravel.current)) directionTravel.current = 0;
    directionTravel.current += offsetDelta;
    if (directionTravel.current > SCROLL_TOGGLE_DISTANCE) emitChromeVisibility(false);
    else if (directionTravel.current < -SCROLL_TOGGLE_DISTANCE) emitChromeVisibility(true);
  }, []);
}

export const ChromeScrollView = React.forwardRef<React.ComponentRef<typeof ScrollView>, React.ComponentProps<typeof ScrollView>>(function ChromeScrollView({
  onScroll,
  onScrollEndDrag,
  onMomentumScrollEnd,
  scrollEventThrottle,
  ...rest
}, ref) {
  const handleChromeScroll = useBrandingHeaderScrollHandler();
  const onScrollRef = useRef(onScroll);
  const onScrollEndDragRef = useRef(onScrollEndDrag);
  const onMomentumScrollEndRef = useRef(onMomentumScrollEnd);
  onScrollRef.current = onScroll;
  onScrollEndDragRef.current = onScrollEndDrag;
  onMomentumScrollEndRef.current = onMomentumScrollEnd;

  const mergedOnScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScrollRef.current?.(event);
    handleChromeScroll(event);
  }, [handleChromeScroll]);

  const mergedOnScrollEndDrag = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScrollEndDragRef.current?.(event);
    handleChromeScroll(event);
  }, [handleChromeScroll]);

  const mergedOnMomentumScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onMomentumScrollEndRef.current?.(event);
    handleChromeScroll(event);
  }, [handleChromeScroll]);

  return (
    <ScrollView
      ref={ref}
      {...rest}
      scrollEventThrottle={scrollEventThrottle ?? 32}
      onScroll={mergedOnScroll}
      onScrollEndDrag={mergedOnScrollEndDrag}
      onMomentumScrollEnd={mergedOnMomentumScrollEnd}
    />
  );
});

/** Khớp barHeight của StudentFiveTabBar trong RootNavigator. */
const FLOATING_TAB_BAR_HEIGHT = 52;

export function AppScreen({
  children,
  scroll = true,
  contentStyle,
  safeAreaStyle,
  refreshControl,
  scrollViewRef,
  hideBrandingTopBar = false,
}: React.PropsWithChildren<{
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  safeAreaStyle?: ViewStyle;
  refreshControl?: React.ReactElement;
  scrollViewRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
  hideBrandingTopBar?: boolean;
}>) {
  const handleScroll = useBrandingHeaderScrollHandler();
  const { isDark } = useAppTheme();
  const auth = useAuth();
  const isTeacher = auth?.user?.role === 'teacher';
  const insets = useSafeAreaInsets();
  // Thanh tab nổi đè lên cuối trang: luôn chừa đủ chỗ để nút/nội dung cuối không bị che.
  const ownPaddingBottom = Number(StyleSheet.flatten([styles.screenContent, contentStyle])?.paddingBottom) || 0;
  const bottomClearance = Math.max(ownPaddingBottom, FLOATING_TAB_BAR_HEIGHT + Math.max(insets.bottom, 8) + 12);

  useFocusEffect(useCallback(() => {
    lastEmittedChromeVisible = true;
    lastEmittedChromeAt = Date.now();
    DeviceEventEmitter.emit(BRANDING_HEADER_VISIBILITY_EVENT, true);
    DeviceEventEmitter.emit(MOBILE_NAVIGATION_BAR_VISIBILITY_EVENT, true);
  }, []));

  const resolvedSafeAreaStyle = isDark && safeAreaStyle?.backgroundColor
    && typeof safeAreaStyle.backgroundColor === 'string'
    && /^#(f|e|d|c|fff)/i.test(safeAreaStyle.backgroundColor)
    ? [safeAreaStyle, { backgroundColor: darkColors.canvas }]
    : safeAreaStyle;

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, isDark ? styles.safeAreaDark : styles.safeAreaDew, resolvedSafeAreaStyle]}>
      {isTeacher ? <DewScreenBackdrop /> : null}
      <DewBackdropProvider value={isTeacher}>
        {scroll ? (
          <View style={styles.screenBodyWrap}>
            <ScrollView
              ref={scrollViewRef}
              contentContainerStyle={[styles.screenContent, contentStyle, { paddingBottom: bottomClearance }]}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
              keyboardShouldPersistTaps="handled"
              onScroll={handleScroll}
              onScrollEndDrag={handleScroll}
              onMomentumScrollEnd={handleScroll}
              scrollEventThrottle={32}
              refreshControl={refreshControl}
            >
              {!hideBrandingTopBar ? <View style={styles.floatingHeaderSpacer} /> : null}
              {children}
            </ScrollView>
            {!hideBrandingTopBar ? <BrandingTopBar floating /> : null}
          </View>
        ) : (
          <>
            {!hideBrandingTopBar ? <BrandingTopBar /> : null}
            <View style={[styles.screenContent, styles.fill, contentStyle]}>{children}</View>
          </>
        )}
      </DewBackdropProvider>
    </SafeAreaView>
  );
}

const BrandingTopBar = React.memo(function BrandingTopBar({ floating = false }: { floating?: boolean }) {
  const { isDark } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const compactTopBar = windowWidth < 380;
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const isFocused = useIsFocused();
  const auth = useAuth();
  const isStudent = auth?.user?.role === 'student';
  const compactLogoWithAi = windowWidth < 430;
  const isGiaSuTinHoc24hAccount = useIsGiaSuTinHoc24hAccount();
  const isFreeStudent =
    isGiaSuTinHoc24hAccount
    || (
      auth?.user?.role === 'student'
      && (auth?.user?.freePortal === true || String(auth?.user?.course || '').toLowerCase().includes('miễn phí'))
      && !hasRealCourseEnrollment(auth?.user)
    );
  const activeBrand: 'dewskill' | 'center' = isFreeStudent ? 'dewskill' : 'center';
  const [logoUrl, setLogoUrl] = useState(() => peekCachedMobileBrandLogoUrl(activeBrand));
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(() => latestUnreadNotificationCount);
  const headerProgress = useRef(new Animated.Value(1)).current;
  const headerVisible = useRef(true);
  const [isBarVisible, setIsBarVisible] = useState(true);

  const setHeaderVisible = useCallback((visible: boolean) => {
    if (headerVisible.current === visible) return;
    headerVisible.current = visible;
    setIsBarVisible(visible);
    animateChrome(headerProgress, visible, Platform.OS !== 'web' && floating);
  }, [floating, headerProgress]);

  useEffect(() => {
    if (!isFocused) return undefined;
    const subscription = DeviceEventEmitter.addListener(
      BRANDING_HEADER_VISIBILITY_EVENT,
      setHeaderVisible,
    );
    setHeaderVisible(true);
    return () => subscription.remove();
  }, [isFocused, setHeaderVisible]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('mobile:notification-count-changed', (count: number) => {
      const next = Number.isInteger(count) ? Math.max(0, count) : 0;
      latestUnreadNotificationCount = next;
      setUnreadCount(next);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(SOCKET_EVENTS.WEB_SETTINGS_UPDATED, () => {
      getMobileBrandLogoUrl(activeBrand, true)
        .then((url) => {
          setLogoUrl(url);
          setLogoLoadFailed(false);
        })
        .catch(() => { });
    });
    return () => sub.remove();
  }, [activeBrand]);

  useFocusEffect(useCallback(() => {
    let active = true;
    DeviceEventEmitter.emit('mobile:notification-count-refresh');
    const cachedUrl = peekCachedMobileBrandLogoUrl(activeBrand);
    if (cachedUrl) {
      setLogoUrl((prev) => (prev === cachedUrl ? prev : cachedUrl));
      setLogoLoadFailed(false);
      return () => { active = false; };
    }
    getMobileBrandLogoUrl(activeBrand)
      .then((url) => {
        if (active) {
          setLogoUrl((prev) => (prev === url ? prev : url));
          setLogoLoadFailed(false);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLogoLoadFailed(true);
          console.error('Không thể tải logo thương hiệu từ cài đặt web.', error);
        }
      });
    return () => {
      active = false;
    };
  }, [activeBrand]));

  return (
    <Animated.View
      pointerEvents={isBarVisible ? 'box-none' : 'none'}
      style={[
        styles.brandingTopBar,
        floating && styles.brandingTopBarContainerFloating,
        Platform.OS === 'android' && styles.brandingTopBarAndroid,
        compactTopBar && styles.brandingTopBarCompact,
        isStudent && styles.brandingTopBarStudent,
        isDark ? styles.brandingTopBarDark : styles.brandingTopBarDew,
        Platform.OS === 'web' && ({
          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)',
          borderBottomColor: isDark ? 'rgba(148, 163, 184, 0.2)' : '#E2E8F0',
          backdropFilter: 'blur(24px) saturate(200%) brightness(1.06)',
          WebkitBackdropFilter: 'blur(24px) saturate(200%) brightness(1.06)',
          boxShadow: isDark
            ? '0 4px 16px rgba(0, 0, 0, 0.35)'
            : '0 2px 10px rgba(15, 23, 42, 0.05)',
        } as never),
        floating
          ? {
            opacity: headerProgress,
            transform: [{ translateY: headerProgress.interpolate({ inputRange: [0, 1], outputRange: [-BRANDING_HEADER_HEIGHT - 12, 0] }) }],
          }
          : {
            height: headerProgress.interpolate({ inputRange: [0, 1], outputRange: [0, BRANDING_HEADER_HEIGHT] }),
            minHeight: 0,
            paddingTop: headerProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }),
            paddingBottom: headerProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }),
            borderBottomWidth: headerProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
            overflow: 'hidden',
            opacity: headerProgress,
            transform: [{ translateY: headerProgress.interpolate({ inputRange: [0, 1], outputRange: [-BRANDING_HEADER_HEIGHT, 0] }) }],
          },
      ]}
    >
      {Platform.OS !== 'web' ? (
        <View pointerEvents="none" style={styles.capsuleGlassLayer}>
          {Platform.OS === 'ios' ? (
            <BlurView
              intensity={42}
              tint={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <DewGradientFill
            colors={
              isDark
                ? ['rgba(30, 41, 59, 0.86)', 'rgba(15, 23, 42, 0.80)', 'rgba(15, 23, 42, 0.88)']
                : ['rgba(255, 255, 255, 0.90)', 'rgba(248, 255, 251, 0.82)', 'rgba(255, 255, 255, 0.88)']
            }
            direction="vertical"
            borderRadius={0}
          />
          <View style={[styles.capsuleGlassSpecular, isDark && styles.capsuleGlassSpecularDark]} />
        </View>
      ) : null}
      <View style={[styles.topBarSideLeft, compactTopBar && styles.topBarSideLeftCompact, styles.topBarSideLeftFit]}>
        <Pressable
          onPress={() => DeviceEventEmitter.emit(MOBILE_OPEN_MENU_EVENT)}
          style={({ pressed }) => [
            styles.topBarMenu,
            styles.topBarActionDew,
            isDark && styles.topBarActionDark,
            Platform.OS === 'web' && ({ outlineStyle: 'none', outlineWidth: 0 } as never),
            pressed && styles.topBarNeoPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Mở danh mục"
        >
          <Menu size={22} strokeWidth={2} color={isDark ? '#E2E8F0' : '#475569'} />
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
          style={[
            styles.brandingHomeCentered,
            (compactTopBar || compactLogoWithAi) && styles.brandingHomeCompact,
            isDark && styles.brandingHomeDarkPill,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Về trang tổng quan"
        >
          {isFreeStudent ? (
            logoUrl && !logoLoadFailed ? (
              <Image
                source={{ uri: logoUrl }}
                style={styles.brandingLogo}
                resizeMode="contain"
                accessibilityLabel="Logo GiaSuTinHoc24h"
                onError={() => setLogoLoadFailed(true)}
              />
            ) : (
              <Image
                source={require('../../assets/logo.webp')}
                style={styles.brandingLogo}
                resizeMode="contain"
                accessibilityLabel="Logo GiaSuTinHoc24h"
              />
            )
          ) : (logoUrl && !logoLoadFailed ? (
            <Image
              source={{ uri: logoUrl }}
              style={styles.brandingLogo}
              resizeMode="contain"
              accessibilityLabel="Logo GiaSuTinHoc24h"
              onError={() => setLogoLoadFailed(true)}
            />
          ) : (
            <Image
              source={require('../../assets/logo-lms.png')}
              style={styles.brandingLogo}
              resizeMode="contain"
              accessibilityLabel="Logo GiaSuTinHoc24h"
            />
          ))}
        </Pressable>
      </View>
      <View style={[styles.topBarActionsRow, styles.topBarActionsRowStudent]}>
        <AiSearchHeaderButton
          onPress={() => DeviceEventEmitter.emit('mobile:open-search')}
          compact={compactTopBar || compactLogoWithAi}
          iconOnly={compactTopBar}
        />
        <Pressable
          onPress={() => DeviceEventEmitter.emit('mobile:open-notifications')}
          style={({ pressed }) => [
            styles.topBarAction,
            styles.topBarBell,
            isDark && styles.topBarBellDark,
            Platform.OS === 'web' && ({ outlineStyle: 'none', outlineWidth: 0 } as never),
            pressed && styles.topBarNeoPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={unreadCount > 0 ? `Mở thông báo, ${unreadCount} chưa đọc` : 'Mở thông báo'}
        >
          <View style={styles.notificationBell}>
            <Bell size={20} strokeWidth={2} color={isDark ? '#E2E8F0' : '#475569'} />
            {unreadCount > 0 ? (
              <View style={styles.notificationUnreadBadge}>
                <Text style={styles.notificationUnreadBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      </View>
    </Animated.View>
  );
});

export const AppHeader = React.memo(function AppHeader({
  title,
  subtitle,
  onBack,
  right,
  containerStyle,
  icon: Icon,
  compact = true,
  showBackButton = true,
  centered = false,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  containerStyle?: ViewStyle;
  icon?: LucideIcon;
  compact?: boolean;
  showBackButton?: boolean;
  centered?: boolean;
}) {
  const { isDark } = useAppTheme();
  const isBrandStudent = useIsBrandStudent();
  const navigation = useNavigation();
  const route = useRoute();
  const parentNavigation = navigation.getParent();
  const isMainTab = ['Home', 'Schedule', 'Messages', 'CourseVideos', 'Feed', 'Notifications', 'Profile'].includes(route.name);
  const canGoBack = !isMainTab && (navigation.canGoBack() || Boolean(parentNavigation?.canGoBack()));
  const handleBack = showBackButton ? () => {
    Keyboard.dismiss();
    if (onBack) {
      onBack();
      return;
    }
    if (navigation.canGoBack()) navigation.goBack();
    else parentNavigation?.goBack();
  } : undefined;

  if (isMainTab) return null;

  // `centered` = tiêu đề trang (màn không có nút quay lại): vạch đỏ + chữ căn trái, không đóng khung.
  if (centered) {
    return (
      <View style={[styles.pageTitle, containerStyle]}>
        <View style={[styles.pageTitleBar, isBrandStudent && { backgroundColor: brandScale[600] }]} />
        <View style={styles.headerText}>
          <Text style={styles.pageTitleText} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.pageTitleSubtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
    );
  }

  const HeaderShell = Platform.OS === 'android' ? View : BlurView;
  const headerShellProps = Platform.OS === 'android'
    ? {}
    : { intensity: 38, tint: (isDark ? 'dark' : 'light') as 'dark' | 'light' };

  return (
    <HeaderShell
      {...headerShellProps}
      style={[
        styles.header,
        Platform.OS === 'android' && styles.headerAndroid,
        isDark && styles.headerDark,
        Icon ? styles.headerWithIcon : null,
        compact ? styles.headerCompact : null,
        containerStyle,
      ]}
    >
      {Icon ? <View style={[styles.headerIcon, isBrandStudent && !isDark && { backgroundColor: '#F1F5F9' }]}><Icon size={19} color={isDark ? '#F87171' : '#334155'} /></View> : null}
      {handleBack && (onBack || canGoBack) ? (
        <Pressable
          onPress={handleBack}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={[styles.headerAction, compact ? styles.headerActionCompact : null, compact && isBrandStudent && { backgroundColor: brandScale[600] }, Platform.OS === 'web' && ({ cursor: 'pointer' } as never)]}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ChevronLeft size={compact ? 20 : 22} color={compact ? '#FFFFFF' : (isDark ? '#F8FAFC' : colors.ink)} />
        </Pressable>
      ) : null}
      <View style={[styles.headerText, Icon ? styles.headerTextWithIcon : null]}>
        <Text style={[styles.headerTitle, Icon ? styles.headerTitleWithIcon : null, compact ? styles.headerTitleCompact : null]}>{title}</Text>
        {subtitle ? <Text style={[styles.headerSubtitle, compact ? styles.headerSubtitleCompact : null]}>{subtitle}</Text> : null}
      </View>
      {right}
    </HeaderShell>
  );
});

export const Card = React.memo(function Card({ children, style }: React.PropsWithChildren<{ style?: ViewStyle }>) {
  const { isDark } = useAppTheme();
  return <View style={[styles.card, isDark ? styles.cardDark : styles.cardDew, style]}>{children}</View>;
});

export function SectionHeading({
  title,
  action,
  onPress,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  useAppTheme();
  const isBrandStudent = useIsBrandStudent();
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <Pressable onPress={onPress} accessibilityRole="button">
          <Text style={[styles.sectionAction, isBrandStudent && { color: brandScale[600] }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const badgePalette: Record<string, { backgroundColor: string; color: string }> = {
  'Đang học': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Hoàn thành': { backgroundColor: colors.blueSoft, color: colors.blueText },
  'Đạt': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Chưa đạt': { backgroundColor: colors.redSoft, color: colors.red },
  'Đã nộp': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Chưa làm': { backgroundColor: colors.goldSoft, color: '#9A6C0A' },
  'Quá hạn': { backgroundColor: colors.redSoft, color: colors.red },
  'Cần chấm': { backgroundColor: colors.purpleSoft, color: colors.purple },
  'Cần hỗ trợ': { backgroundColor: colors.redSoft, color: colors.red },
  'Thôi học': { backgroundColor: colors.redSoft, color: colors.red },
  'Đã chấm': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Đã nhận': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Chưa nhận': { backgroundColor: colors.goldSoft, color: '#9A6C0A' },
  'Tốt': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Có mặt': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Điểm danh': { backgroundColor: '#DCFCE7', color: '#15803D' },
  'Đã điểm danh': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Đã điểm danh bù': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Đã gửi cho Admin': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Đã xác nhận': { backgroundColor: colors.greenSoft, color: colors.greenText },
  'Vắng': { backgroundColor: colors.redSoft, color: colors.red },
  'Đi trễ': { backgroundColor: colors.goldSoft, color: '#9A6C0A' },
  'Có phép': { backgroundColor: colors.blueSoft, color: colors.blueText },
  upcoming: { backgroundColor: theme.brandSoft, color: theme.brandDark },
  completed: { backgroundColor: colors.greenSoft, color: colors.greenText },
  cancelled: { backgroundColor: colors.redSoft, color: colors.red },
};

export function StatusBadge({ label, compact = false }: { label: string; compact?: boolean }) {
  const isBrandStudent = useIsBrandStudent();
  const basePalette = badgePalette[label] || { backgroundColor: colors.canvas, color: colors.muted };
  const palette = isBrandStudent && label === 'upcoming' ? { backgroundColor: '#FEF2F2', color: brandScale[700] } : basePalette;
  const displayLabel = ({
    upcoming: 'Sắp tới',
    completed: 'Hoàn thành',
    cancelled: 'Đã hủy',
  } as Record<string, string>)[label] || label;
  return (
    <View style={[styles.badge, compact && styles.badgeCompact, { backgroundColor: palette.backgroundColor }]} accessibilityLabel={`Trạng thái: ${displayLabel}`}>
      <Text numberOfLines={1} style={[styles.badgeText, compact && styles.badgeTextCompact, { color: palette.color }]}>{displayLabel}</Text>
    </View>
  );
}

export function Avatar({
  name,
  color = theme.brandSoft,
  size = 42,
  avatar,
  imageUri,
  imageSource,
  textColor,
}: {
  name: string;
  color?: string;
  size?: number;
  avatar?: string;
  imageUri?: string;
  imageSource?: ImageSourcePropType;
  textColor?: string;
}) {
  const initials = getAvatarInitials(name, '?');
  const effectiveSource: ImageSourcePropType | undefined = imageSource
    || (hasCustomAvatarUri(avatar) ? getMobileImageSource(resolveMobilePublicUrl(String(avatar))) : undefined)
    || (hasCustomAvatarUri(imageUri) ? { uri: imageUri } : undefined);

  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
      {effectiveSource
        ? <Image source={effectiveSource} style={{ width: size, height: size, borderRadius: size / 2 }} />
        : <Text style={[styles.avatarText, { fontSize: Math.max(13, size * 0.34) }, textColor ? { color: textColor } : null]}>{initials}</Text>}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading = false,
  variant = 'primary',
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'quiet';
  disabled?: boolean;
}) {
  const isBrandStudent = useIsBrandStudent();
  const secondary = variant === 'secondary';
  const quiet = variant === 'quiet';
  if (!quiet) {
    return (
      <DewButton
        variant={secondary ? 'white' : 'primary'}
        size="md"
        fullWidth
        label={title}
        loading={loading}
        disabled={disabled}
        onPress={onPress}
      />
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        isBrandStudent && !secondary && !quiet && styles.buttonBrand,
        secondary && styles.buttonSecondary,
        quiet && styles.buttonQuiet,
        (disabled || loading) && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      {loading ? <ActivityIndicator color={theme.brand} /> : (
        <Text style={[styles.buttonText, (secondary || quiet) && styles.buttonTextSecondary]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder = 'Tìm kiếm',
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  const { isDark } = useAppTheme();
  return (
    <View style={[styles.searchWrap, isDark ? styles.searchWrapDark : styles.searchWrapDew]}>
      <Search size={18} color={isDark ? '#94A3B8' : '#64748B'} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={isDark ? darkColors.muted : colors.muted}
        style={styles.searchInput}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        blurOnSubmit
      />
    </View>
  );
}

export function FormField({
  label,
  inputStyle,
  ...props
}: TextInputProps & { label: string; inputStyle?: TextStyle }) {
  const { isDark } = useAppTheme();
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={isDark ? darkColors.muted : colors.muted}
        style={[styles.input, isDark ? styles.inputDark : styles.inputDew, inputStyle]}
        {...props}
      />
    </View>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  const { isDark } = useAppTheme();
  return (
    <Card style={styles.stateCard}>
      <View style={[styles.stateIcon, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}><Inbox size={22} color={isDark ? '#94A3B8' : '#475569'} /></View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateMessage}>{message}</Text>
    </Card>
  );
}

export function ErrorState({ onRetry, message }: { onRetry: () => void; message?: string }) {
  const { isDark } = useAppTheme();
  return (
    <Card style={styles.stateCard}>
      <View style={[styles.stateIcon, { backgroundColor: isDark ? 'rgba(198, 40, 40, 0.18)' : colors.redSoft }]}><CircleAlert size={22} color={colors.red} /></View>
      <Text style={styles.stateTitle}>Chưa thể tải nội dung</Text>
      <Text style={styles.stateMessage}>{message || 'Không thể kết nối máy chủ. Vui lòng thử lại.'}</Text>
      <PrimaryButton title="Thử lại" variant="secondary" onPress={onRetry} />
    </Card>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  useAppTheme();
  return (
    <View accessibilityLabel="Đang tải" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={styles.skeletonCard}>
          <View style={styles.skeletonCircle} />
          <View style={styles.skeletonLines}>
            <View style={styles.skeletonLine} />
            <View style={[styles.skeletonLine, styles.skeletonShort]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  const fillColor = pct >= 100 ? '#16A34A' : brandScale[600];
  return (
    <View
      style={styles.progressTrack}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: value }}
      accessibilityLabel={`Tiến độ ${value}%`}
    >
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: fillColor }]} />
    </View>
  );
}

export function ScheduleCard({ item }: { item: ScheduleItem }) {
  useAppTheme();
  return (
    <Card style={styles.scheduleCard}>
      <View style={[styles.scheduleRail, { backgroundColor: item.color }]} />
      <View style={styles.scheduleBody}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardEyebrow}>{item.dateLabel} · {item.time}</Text>
          <StatusBadge label={item.status} />
        </View>
        <Text style={styles.cardTitle}>{item.title}</Text>
        <Text style={styles.bodyMuted}>{item.person}  ·  {item.location}</Text>
      </View>
    </Card>
  );
}

export function AssignmentCard({ item }: { item: Assignment }) {
  const { isDark } = useAppTheme();
  return (
    <Card style={styles.listCard}>
      <View style={styles.assignmentIcon}><Text style={styles.assignmentIconText}>Aa</Text></View>
      <View style={styles.listCardBody}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardEyebrow}>{item.subject}</Text>
          <StatusBadge label={item.status} />
        </View>
        <Text style={styles.cardTitle}>{item.title}</Text>
        <Text style={styles.bodyMuted}>{item.teacher}  ·  {item.deadline}</Text>
      </View>
      <ChevronRight size={18} color={isDark ? darkColors.muted : colors.muted} />
    </Card>
  );
}

export function MenuRow({
  icon,
  title,
  subtitle,
  onPress,
  destructive = false,
  borderless = false,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onPress: () => void;
  destructive?: boolean;
  borderless?: boolean;
}) {
  const { isDark } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.menuRow, borderless && styles.menuRowBorderless]}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
    >
      <View style={styles.menuIcon}>{icon}</View>
      <View style={styles.menuCopy}>
        <Text style={[styles.menuTitle, destructive && { color: colors.red }]}>{title}</Text>
        {subtitle ? <Text style={styles.bodyMuted}>{subtitle}</Text> : null}
      </View>
      <ChevronRight size={18} color={isDark ? darkColors.muted : colors.muted} />
    </Pressable>
  );
}

export const uiStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  body: { color: colors.ink, fontSize: typography.body, lineHeight: 20 },
  muted: { color: colors.muted, fontSize: typography.small, lineHeight: 18 },
});

const styles = createThemedStyles((colors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  safeAreaDew: { backgroundColor: '#F8FAFC' },
  safeAreaDark: { backgroundColor: darkColors.canvas },
  brandingTopBarContainer: { overflow: 'visible', paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, zIndex: 20 },
  brandingTopBarContainerFloating: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30 },
  screenBodyWrap: { flex: 1, position: 'relative' },
  floatingHeaderSpacer: { height: 38 },
  brandingTopBar: { position: 'relative', zIndex: 20, minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs, paddingHorizontal: 12, paddingVertical: 6, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, borderWidth: 0, borderBottomWidth: 1, borderBottomColor: 'rgba(255, 255, 255, 0.92)', backgroundColor: 'rgba(255, 255, 255, 0.16)', shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8, overflow: 'visible' },
  brandingTopBarAndroid: { backgroundColor: 'rgba(255, 255, 255, 0.32)' },
  brandingTopBarCompact: { paddingHorizontal: 10, gap: 4 },
  brandingTopBarStudent: { paddingHorizontal: 12, gap: 6 },
  brandingTopBarDew: { backgroundColor: 'rgba(255, 255, 255, 0.16)', borderBottomColor: 'rgba(255, 255, 255, 0.92)', shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } },
  brandingTopBarDark: { backgroundColor: 'rgba(15, 23, 42, 0.24)', borderBottomColor: 'rgba(255, 255, 255, 0.18)', shadowColor: '#000000', shadowOpacity: 0.45, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } },
  capsuleGlassLayer: { ...StyleSheet.absoluteFill, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, overflow: 'hidden' },
  capsuleGlassSpecular: { position: 'absolute', top: 2, left: 20, right: 20, height: 1.5, borderRadius: 9999, backgroundColor: 'rgba(255, 255, 255, 0.92)' },
  capsuleGlassSpecularDark: { backgroundColor: 'rgba(255, 255, 255, 0.24)' },
  topBarSideLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 6 },
  topBarSideLeftCompact: { gap: 4 },
  topBarSideLeftFit: { flex: undefined, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  brandingHomeCentered: { width: 118, height: 42, flexShrink: 0, alignItems: 'flex-start', justifyContent: 'center', paddingHorizontal: 0, paddingVertical: 0, backgroundColor: 'transparent' },
  brandingHomeCompact: { width: 112, height: 42, paddingHorizontal: 0, paddingVertical: 0 },
  brandingHomeDarkPill: { backgroundColor: fixedColor('#F1F5F9'), borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  brandingLogo: { width: '100%', height: '100%' },
  brandingFallback: { color: colors.brandDark, fontSize: typography.small, fontWeight: '800' },
  topBarMenu: { zIndex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: 44, minWidth: 44, height: 44, paddingHorizontal: 0, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.90)', borderRadius: 9999, backgroundColor: 'rgba(255, 255, 255, 0.62)', boxShadow: 'none' },
  topBarActionDew: { borderRadius: 9999, backgroundColor: 'rgba(255, 255, 255, 0.62)', borderColor: 'rgba(255, 255, 255, 0.90)', boxShadow: 'none' },
  topBarActionDark: { backgroundColor: '#1E293B', borderColor: 'rgba(148, 163, 184, 0.28)', boxShadow: 'none' },
  topBarMenuCompact: { width: 44, height: 44, minWidth: 44, paddingHorizontal: 0 },
  topBarMenuLabel: { color: '#475569', fontSize: 12, fontWeight: '700', lineHeight: 14 },
  topBarAction: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topBarBell: { borderRadius: 20, backgroundColor: '#F1F5F9' },
  topBarBellDark: { backgroundColor: '#1E293B' },
  topBarActionsRow: { zIndex: 1, flexShrink: 0, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  topBarActionsRowStudent: { flex: 1, gap: 8 },
  topBarNeoPressed: { opacity: 0.78 },
  notificationBell: { position: 'relative' },
  notificationUnreadBadge: { position: 'absolute', top: -13, right: -13, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 1.5, borderColor: colors.surface, borderRadius: 9, backgroundColor: colors.brand },
  notificationUnreadBadgeBrand: { backgroundColor: brandScale[600] },
  notificationUnreadBadgeText: { color: '#FFFFFF', fontSize: 10, lineHeight: 13, fontWeight: '800' },
  fill: { flex: 1 },
  screenContent: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 46, paddingHorizontal: spacing.xs, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 14, shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3, overflow: 'hidden' },
  headerAndroid: { backgroundColor: 'rgba(255,255,255,0.92)' },
  headerDark: { backgroundColor: 'rgba(17, 24, 39, 0.92)', borderColor: 'rgba(148, 163, 184, 0.2)', shadowColor: '#000000', shadowOpacity: 0.35 },
  pageTitle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 2, paddingVertical: 4 },
  pageTitleBar: { width: 4, alignSelf: 'stretch', marginVertical: 3, borderRadius: 999, backgroundColor: colors.brand },
  pageTitleText: { color: colors.ink, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4 },
  pageTitleSubtitle: { color: colors.muted, fontSize: typography.small, lineHeight: 17, marginTop: 1 },
  headerCompact: { minHeight: 42, gap: spacing.sm, paddingVertical: 4 },
  headerWithIcon: { minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: 'rgba(255,255,255,0.76)' },
  headerIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandSoft },
  headerText: { flex: 1 },
  headerTextWithIcon: { gap: 2 },
  headerTitle: { color: colors.ink, fontSize: typography.title, fontWeight: '800', letterSpacing: -0.4 },
  headerTitleWithIcon: { fontSize: typography.body, letterSpacing: 0 },
  headerTitleCompact: { fontSize: typography.heading, lineHeight: 20, letterSpacing: -0.2 },
  headerSubtitle: { color: colors.muted, fontSize: typography.small, marginTop: 2 },
  headerSubtitleCompact: { fontSize: typography.caption, lineHeight: 15, marginTop: 1 },
  headerAction: { width: 36, height: 36, borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.78)', alignItems: 'center', justifyContent: 'center', shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  headerActionCompact: { width: 32, height: 32, borderRadius: radius.sm, backgroundColor: colors.brand },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardDew: {
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderColor: 'rgba(255, 255, 255, 0.98)',
    ...dewShadows.card,
  },
  cardDark: {
    borderRadius: 16,
    backgroundColor: '#111827',
    borderColor: 'rgba(148, 163, 184, 0.2)',
    shadowColor: '#000000',
    shadowOpacity: 0.3,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xs },
  sectionTitle: { color: colors.ink, fontSize: typography.heading, fontWeight: '700' },
  sectionAction: { color: colors.brand, fontSize: typography.small, fontWeight: '700' },
  badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center' },
  badgeText: { fontSize: typography.caption, fontWeight: '700' },
  badgeCompact: { minHeight: 20, maxWidth: '100%', paddingHorizontal: 6, paddingVertical: 2 },
  badgeTextCompact: { fontSize: 9, lineHeight: 12, fontWeight: '700' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.brandDark, fontWeight: '800' },
  button: { minHeight: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, backgroundColor: brandScale[600], borderWidth: 1, borderColor: brandScale[600] },
  buttonBrand: { backgroundColor: brandScale[600], borderColor: brandScale[600] },
  buttonSecondary: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1' },
  buttonQuiet: { backgroundColor: 'transparent', borderWidth: 0 },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: typography.body, letterSpacing: 0 },
  buttonTextSecondary: { color: '#334155', fontWeight: '600' },
  pressed: { transform: [{ translateY: 1 }] },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
  },
  searchWrapDew: {
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderColor: '#E2E8F0',
  },
  searchWrapDark: {
    borderRadius: 9999,
    backgroundColor: '#182234',
    borderColor: 'rgba(148, 163, 184, 0.24)',
  },
  searchInput: { flex: 1, color: colors.ink, fontSize: typography.body, paddingVertical: 8 },
  fieldGroup: { gap: 6 },
  fieldLabel: { color: colors.ink, fontSize: typography.small, fontWeight: '700' },
  input: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    color: colors.ink,
    paddingHorizontal: 13,
    fontSize: typography.body,
  },
  inputDew: {
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderColor: '#E2E8F0',
  },
  inputDark: {
    borderRadius: 12,
    backgroundColor: '#182234',
    borderColor: 'rgba(148, 163, 184, 0.24)',
    color: '#F8FAFC',
  },
  stateCard: { alignItems: 'center', paddingVertical: spacing.xxxl },
  stateIcon: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  stateTitle: { color: colors.ink, fontWeight: '700', fontSize: typography.heading, textAlign: 'center' },
  stateMessage: { color: colors.muted, fontSize: typography.small, textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  skeletonCard: { height: 84, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  skeletonCircle: { width: 42, height: 42, borderRadius: radius.pill, backgroundColor: '#EAF0F1' },
  skeletonLines: { flex: 1, gap: spacing.sm },
  skeletonLine: { height: 11, borderRadius: radius.pill, backgroundColor: '#EAF0F1', width: '75%' },
  skeletonShort: { width: '45%', height: 9 },
  progressTrack: { height: 8, backgroundColor: '#E9EFF0', borderRadius: radius.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  scheduleCard: { flexDirection: 'row', padding: 0, overflow: 'hidden', gap: 0 },
  scheduleRail: { width: 5 },
  scheduleBody: { flex: 1, padding: spacing.lg, gap: spacing.sm },
  cardEyebrow: { color: colors.muted, fontSize: typography.caption, fontWeight: '600', flexShrink: 1 },
  cardTitle: { color: colors.ink, fontWeight: '700', fontSize: typography.body, lineHeight: 21 },
  bodyMuted: { color: colors.muted, fontSize: typography.small, lineHeight: 19 },
  listCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  listCardBody: { flex: 1, gap: spacing.xs },
  assignmentIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  assignmentIconText: { fontSize: typography.small, fontWeight: '800', color: colors.brandDark },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderBottomWidth: 1, borderBottomColor: colors.line },
  menuRowBorderless: { borderBottomWidth: 0 },
  menuIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
  menuCopy: { flex: 1, gap: 2 },
  menuTitle: { color: colors.ink, fontSize: typography.body, fontWeight: '600' },
}));
