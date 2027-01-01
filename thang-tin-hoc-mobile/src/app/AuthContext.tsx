import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter, Platform } from 'react-native';
import { authService } from '../services/mockService';
import { clearMobileSession, getMobileApiTokens, mobileApiRequest, refreshMobileSessionTokens, saveMobileSession } from '../services/apiClient';
import { connect as connectSocket, disconnect as disconnectSocket, SOCKET_EVENTS } from '../services/socketService';
import {
  ensureMobilePushPermissionOnSignIn,
  registerMobilePushNotifications,
  unregisterMobilePushNotifications,
} from '../services/mobilePushNotifications';
import { subscribeToMobileSoundPreference } from '../services/soundPreferences';
import { DEW_NOTIF_SOUND_CHANGED_EVENT } from '../utils/dewNotificationSounds';
import { clearLastActive, pinUserKey } from '../services/pinLock';
import { authenticateWithBiometrics, clearBiometricCredential, saveBiometricCredential } from '../services/biometricAuth';
import { subscriptionApi, type StudentSubscription, type SubscriptionOverview } from '../services/subscriptionApi';
import type { DemoUser, UserRole } from '../types';
import { themeState } from '../theme/tokens';
import { isFreePortalMenu } from '../utils/freePortalHelper';
import { clearConversationDrafts } from '../utils/conversationDrafts';
import { resetCoachSpokenSession } from '../utils/coachSpokenStore';

