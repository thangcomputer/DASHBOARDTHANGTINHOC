import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { Volume2 } from 'lucide-react-native';
import { useAuth } from '../../app/AuthContext';
import { getGiaSuTinHoc24hMascotById } from '../../constants/giaSuTinHoc24hMascots';
import { useGiaSuTinHoc24hMascotState } from '../../utils/dewMascotStore';
import { GiaSuTinHoc24hMascotAvatar } from '../dailyPractice/GiaSuTinHoc24hMascotAvatar';
import { useSafeIsFocused } from '../../hooks/useSafeIsFocused';
import {
  cancelMascotSpeech,
  isDewVoiceEnabled,
  speakMascot,
  type DewVoiceLang,
} from '../../utils/dewMascotVoice';
import {
  AUTO_SPOKEN_KEYS,
  ensureSpokenKeysHydrated,
  hasSpokenKeySync,
  markSpokenKeyPersisted,
} from '../../utils/coachSpokenStore';
import {
  hasAnyMobileOverlayOrCheck,
  subscribeMobileOverlays,
} from '../../utils/mobileOverlayGate';

const BUBBLE_FADE_MS = 4700;
const BUBBLE_HIDE_MS = 5000;
const OVERLAY_SETTLE_DELAY_MS = 650;

export function useDewMascotCoach({
  message = '',
  lang = 'vi',
  autoSpeak = false,
  speakKey = '',
  charIntervalMs = 24,
}: {
  message?: string;
  lang?: DewVoiceLang;
  autoSpeak?: boolean;
  speakKey?: string;
  charIntervalMs?: number;
} = {}) {
  const { user } = useAuth();
  const cleanMsg = String(message || '').trim();
  const userScope = String(user?.id || user?.phone || 'guest');
  const persistKey = `${userScope}:${String(speakKey || 'coach').trim() || 'coach'}`;
  const suppressFirstLogin = autoSpeak && Boolean(user?.isFirstLoginSession === true || user?.isFirstLogin === true);

  const [overlaysCleared, setOverlaysCleared] = useState(() => (
    !autoSpeak || suppressFirstLogin || !hasAnyMobileOverlayOrCheck()
  ));
  const [manualOpen, setManualOpen] = useState(false);
  const canAutoPresent = manualOpen || (!suppressFirstLogin && (!autoSpeak || overlaysCleared));

  const [visibleLen, setVisibleLen] = useState(() => (
    cleanMsg && canAutoPresent && hasSpokenKeySync(persistKey) ? cleanMsg.length : 0
  ));
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isBubbleVisible, setIsBubbleVisible] = useState(() => Boolean(cleanMsg && canAutoPresent));
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [bubbleCycle, setBubbleCycle] = useState(0);
  const [typewriterRun, setTypewriterRun] = useState(0);
  const speakingOwnedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (speakingOwnedRef.current) {
        speakingOwnedRef.current = false;
        cancelMascotSpeech();
      }
    };
  }, []);

  // Chờ tất cả splash, popup, modal & kiểm tra đầu phiên đóng hoàn toàn rồi mới cho chào
  useEffect(() => {
    if (!autoSpeak || suppressFirstLogin) {
      setOverlaysCleared(!suppressFirstLogin);
      return undefined;
    }
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const evaluate = () => {
      if (hasAnyMobileOverlayOrCheck()) {
        if (settleTimer) {
          clearTimeout(settleTimer);
          settleTimer = null;
        }
        setOverlaysCleared(false);
        if (speakingOwnedRef.current) {
          speakingOwnedRef.current = false;
          cancelMascotSpeech();
          if (mountedRef.current) setIsSpeaking(false);
        }
        return;
      }
      if (settleTimer) return;
      settleTimer = setTimeout(() => {
        settleTimer = null;
        if (mountedRef.current && !hasAnyMobileOverlayOrCheck()) {
          setOverlaysCleared(true);
        }
      }, OVERLAY_SETTLE_DELAY_MS);
    };
    evaluate();
    const unsubscribe = subscribeMobileOverlays(evaluate);
    return () => {
      unsubscribe();
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, [autoSpeak, suppressFirstLogin, persistKey]);

  // Mở bong bóng mỗi khi được phép hiển thị hoặc vừa đổi chặng / đổi câu thoại
  useEffect(() => {
    if (!cleanMsg || !canAutoPresent) {
      setIsBubbleVisible(false);
      setIsFadingOut(false);
      return;
    }
    setIsBubbleVisible(true);
    setIsFadingOut(false);
    setBubbleCycle((c) => c + 1);
  }, [cleanMsg, persistKey, canAutoPresent]);

  // Bộ đếm tự ẩn tối đa 5 giây khi bong bóng đang hiện
  useEffect(() => {
    if (!isBubbleVisible || !cleanMsg || !canAutoPresent) return undefined;
    setIsFadingOut(false);
    const fadeTimer = setTimeout(() => {
      if (mountedRef.current) setIsFadingOut(true);
    }, BUBBLE_FADE_MS);
    const hideTimer = setTimeout(() => {
      if (!mountedRef.current) return;
      setIsBubbleVisible(false);
      setIsFadingOut(false);
    }, BUBBLE_HIDE_MS);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [isBubbleVisible, cleanMsg, bubbleCycle, canAutoPresent]);

  useEffect(() => {
    if (!cleanMsg || !canAutoPresent) {
      setVisibleLen(0);
      return undefined;
    }
    if (typewriterRun === 0 && hasSpokenKeySync(persistKey)) {
      setVisibleLen(cleanMsg.length);
      return undefined;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    void ensureSpokenKeysHydrated().then(() => {
      if (cancelled || !mountedRef.current) return;
      if (typewriterRun === 0 && AUTO_SPOKEN_KEYS.has(persistKey)) {
        setVisibleLen(cleanMsg.length);
        return;
      }
      setVisibleLen(1);
      let idx = 1;
      timer = setInterval(() => {
        idx += 1;
        if (idx >= cleanMsg.length) {
          setVisibleLen(cleanMsg.length);
          if (timer) clearInterval(timer);
        } else {
          setVisibleLen(idx);
        }
      }, charIntervalMs);
    });
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [cleanMsg, charIntervalMs, persistKey, typewriterRun, canAutoPresent]);

  const speakNow = useCallback((force = true, options?: { replayTypewriter?: boolean }) => {
    if (!cleanMsg) return;
    setManualOpen(true);
    setIsBubbleVisible(true);
    setIsFadingOut(false);
    setBubbleCycle((c) => c + 1);
    if (options?.replayTypewriter) {
      setTypewriterRun((r) => r + 1);
    } else {
      setVisibleLen(cleanMsg.length);
    }
    speakingOwnedRef.current = true;
    setIsSpeaking(true);
    const started = speakMascot(cleanMsg, {
      lang,
      force,
      onEnd: () => {
        speakingOwnedRef.current = false;
        if (mountedRef.current) setIsSpeaking(false);
      },
    });
    if (!started) {
      speakingOwnedRef.current = false;
      setIsSpeaking(false);
    }
  }, [cleanMsg, lang]);

  const summonCoach = useCallback(() => {
    speakNow(true, { replayTypewriter: true });
  }, [speakNow]);

  useEffect(() => {
    if (!autoSpeak || !cleanMsg || suppressFirstLogin || !overlaysCleared) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    void ensureSpokenKeysHydrated().then(() => {
      if (cancelled || !mountedRef.current) return;
      if (hasAnyMobileOverlayOrCheck()) return;
      if (AUTO_SPOKEN_KEYS.has(persistKey)) return;

      timer = setTimeout(() => {
        if (cancelled || !mountedRef.current) return;
        if (hasAnyMobileOverlayOrCheck()) return;
        if (AUTO_SPOKEN_KEYS.has(persistKey)) return;
        markSpokenKeyPersisted(persistKey);
        if (!isDewVoiceEnabled()) return;
        speakingOwnedRef.current = true;
        setIsSpeaking(true);
        const started = speakMascot(cleanMsg, {
          lang,
          force: false,
          onEnd: () => {
            speakingOwnedRef.current = false;
            if (mountedRef.current) setIsSpeaking(false);
          },
        });
        if (!started) {
          speakingOwnedRef.current = false;
          setIsSpeaking(false);
        }
      }, 260);
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [autoSpeak, cleanMsg, lang, persistKey, suppressFirstLogin, overlaysCleared]);

  const isTyping = cleanMsg.length > 0 && visibleLen < cleanMsg.length;
  const typedText = cleanMsg.slice(0, visibleLen);
  const isTalking = isTyping || isSpeaking;

  const revealOrReplay = useCallback(() => {
    if (isTyping) {
      setVisibleLen(cleanMsg.length);
      setIsFadingOut(false);
      setBubbleCycle((c) => c + 1);
      return;
    }
    speakNow(true);
  }, [cleanMsg.length, isTyping, speakNow]);

  return {
    fullText: cleanMsg,
    typedText,
    isTyping,
    isSpeaking,
    isTalking,
    isBubbleVisible,
    isFadingOut,
    speakNow,
    summonCoach,
    revealOrReplay,
  };
}

export function DewMascotCoachAvatar({
  size = 80,
  mascotId,
  userId,
  isTalking = false,
  framed = false,
  onPress,
  style,
}: {
  size?: number;
  mascotId?: string;
  userId?: string;
  isTalking?: boolean;
  framed?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { equippedMascotId } = useGiaSuTinHoc24hMascotState(userId);
  const resolved = getGiaSuTinHoc24hMascotById(mascotId !== undefined ? mascotId : equippedMascotId);
  const mouth = resolved.mouth || { cx: 49.8, cy: 63.9, w: 10.2, h: 6.2, skin: '#B0E038' };
  const rawMaskId = useId();
  const maskGradId = `dewMouthMask_${rawMaskId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isFocused = useSafeIsFocused();
  const bounceAnim = useRef(new Animated.Value(0)).current;
  const mouthAnim = useRef(new Animated.Value(0.38)).current;

  useEffect(() => {
    if (!isFocused) {
      bounceAnim.setValue(0);
      return undefined;
    }
    const useNative = Platform.OS !== 'web';
    const bounceLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceAnim, {
          toValue: isTalking ? -5 : -3.5,
          duration: isTalking ? 260 : 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.timing(bounceAnim, {
          toValue: 0,
          duration: isTalking ? 280 : 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
      ]),
    );
    bounceLoop.start();
    return () => bounceLoop.stop();
  }, [bounceAnim, isFocused, isTalking]);

  useEffect(() => {
    if (!isFocused || !isTalking) {
      mouthAnim.setValue(0.38);
      return undefined;
    }
    const useNative = Platform.OS !== 'web';
    const mouthLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(mouthAnim, {
          toValue: 1.04,
          duration: 110,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.timing(mouthAnim, {
          toValue: 0.66,
          duration: 90,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.timing(mouthAnim, {
          toValue: 0.38,
          duration: 90,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
      ]),
    );
    mouthLoop.start();
    return () => mouthLoop.stop();
  }, [isFocused, isTalking, mouthAnim]);

  const mouthWidth = Math.max(4, size * (mouth.w / 100));
  const mouthHeight = Math.max(3, size * (mouth.h / 100));
  const mouthCenterX = size * (mouth.cx / 100);
  const mouthCenterY = size * (mouth.cy / 100);
  const mouthLeft = mouthCenterX - mouthWidth / 2;
  const mouthTop = mouthCenterY - mouthHeight / 2;
  const maskWidth = mouthWidth * 1.56;
  const maskHeight = mouthHeight * 1.56;

  const inner = (
    <Animated.View
      style={[
        styles.avatarWrap,
        { width: size, height: size, transform: [{ translateY: bounceAnim }] },
        style,
      ]}
    >
      <GiaSuTinHoc24hMascotAvatar size={size} mascotId={mascotId} userId={userId} framed={framed} />
      {isTalking ? (
        <>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: mouthCenterX - maskWidth / 2,
              top: mouthCenterY - maskHeight / 2,
              width: maskWidth,
              height: maskHeight,
            }}
          >
            <Svg width={maskWidth} height={maskHeight} viewBox="0 0 100 100">
              <Defs>
                <RadialGradient id={maskGradId} cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0%" stopColor={mouth.skin} stopOpacity="1" />
                  <Stop offset="56%" stopColor={mouth.skin} stopOpacity="0.98" />
                  <Stop offset="100%" stopColor={mouth.skin} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Ellipse cx="50" cy="50" rx="50" ry="50" fill={`url(#${maskGradId})`} />
            </Svg>
          </View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.mouthOverlay,
              {
                width: mouthWidth,
                height: mouthHeight,
                borderTopLeftRadius: mouthHeight * 0.28,
                borderTopRightRadius: mouthHeight * 0.28,
                borderBottomLeftRadius: mouthHeight * 0.62,
                borderBottomRightRadius: mouthHeight * 0.62,
                top: mouthTop,
                left: mouthLeft,
                transform: [{ scaleY: mouthAnim }],
              },
            ]}
          >
            <View style={styles.mouthTongue} />
          </Animated.View>
        </>
      ) : null}
    </Animated.View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Nghe Hạt Nước nói lại">
        {inner}
      </Pressable>
    );
  }
  return inner;
}

export function DewMascotCoachBubble({
  text = '',
  isTyping = false,
  isSpeaking = false,
  isVisible = true,
  isFadingOut = false,
  floating = false,
  anchorWidth = 76,
  tone = 'light',
  tail = 'right',
  compact = false,
  onSpeak,
  onPress,
  style,
}: {
  text?: string;
  isTyping?: boolean;
  isSpeaking?: boolean;
  isVisible?: boolean;
  isFadingOut?: boolean;
  floating?: boolean;
  anchorWidth?: number;
  tone?: 'light' | 'banner';
  tail?: 'right' | 'top-right' | 'none';
  compact?: boolean;
  onSpeak?: () => void;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const fadeAnim = useRef(new Animated.Value(isFadingOut ? 0 : 1)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: isFadingOut ? 0 : 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [fadeAnim, isFadingOut]);

  if (!text || !isVisible) return null;

  if (floating) {
    const bubbleWidth = screenWidth >= 640 ? 235 : 205;
    return (
      <Animated.View
        pointerEvents={isFadingOut ? 'none' : 'auto'}
        style={[
          styles.floatingWrap,
          {
            right: anchorWidth + 10,
            width: bubbleWidth,
            opacity: fadeAnim,
            transform: [
              { translateY: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] }) },
              { scale: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
            ],
          },
          style,
        ]}
      >
        <Pressable
          onPress={onPress || onSpeak}
          style={styles.floatingBubble}
        >
          <View pointerEvents="none" style={styles.floatingTailRight} />
          <Text style={styles.floatingBubbleText}>
            {text}
            {isTyping ? <Text style={styles.cursorLight}>|</Text> : null}
          </Text>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onSpeak?.();
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Nghe Hạt Nước nói"
            style={[styles.floatingSpeakerBtn, isSpeaking && styles.floatingSpeakerBtnActive]}
          >
            <Volume2 size={12} color="#FFFFFF" />
          </Pressable>
        </Pressable>
      </Animated.View>
    );
  }

  const isBanner = tone === 'banner';

  return (
    <Animated.View
      pointerEvents={isFadingOut ? 'none' : 'auto'}
      style={[
        {
          opacity: fadeAnim,
          transform: [
            { translateY: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] }) },
            { scale: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
          ],
        },
        style,
      ]}
    >
      <Pressable
        onPress={onPress || onSpeak}
        style={[
          styles.bubble,
          compact && styles.bubbleCompact,
          isBanner ? styles.bubbleBanner : styles.bubbleLight,
        ]}
      >
        {tail === 'right' ? (
          <View
            pointerEvents="none"
            style={[
              styles.tailRight,
              isBanner ? styles.tailBanner : styles.tailLight,
            ]}
          />
        ) : tail === 'top-right' ? (
          <View
            pointerEvents="none"
            style={[
              styles.tailTopRight,
              isBanner ? styles.tailBanner : styles.tailLight,
            ]}
          />
        ) : null}

        <Text
          style={[
            styles.bubbleText,
            compact && styles.bubbleTextCompact,
            isBanner ? styles.bubbleTextBanner : styles.bubbleTextLight,
          ]}
        >
          {text}
          {isTyping ? (
            <Text style={isBanner ? styles.cursorBanner : styles.cursorLight}>|</Text>
          ) : null}
        </Text>

        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onSpeak?.();
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Nghe Hạt Nước nói"
          style={[
            styles.speakerBtn,
            isBanner ? styles.speakerBtnBanner : styles.speakerBtnLight,
            isSpeaking && (isBanner ? styles.speakerBtnBannerActive : styles.speakerBtnLightActive),
          ]}
        >
          <Volume2 size={14} color={isBanner ? '#FFFFFF' : '#16A34A'} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

export function DewMascotCoach({
  message = '',
  lang = 'vi',
  autoSpeak = false,
  speakKey = '',
  tone = 'light',
  tail = 'right',
  floating = true,
  mascotSize = 80,
  userId,
  framed = false,
  compact = false,
  style,
  bubbleStyle,
}: {
  message?: string;
  lang?: DewVoiceLang;
  autoSpeak?: boolean;
  speakKey?: string;
  tone?: 'light' | 'banner';
  tail?: 'right' | 'top-right' | 'none';
  floating?: boolean;
  mascotSize?: number;
  userId?: string;
  framed?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  bubbleStyle?: StyleProp<ViewStyle>;
}) {
  const coach = useDewMascotCoach({ message, lang, autoSpeak, speakKey });

  return (
    <View style={[styles.row, floating && styles.rowFloating, style]}>
      <DewMascotCoachBubble
        text={coach.typedText}
        isTyping={coach.isTyping}
        isSpeaking={coach.isSpeaking}
        isVisible={coach.isBubbleVisible}
        isFadingOut={coach.isFadingOut}
        floating={floating}
        anchorWidth={mascotSize}
        tone={tone}
        tail={tail}
        compact={compact}
        onSpeak={() => coach.speakNow(true)}
        onPress={coach.revealOrReplay}
        style={[!floating && styles.bubbleFlex, bubbleStyle]}
      />
      <DewMascotCoachAvatar
        size={mascotSize}
        userId={userId}
        isTalking={coach.isTalking}
        framed={framed}
        onPress={coach.summonCoach}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowFloating: {
    position: 'relative',
    zIndex: 30,
    gap: 0,
  },
  floatingWrap: {
    position: 'absolute',
    top: 0,
    zIndex: 30,
    elevation: 10,
  },
  floatingBubble: {
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    paddingLeft: 12,
    paddingRight: 34,
    paddingVertical: 8,
    ...(Platform.OS === 'web'
      ? {
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        boxShadow: '0 10px 28px rgba(15, 23, 42, 0.14)',
      }
      : {
        shadowColor: '#0F172A',
        shadowOpacity: 0.14,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
      }),
  },
  floatingTailRight: {
    position: 'absolute',
    right: -5,
    top: 18,
    width: 11,
    height: 11,
    transform: [{ rotate: '45deg' }],
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderColor: '#FFFFFF',
  },
  floatingBubbleText: {
    color: '#1E293B',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16.5,
  },
  floatingSpeakerBtn: {
    position: 'absolute',
    right: 7,
    top: 7,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingSpeakerBtnActive: {
    backgroundColor: '#15803D',
  },
  avatarWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mouthOverlay: {
    position: 'absolute',
    backgroundColor: '#5C1010',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  mouthTongue: {
    width: '68%',
    height: '52%',
    marginBottom: -1,
    borderTopLeftRadius: 99,
    borderTopRightRadius: 99,
    backgroundColor: '#FB7185',
  },
  bubble: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
  },
  bubbleFlex: {
    flex: 1,
    minWidth: 0,
  },
  bubbleCompact: {
    paddingHorizontal: 11,
    paddingVertical: 7.5,
  },
  bubbleLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderColor: '#BBF7D0',
    shadowColor: '#16A34A',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  bubbleBanner: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderColor: 'rgba(255, 255, 255, 0.42)',
  },
  tailRight: {
    position: 'absolute',
    right: -5,
    top: '50%',
    marginTop: -5,
    width: 10,
    height: 10,
    transform: [{ rotate: '45deg' }],
    borderTopWidth: 1,
    borderRightWidth: 1,
  },
  tailTopRight: {
    position: 'absolute',
    top: -5,
    right: 26,
    width: 10,
    height: 10,
    transform: [{ rotate: '45deg' }],
    borderTopWidth: 1,
    borderLeftWidth: 1,
  },
  tailLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: '#BBF7D0',
  },
  tailBanner: {
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    borderColor: 'rgba(255, 255, 255, 0.42)',
  },
  bubbleText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  bubbleTextCompact: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  bubbleTextLight: {
    color: '#1E293B',
  },
  bubbleTextBanner: {
    color: '#FFFFFF',
  },
  cursorLight: {
    color: '#16A34A',
    fontWeight: '900',
  },
  cursorBanner: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  speakerBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  speakerBtnLight: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  speakerBtnLightActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#22C55E',
  },
  speakerBtnBanner: {
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    borderColor: 'rgba(255, 255, 255, 0.42)',
  },
  speakerBtnBannerActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
    borderColor: '#FFFFFF',
  },
});

export default DewMascotCoach;
