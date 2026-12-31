import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { useAuth } from '../app/AuthContext';
import type { AiPlanSummary } from '../data/aiPackagesData';
import {
  AI_PLAN_UPDATED_EVENT,
  AI_QUOTA_UPDATED_EVENT,
  fetchAiSupportStatus,
  openAiPackagesModal,
  type AiDailyQuota,
  type AiQuotaUpdateEvent,
} from '../services/aiSupportApi';
import { SOCKET_EVENTS } from '../services/socketService';

function normalizePercent(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 100;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function isPlanStillValid(aiPlan?: AiPlanSummary | null): boolean {
  if (!aiPlan?.isUnlimited) return false;
  if (!aiPlan?.expiresAt) return true;
  const ms = new Date(aiPlan.expiresAt).getTime();
  return Number.isFinite(ms) && ms > Date.now();
}

/**
 * Hook quản lý Dung lượng Hỏi AI theo % (0–100%) và trạng thái Gói Hỏi AI Không Giới Hạn.
 * Khớp 100% logic client/src/hooks/useAIQuota.js trên Web.
 */
export function useAiQuota({ autoFetch = true }: { autoFetch?: boolean } = {}) {
  const { user } = useAuth();
  const [dailyQuota, setDailyQuota] = useState<AiDailyQuota | null>(null);
  const [aiPlanState, setAiPlanState] = useState<AiPlanSummary | null>(() => user?.aiPlan || null);
  const [loading, setLoading] = useState(false);

  const applyQuotaUpdate = useCallback((payload?: AiQuotaUpdateEvent | null) => {
    if (!payload || typeof payload !== 'object') return;
    const nextQuestionQuota = payload.questionQuota;
    const nextImageQuota = payload.imageQuota;
    const nextAiPlan = payload.aiPlan || nextQuestionQuota?.aiPlan;
    if (nextQuestionQuota || nextImageQuota || nextAiPlan) {
      setDailyQuota((prev) => ({
        ...(prev || {}),
        ...(nextQuestionQuota ? { questionQuota: nextQuestionQuota } : {}),
        ...(nextImageQuota ? { imageQuota: nextImageQuota } : {}),
        ...(nextAiPlan ? { aiPlan: nextAiPlan } : {}),
      }));
    }
    if (nextAiPlan) {
      setAiPlanState(nextAiPlan);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!user || user.previewMode) return;
    setLoading(true);
    try {
      const res = await fetchAiSupportStatus();
      if (res.dailyQuota) {
        setDailyQuota(res.dailyQuota);
      }
      const plan = res.aiPlan || res.dailyQuota?.aiPlan || res.dailyQuota?.questionQuota?.aiPlan;
      if (plan) setAiPlanState(plan);
    } catch {
      /* ignore optional quota fetch errors */
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!autoFetch) return undefined;
    void refresh();
    return undefined;
  }, [autoFetch, refresh]);

  useEffect(() => {
    if (!autoFetch) return undefined;
    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 15000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      clearInterval(intervalId);
      subscription.remove();
    };
  }, [autoFetch, refresh]);

  useEffect(() => {
    const subs = [
      DeviceEventEmitter.addListener(AI_QUOTA_UPDATED_EVENT, (patch?: AiQuotaUpdateEvent) => {
        applyQuotaUpdate(patch);
      }),
      DeviceEventEmitter.addListener(AI_PLAN_UPDATED_EVENT, (detail?: { aiPlan?: AiPlanSummary | null }) => {
        if (detail?.aiPlan) setAiPlanState(detail.aiPlan);
        void refresh();
      }),
      DeviceEventEmitter.addListener('mobile:free-portal-unlocked', () => {
        void refresh();
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.SUBSCRIPTION_UPDATED, () => {
        void refresh();
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.AI_PACKAGE_PAID, (payload?: { aiPlan?: AiPlanSummary | null }) => {
        if (payload?.aiPlan) {
          setAiPlanState(payload.aiPlan);
          applyQuotaUpdate({
            aiPlan: payload.aiPlan,
            questionQuota: {
              applies: true,
              mode: 'percent',
              unit: 'percent',
              isUnlimited: true,
              used: 0,
              remaining: 100,
              limit: 100,
              percentLeft: 100,
              percentUsed: 0,
              aiPlan: payload.aiPlan,
            },
          });
        }
        void refresh();
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [applyQuotaUpdate, refresh]);

  const computed = useMemo(() => {
    const q = dailyQuota?.questionQuota;
    const img = dailyQuota?.imageQuota;
    const role = String(user?.role || '').toLowerCase();
    const isAdminOrStaff = role === 'admin' || role === 'staff';
    const applies = q?.applies !== undefined ? Boolean(q.applies) : !isAdminOrStaff;

    const mergedPlan = aiPlanState || dailyQuota?.aiPlan || q?.aiPlan || user?.aiPlan || null;
    const isPaidUnlimited = isPlanStillValid(mergedPlan) || Boolean(q?.isUnlimited && !isAdminOrStaff);
    const isAdminUnlimited = !applies;
    const isUnlimited = isPaidUnlimited || isAdminUnlimited;

    const rawLeft = q?.percentLeft ?? q?.remaining;
    const aiQuotaPercent = isUnlimited ? 100 : (rawLeft != null ? normalizePercent(rawLeft) : 100);

    const status = isUnlimited
      ? 'unlimited'
      : aiQuotaPercent <= 0
        ? 'empty'
        : aiQuotaPercent <= 20
          ? 'low'
          : 'ready';

    const rawImgLimit = img?.limit;
    const imageDisallowed = !isUnlimited && Boolean(
      img?.allowed === false
      || (rawImgLimit !== null && rawImgLimit !== undefined && Number(rawImgLimit) === 0),
    );

    return {
      dailyQuota,
      aiQuotaPercent,
      aiPlan: mergedPlan,
      planModelQuota: dailyQuota?.planModelQuota || q?.planModelQuota || null,
      isPaidUnlimited,
      isAdminUnlimited,
      isUnlimited,
      applies,
      status,
      isOutOfQuota: !isUnlimited && applies && aiQuotaPercent <= 0,
      resetInMs: q?.resetInMs ?? null,
      resetsAt: q?.resetsAt ?? null,
      imageDisallowed,
    };
  }, [dailyQuota, aiPlanState, user?.role, user?.aiPlan]);

  return {
    ...computed,
    loading,
    refresh,
    applyQuotaUpdate,
    openPackagesModal: openAiPackagesModal,
  };
}