type AuthContextValue = {
  user: DemoUser | null;
  isRestoringSession: boolean;
  isSigningIn: boolean;
  authError: string;
  /** Gói tài khoản HV (null với GV / chưa tải). Hết hạn → RootNavigator chỉ hiện màn gia hạn. */
  subscription: SubscriptionOverview | null;
  refreshSubscription: () => Promise<void>;
  refreshUser: () => Promise<void>;
  signIn: (role: UserRole, phone: string, password: string, options?: { saveBiometric?: boolean; force?: boolean }) => Promise<void>;
  signInWithBiometrics: () => Promise<void>;
  verifyForgotPasswordOtp: (role: UserRole, identifier: string, otp: string) => Promise<void>;
  markPasswordChanged: () => Promise<void>;
  updateAvatar: (avatar: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<DemoUser | null>(null);
  // Học viên theo khóa → tone đỏ; đặt cờ trước khi các màn hình con render.
  themeState.brand = Boolean(user && user.role === 'student' && !isFreePortalMenu(user));
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [subscription, setSubscription] = useState<SubscriptionOverview | null>(null);
  const userRef = useRef<DemoUser | null>(null);
  userRef.current = user;
  const lastSubRefreshAtRef = useRef(0);
  const lastUserRefreshAtRef = useRef(0);

  const refreshSubscription = useMemo(() => async () => {
    const current = userRef.current;
    if (!current || current.role !== 'student' || current.previewMode) {
      setSubscription(null);
      return;
    }
    try {
      lastSubRefreshAtRef.current = Date.now();
      const overview = await subscriptionApi.overview();
      setSubscription(overview);
      const subOwned = overview?.subscription?.hasOwnedClass === true || overview?.subscription?.state === 'course';
      const latestUser = userRef.current;
      if (subOwned && latestUser && latestUser.role === 'student' && latestUser.hasOwnedClass !== true) {
        const updatedUser: DemoUser = {
          ...latestUser,
          hasOwnedClass: true,
          subscription: overview.subscription,
        };
        userRef.current = updatedUser;
        setUser(updatedUser);
        const tokens = getMobileApiTokens();
        if (tokens) {
          await saveMobileSession({ user: updatedUser, tokens }).catch(() => { });
        }
      }
    } catch {
      // Lỗi mạng: giữ trạng thái cũ.
    }
  }, []);

  useEffect(() => {
    void refreshSubscription();
    if (!user || user.role !== 'student' || user.previewMode) return undefined;
    const expired = DeviceEventEmitter.addListener('mobile:subscription-expired', () => { void refreshSubscription(); });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastSubRefreshAtRef.current >= 15_000) {
        void refreshSubscription();
      }
    });
    return () => {
      expired.remove();
      appState.remove();
    };
  }, [user?.id, user?.role, user?.previewMode, refreshSubscription]);

  const refreshUser = useMemo(() => async () => {
    const sessionUser = userRef.current;
    if (!sessionUser || sessionUser.previewMode) return;
    try {
      lastUserRefreshAtRef.current = Date.now();
      const me = await mobileApiRequest<{
        data?: {
          name?: string;
          email?: string;
          status?: string;
          learningAccess?: boolean;
          freePortal?: boolean;
          freeUnlocked?: boolean;
          hasRealCourseEnrollment?: boolean;
          hasOwnedClass?: boolean;
          accountType?: string;
          aiPlan?: DemoUser['aiPlan'];
          needsFreeSurvey?: boolean;
          isFirstLogin?: boolean;
          mustChangePassword?: boolean;
          course?: string;
          avatar?: string;
        };
      }>('/auth/me');
      const status = String(me.data?.status || '').toLowerCase();
      const reason = sessionUser.role === 'student' && me.data?.learningAccess === false
        ? 'Bạn không còn khóa học đang học (đã hủy/hoàn phí). Vui lòng đăng ký và thanh toán khóa mới để đăng nhập lại.'
        : sessionUser.role === 'teacher' && ['pending', 'locked'].includes(status)
          ? 'Tài khoản giảng viên chưa được duyệt. Vui lòng hoàn thành bài kiểm tra đầu vào trên máy tính.'
          : '';
      if (reason) {
        await unregisterMobilePushNotifications().catch(() => { });
        await authService.signOut().catch(() => { });
        await clearLastActive(pinUserKey(sessionUser)).catch(() => { });
        disconnectSocket();
        setUser(null);
        setAuthError(reason);
        return;
      }
      if (me.data) {
        const nextName = typeof me.data.name === 'string' && me.data.name.trim()
          ? me.data.name.trim()
          : sessionUser.name;
        const nextEmail = typeof me.data.email === 'string' && me.data.email.trim()
          ? me.data.email.trim()
          : sessionUser.email;
        const nextAvatar = typeof me.data.avatar === 'string' && me.data.avatar
          ? me.data.avatar
          : sessionUser.avatar;
        const nextMustChangePassword = me.data.mustChangePassword === true;
        const nextIsFirstLogin = me.data.isFirstLogin === true;
        const nextFreePortal = sessionUser.role === 'student' ? me.data.freePortal === true : sessionUser.freePortal;
        const nextFreeUnlocked = sessionUser.role === 'student' ? me.data.freeUnlocked === true : sessionUser.freeUnlocked;
        const nextHasRealCourseEnrollment = sessionUser.role === 'student' && typeof me.data.hasRealCourseEnrollment === 'boolean'
          ? me.data.hasRealCourseEnrollment
          : sessionUser.hasRealCourseEnrollment;
        const nextHasOwnedClass = sessionUser.role === 'student' && typeof me.data.hasOwnedClass === 'boolean'
          ? me.data.hasOwnedClass
          : sessionUser.hasOwnedClass;
        const nextAccountType = sessionUser.role === 'student'
          ? (me.data.accountType || (nextFreePortal ? 'dewskill' : sessionUser.accountType))
          : sessionUser.accountType;
        const nextAiPlan = sessionUser.role === 'student' && me.data.aiPlan !== undefined
          ? me.data.aiPlan
          : sessionUser.aiPlan;
        const nextNeedsFreeSurvey = sessionUser.role === 'student' ? me.data.needsFreeSurvey === true : sessionUser.needsFreeSurvey;
        const nextCourse = sessionUser.role === 'student' && typeof me.data.course === 'string' && me.data.course
          ? me.data.course
          : sessionUser.course;
        if (
          sessionUser.name !== nextName
          || sessionUser.email !== nextEmail
          || sessionUser.avatar !== nextAvatar
          || Boolean(sessionUser.mustChangePassword) !== nextMustChangePassword
          || Boolean(sessionUser.isFirstLogin) !== nextIsFirstLogin
          || sessionUser.freePortal !== nextFreePortal
          || sessionUser.freeUnlocked !== nextFreeUnlocked
          || sessionUser.hasRealCourseEnrollment !== nextHasRealCourseEnrollment
          || sessionUser.hasOwnedClass !== nextHasOwnedClass
          || sessionUser.accountType !== nextAccountType
          || JSON.stringify(sessionUser.aiPlan || null) !== JSON.stringify(nextAiPlan || null)
          || sessionUser.needsFreeSurvey !== nextNeedsFreeSurvey
          || sessionUser.course !== nextCourse
        ) {
          const updatedUser: DemoUser = {
            ...sessionUser,
            name: nextName,
            email: nextEmail,
            avatar: nextAvatar,
            mustChangePassword: nextMustChangePassword,
            isFirstLogin: nextIsFirstLogin,
            freePortal: nextFreePortal,
            freeUnlocked: nextFreeUnlocked,
            hasRealCourseEnrollment: nextHasRealCourseEnrollment,
            hasOwnedClass: nextHasOwnedClass,
            accountType: nextAccountType,
            aiPlan: nextAiPlan,
            needsFreeSurvey: nextNeedsFreeSurvey,
            course: nextCourse,
          };
          userRef.current = updatedUser;
          const tokens = getMobileApiTokens();
          if (tokens) {
            await saveMobileSession({ user: updatedUser, tokens }).catch(() => { });
          }
          setUser(updatedUser);
        }
      }
    } catch {
      // Lỗi mạng bỏ qua; phiên hết hạn đã được apiClient phát sự kiện mobile:session-expired.
    }
  }, []);

  useEffect(() => {
    const current = userRef.current;
    if (!current || current.previewMode) return undefined;
    void refreshUser();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastUserRefreshAtRef.current >= 15_000) {
        void refreshUser();
      }
    });
    const applyRealtimeSubscriptionState = (
      unlocked: boolean | undefined,
      payload?: { studentId?: string; subscription?: StudentSubscription | null; freeUnlocked?: boolean },
    ) => {
      const activeUser = userRef.current;
      if (!activeUser) return;
      if (payload?.studentId && String(payload.studentId) !== String(activeUser.id || activeUser._id || '')) return;

      const resolvedUnlocked = typeof payload?.freeUnlocked === 'boolean' ? payload.freeUnlocked : unlocked;
      if (activeUser.role === 'student' && typeof resolvedUnlocked === 'boolean' && activeUser.freeUnlocked !== resolvedUnlocked) {
        const nextUser: DemoUser = { ...activeUser, freeUnlocked: resolvedUnlocked };
        userRef.current = nextUser;
        setUser(nextUser);
        const tokens = getMobileApiTokens();
        if (tokens) {
          void saveMobileSession({ user: nextUser, tokens }).catch(() => { });
        }
      }
      if (payload?.subscription) {
        setSubscription((prev) => ({
          plans: prev?.plans || [],
          history: prev?.history || [],
          subscription: payload.subscription as StudentSubscription,
        }));
      }
      void refreshUser();
      void refreshSubscription();
    };

    const freeUnlockedListener = DeviceEventEmitter.addListener('mobile:free-portal-unlocked', (payload) => {
      applyRealtimeSubscriptionState(true, payload);
    });
    const socketUnlockedListener = DeviceEventEmitter.addListener(SOCKET_EVENTS.FREE_PORTAL_UNLOCKED, (payload) => {
      applyRealtimeSubscriptionState(true, payload);
    });
    const socketLockedListener = DeviceEventEmitter.addListener(SOCKET_EVENTS.FREE_PORTAL_LOCKED, (payload) => {
      applyRealtimeSubscriptionState(false, payload);
    });
    const socketSubUpdatedListener = DeviceEventEmitter.addListener(SOCKET_EVENTS.SUBSCRIPTION_UPDATED, (payload) => {
      applyRealtimeSubscriptionState(payload?.freeUnlocked, payload);
    });
    const socketAiPaidListener = DeviceEventEmitter.addListener(SOCKET_EVENTS.AI_PACKAGE_PAID, (payload?: { aiPlan?: DemoUser['aiPlan'] }) => {
      if (payload?.aiPlan && userRef.current) {
        const nextUser: DemoUser = { ...userRef.current, aiPlan: payload.aiPlan };
        userRef.current = nextUser;
        setUser(nextUser);
      }
      void refreshUser();
      void refreshSubscription();
    });
    const socketDewClassPaidListener = DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_PAID, () => {
      applyRealtimeSubscriptionState(true, { freeUnlocked: true });
    });
    const socketDewClassExpiredListener = DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_EXPIRED, () => {
      void refreshUser();
      void refreshSubscription();
    });
    const profileUpdatedListener = DeviceEventEmitter.addListener(
      'mobile:user-profile-updated',
      (payload?: { name?: string; email?: string; zalo?: string; address?: string }) => {
        const activeUser = userRef.current;
        if (!activeUser || !payload) return;
        const nextName = typeof payload.name === 'string' && payload.name.trim()
          ? payload.name.trim()
          : activeUser.name;
        const nextUser: DemoUser = {
          ...activeUser,
          name: nextName,
          ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
          ...(typeof payload.zalo === 'string' ? { zalo: payload.zalo } : {}),
          ...(typeof payload.address === 'string' ? { address: payload.address } : {}),
        };
        userRef.current = nextUser;
        setUser(nextUser);
        const tokens = getMobileApiTokens();
        if (tokens) {
          void saveMobileSession({ user: nextUser, tokens }).catch(() => { });
        }
      },
    );
    return () => {
      subscription.remove();
      freeUnlockedListener.remove();
      socketUnlockedListener.remove();
      socketLockedListener.remove();
      socketSubUpdatedListener.remove();
      socketAiPaidListener.remove();
      socketDewClassPaidListener.remove();
      socketDewClassExpiredListener.remove();
      profileUpdatedListener.remove();
    };
  }, [user?.id, user?.role, user?.previewMode, refreshUser, refreshSubscription]);

  useEffect(() => {
    const connectAuthenticatedSocket = () => {
      if (!user || user.previewMode) {
        disconnectSocket();
        return;
      }
      const token = getMobileApiTokens()?.accessToken;
      if (token) connectSocket(token, user.id, user.role);
    };
    connectAuthenticatedSocket();
    const tokenSubscription = DeviceEventEmitter.addListener('mobile:tokens-updated', connectAuthenticatedSocket);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') connectAuthenticatedSocket();
    });
    return () => {
      tokenSubscription.remove();
      appStateSubscription.remove();
      disconnectSocket();
    };
  }, [user?.id, user?.role, user?.previewMode]);

  useEffect(() => {
    if (!user || user.previewMode) return undefined;
    void ensureMobilePushPermissionOnSignIn(user.id).catch((error: unknown) => {
      console.warn('Không thể đồng bộ đăng ký thông báo đẩy cho thiết bị.', error);
    });
    const resyncPush = () => {
      void registerMobilePushNotifications().catch((error: unknown) => {
        console.warn('Không thể đồng bộ đăng ký thông báo đẩy cho thiết bị.', error);
      });
    };
    const unsubscribe = subscribeToMobileSoundPreference(resyncPush);
    const notifSound = DeviceEventEmitter.addListener(DEW_NOTIF_SOUND_CHANGED_EVENT, resyncPush);
    return () => {
      unsubscribe();
      notifSound.remove();
    };
  }, [user?.id, user?.role, user?.previewMode]);

  useEffect(() => {
    let active = true;
    let sessionReplaced = false;
    const subscription = DeviceEventEmitter.addListener('mobile:session-expired', () => {
      clearConversationDrafts();
      disconnectSocket();
      setUser(null);
      setAuthError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    });
    const replacedSubscription = DeviceEventEmitter.addListener(
      'mobile:session-replaced',
      async (event?: { token?: string }) => {
        const currentAccess = getMobileApiTokens()?.accessToken;
        if (event?.token && currentAccess && currentAccess !== event.token) return;
        sessionReplaced = true;
        try {
          await clearMobileSession();
        } catch (error) {
          setAuthError(error instanceof Error ? error.message : 'Không thể xóa phiên đăng nhập đã bị thay thế.');
        }
        clearConversationDrafts();
        disconnectSocket();
        setUser(null);
        setAuthError('Tài khoản đã đăng nhập trên thiết bị khác. Vui lòng đăng nhập lại.');
      },
    );
    let lastSocketRefreshAt = 0;
    const refreshNeededSubscription = DeviceEventEmitter.addListener(
      'mobile:token-refresh-needed',
      () => {
        const now = Date.now();
        if (now - lastSocketRefreshAt < 5000) return;
        lastSocketRefreshAt = now;
        void refreshMobileSessionTokens().catch(() => { });
      },
    );
    authService.restore()
      .then((session) => {
        if (active && !sessionReplaced && session) setUser(session.user);
      })
      .catch((error: unknown) => {
        if (active && !sessionReplaced) setAuthError(error instanceof Error ? error.message : 'Không thể khôi phục phiên đăng nhập.');
      })
      .finally(() => {
        if (active) setIsRestoringSession(false);
      });
    return () => {
      active = false;
      subscription.remove();
      replacedSubscription.remove();
      refreshNeededSubscription.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isRestoringSession,
    isSigningIn,
    authError,
    subscription,
    refreshSubscription,
    refreshUser,
    async signIn(role, phone, password, options) {
      setIsSigningIn(true);
      setAuthError('');
      try {
        const session = await authService.signIn(role, phone, password, { force: options?.force === true });
        if (options?.saveBiometric) {
          await saveBiometricCredential({
            role,
            contact: phone,
            password,
            displayName: session.user.name,
          });
        }
        setUser(session.user);
      } finally {
        setIsSigningIn(false);
      }
    },
    async signInWithBiometrics() {
      setIsSigningIn(true);
      setAuthError('');
      try {
        const auth = await authenticateWithBiometrics();
        if (!auth.ok || !auth.credential) {
          throw new Error(auth.error || 'Không thể đăng nhập bằng sinh trắc học.');
        }
        const session = await authService.signIn(
          auth.credential.role,
          auth.credential.contact,
          auth.credential.password,
        );
        setUser(session.user);
      } finally {
        setIsSigningIn(false);
      }
    },
    async verifyForgotPasswordOtp(role, identifier, otp) {
      setIsSigningIn(true);
      setAuthError('');
      try {
        const session = await authService.verifyForgotPasswordOtp(role, identifier, otp);
        await clearBiometricCredential().catch(() => { });
        setUser(session.user);
      } finally {
        setIsSigningIn(false);
      }
    },
    async markPasswordChanged() {
      const current = userRef.current;
      if (!current) return;
      const updatedUser: DemoUser = {
        ...current,
        mustChangePassword: false,
        isFirstLogin: false,
      };
      const tokens = getMobileApiTokens();
      if (tokens) {
        await saveMobileSession({ user: updatedUser, tokens }).catch(() => { });
      }
      setUser(updatedUser);
    },
    async updateAvatar(avatar) {
      if (!user || !avatar) throw new Error('Không thể cập nhật ảnh đại diện khi chưa đăng nhập.');
      const tokens = getMobileApiTokens();
      if (!tokens) throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
      const updatedUser = { ...user, avatar };
      await saveMobileSession({ user: updatedUser, tokens });
      setUser(updatedUser);
    },
    async signOut() {
      clearConversationDrafts();
      resetCoachSpokenSession();
      disconnectSocket();
      try {
        try {
          await unregisterMobilePushNotifications();
        } catch (error) {
          console.warn('Không thể hủy đăng ký thông báo đẩy trước khi đăng xuất.', error);
        }
        await authService.signOut();
      } finally {
        await clearLastActive(pinUserKey(user)).catch(() => { });
        setUser(null);
        setSubscription(null);
        setAuthError('');
      }
    },
  }), [user, isRestoringSession, isSigningIn, authError, subscription, refreshSubscription, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
