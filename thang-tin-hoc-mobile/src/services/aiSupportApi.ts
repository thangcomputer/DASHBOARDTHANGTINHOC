import { DeviceEventEmitter } from 'react-native';
import { mobileApiRequest } from './apiClient';

export const AI_SUPPORT_STATUS = {
  AI_ACTIVE: 'AI_ACTIVE',
  WAITING_FOR_SUPPORT: 'WAITING_FOR_SUPPORT',
  SUPPORT_ACTIVE: 'SUPPORT_ACTIVE',
  SUPPORT_RESOLVED: 'SUPPORT_RESOLVED',
  CLOSED: 'CLOSED',
} as const;

export type AiSupportStatus = typeof AI_SUPPORT_STATUS[keyof typeof AI_SUPPORT_STATUS];

export const AI_SUPPORT_WELCOME_CHIPS = {
  teacher: [
    { id: 'lms', label: 'Hướng dẫn sử dụng LMS' },
    { id: 'schedule', label: 'Hướng dẫn tạo lịch dạy cho học viên' },
    { id: 'finance', label: 'Xem tài chính' },
  ],
  student: [
    { id: 'schedule', label: 'Lịch học' },
    { id: 'video', label: 'Học video' },
    { id: 'sumif', label: 'Cách sử dụng hàm SUMIF, SUMIFS' },
    { id: 'vlookup', label: 'Cách sử dụng hàm VLOOKUP' },
    { id: 'if', label: 'Cách sử dụng hàm IF' },
  ],
} as const;

type AiSupportSession = {
  status?: AiSupportStatus;
  escalated?: boolean;
};

export function isAiSupportWelcome(content: string) {
  return (/Trợ lý AI Tin Học của Thắng Tin Học/.test(content)
    && /hỗ trợ Word, Excel, PowerPoint, MOS, LMS/i.test(content))
    || (/Office IT AI Assistant at Thang Tin Hoc/i.test(content)
      && /Word, Excel, PowerPoint, MOS, LMS/i.test(content));
}

export function isMeaningfulAiReply(message: { senderId?: string; text?: string; recalled?: boolean; messageType?: string }): boolean {
  if (message.recalled || message.messageType === 'system') return false;
  if (message.senderId !== 'ai_support') return false;
  const content = String(message.text || '');
  if (isAiSupportWelcome(content)) return false;
  if (/Bạn có còn đó không|Are you still there/i.test(content)) return false;
  if (/lượt hỏi Trợ lý AI hôm nay|AI Assistant questions for today/i.test(content)) return false;
  if (/Đã chuyển yêu cầu tới nhân viên hỗ trợ|transferred to a support agent/i.test(content)) return false;
  return true;
}

export function lastMeaningfulAiReplyId(thread: any[], myId?: string): string {
  for (let i = thread.length - 1; i >= 0; i -= 1) {
    const m = thread[i];
    if (!m || m.recalled || m.messageType === 'system') continue;
    if (m.senderId !== 'ai_support') return '';
    if (!isMeaningfulAiReply(m)) return '';

    let userText = '';
    for (let j = i - 1; j >= 0; j -= 1) {
      const prev = thread[j];
      if (!prev || prev.recalled || prev.messageType === 'system') continue;
      if (prev.senderId === 'ai_support') continue;
      if (myId && prev.senderId && prev.senderId !== myId) continue;
      userText = String(prev.text || '');
      break;
    }
    const cleanUserText = userText.trim().toLowerCase().replace(/[.!?…,-]+$/g, '').trim();
    if (!cleanUserText) return '';
    if (/^(xin\s*chào|chào(\s+(bạn|em|cô|thầy|ad|admin))?|hello(\s+bạn)?|hi(\s+(bạn|there))?|hey|alo)$/i.test(cleanUserText)) {
      return '';
    }
    return String(m.id || '');
  }
  return '';
}

export function canOfferHumanEscalation(thread: any[], myId?: string): boolean {
  return Boolean(lastMeaningfulAiReplyId(thread, myId));
}

export function getAiSupportReplyPresentation(content: string) {
  const suggestions: string[] = [];
  const visibleContent = content
    .replace(/\[GỢI Ý:\s*(.*?)\]/gi, (_match, value: string) => {
      suggestions.push(...value.split('|').map((item) => item.trim()).filter(Boolean));
      return '';
    })
    .trim();

  return { content: visibleContent, suggestions };
}

type AiSupportOpenResponse = {
  data?: {
    conversationId?: string;
    session?: AiSupportSession;
  };
};

type AiSupportActionResponse = {
  data?: {
    session?: AiSupportSession;
  };
};

export async function openAiSupportConversation() {
  const payload = await mobileApiRequest<AiSupportOpenResponse>('/ai-support/open', {
    method: 'POST',
  });
  const conversationId = String(payload.data?.conversationId || '').trim();
  if (!conversationId || !conversationId.includes('system_ai_support')) {
    throw new Error('Máy chủ chưa trả về cuộc trò chuyện hỗ trợ hợp lệ.');
  }
  return {
    conversationId,
    status: payload.data?.session?.status || AI_SUPPORT_STATUS.AI_ACTIVE,
  };
}

export async function escalateAiSupportConversation(conversationId: string) {
  const payload = await mobileApiRequest<AiSupportActionResponse>('/ai-support/escalate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId }),
  });
  return payload.data?.session?.status || AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT;
}

export async function resetAiSupportConversation(conversationId: string) {
  const payload = await mobileApiRequest<AiSupportActionResponse>('/ai-support/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId }),
  });
  return payload.data?.session?.status || AI_SUPPORT_STATUS.AI_ACTIVE;
}

export async function endAiSupportConversation(conversationId: string) {
  const payload = await mobileApiRequest<AiSupportActionResponse>('/ai-support/end', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId }),
  });
  return payload.data?.session?.status || AI_SUPPORT_STATUS.CLOSED;
}

export async function clearAiSupportHistory() {
  return mobileApiRequest<{ success?: boolean }>('/ai-support/clear-history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
}

import type { AiPlanSummary } from '../data/aiPackagesData';

export type AiQuestionQuota = {
  applies: boolean;
  mode?: 'percent';
  unit?: 'percent';
  isUnlimited?: boolean;
  used: number;
  remaining: number | null;
  limit: number;
  percentUsed?: number;
  percentLeft?: number;
  budgetUsedBp?: number;
  budgetLimitBp?: number;
  resetInMs?: number;
  resetsAt?: string;
  date?: string;
  aiPlan?: AiPlanSummary | null;
  planModelQuota?: Record<string, unknown> | null;
};

export type AiImageQuota = {
  applies?: boolean;
  allowed?: boolean;
  mode?: 'percent';
  unit?: 'percent';
  used: number;
  remaining: number | null;
  limit: number | null;
  percentUsed?: number;
  percentLeft?: number;
  budgetUsedBp?: number;
  budgetLimitBp?: number;
  resetInMs?: number;
  resetsAt?: string;
  date?: string;
};

export type AiDailyQuota = {
  questionQuota?: AiQuestionQuota;
  imageQuota?: AiImageQuota;
  aiPlan?: AiPlanSummary | null;
  planModelQuota?: Record<string, unknown> | null;
};

export const AI_QUOTA_UPDATED_EVENT = 'cms:ai-quota-updated';
export const AI_PLAN_UPDATED_EVENT = 'cms:ai-plan-updated';
export const OPEN_AI_PACKAGES_EVENT = 'cms:open-ai-packages';

export type AiQuotaUpdateEvent = Partial<AiDailyQuota> & { _origin?: string };

export function emitAiQuotaUpdated(patch?: AiQuotaUpdateEvent | null) {
  if (!patch) return;
  DeviceEventEmitter.emit(AI_QUOTA_UPDATED_EVENT, patch);
}

export function emitAiPlanUpdated(aiPlan?: AiPlanSummary | null) {
  DeviceEventEmitter.emit(AI_PLAN_UPDATED_EVENT, { aiPlan: aiPlan || null });
}

export function openAiPackagesModal(group: 'day' | 'standard' | 'longterm' | null = null) {
  DeviceEventEmitter.emit(OPEN_AI_PACKAGES_EVENT, { group });
}

export type AiPlanTierPolicy = {
  allow38Fallback?: boolean;
  standardDailyLimit?: number;
  imageDailyLimit?: number;
  fileProDailyLimit?: number;
  fileFlashDailyLimit?: number;
};

export type AiPackagesResponse = {
  packages?: Record<string, unknown>;
  aiPlan?: AiPlanSummary | null;
  questionQuota?: AiQuestionQuota;
  aiQuotaPercent?: number;
  planModelPolicy?: Record<string, AiPlanTierPolicy>;
  planModelQuota?: Record<string, unknown> | null;
};

export type AiPackageCheckoutResponse = {
  sessionId: string;
  ref: string;
  amount: number;
  basePrice?: number;
  referralDiscountVnd?: number;
  plan?: string;
  qrUrl?: string | null;
  bankInfo?: {
    bankCode?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  };
};

export type AiPackageSessionResponse = {
  sessionId?: string;
  paid?: boolean;
  status?: string;
  aiPlan?: AiPlanSummary | null;
  qrUrl?: string | null;
  ref?: string;
  amount?: number;
  bankInfo?: {
    bankCode?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  };
};

export type AiSupportStatusResponse = {
  enabled: boolean;
  configured: boolean;
  dailyQuota?: AiDailyQuota | null;
  aiPlan?: AiPlanSummary | null;
};

export async function fetchAiSupportStatus(): Promise<AiSupportStatusResponse> {
  const payload = await mobileApiRequest<{ data?: AiSupportStatusResponse }>('/ai-support/status', {
    method: 'GET',
  });
  return {
    enabled: Boolean(payload?.data?.enabled),
    configured: Boolean(payload?.data?.configured),
    dailyQuota: payload?.data?.dailyQuota || null,
    aiPlan: payload?.data?.aiPlan || payload?.data?.dailyQuota?.aiPlan || null,
  };
}

export async function fetchAiPackages(): Promise<AiPackagesResponse> {
  const payload = await mobileApiRequest<{ data?: AiPackagesResponse }>('/ai-support/packages', {
    method: 'GET',
  });
  return payload?.data || {};
}

export async function checkoutAiPackage(planId: string): Promise<AiPackageCheckoutResponse> {
  const payload = await mobileApiRequest<{ data?: AiPackageCheckoutResponse }>('/ai-support/packages/checkout', {
    method: 'POST',
    body: JSON.stringify({ planId }),
  });
  if (!payload?.data?.sessionId) {
    throw new Error('Không tạo được mã chuyển khoản gói Hỏi AI');
  }
  return payload.data;
}

export async function getAiPackageSession(sessionId: string): Promise<AiPackageSessionResponse> {
  const payload = await mobileApiRequest<{ data?: AiPackageSessionResponse }>(
    `/ai-support/packages/session/${encodeURIComponent(sessionId)}`,
    { method: 'GET' },
  );
  return payload?.data || {};
}

export async function simulateAiPackagePaid(sessionId: string): Promise<AiPackageSessionResponse> {
  const payload = await mobileApiRequest<{ data?: AiPackageSessionResponse }>('/ai-support/packages/simulate-paid', {
    method: 'POST',
    body: JSON.stringify({ sessionId }),
  });
  return payload?.data || {};
}

export type QuickAiAction = {
  path: string;
  label: string;
};

export type QuickAiReply = {
  answer: string;
  source: 'memory' | 'ai' | 'fallback';
  lang?: 'vi' | 'en';
  actions?: QuickAiAction[];
  model?: string;
  questionQuota?: AiQuestionQuota;
  imageQuota?: AiImageQuota;
};

export type QuickAiAttachment = {
  name?: string;
  mimeType?: string;
  dataBase64?: string;
  textContent?: string;
  previewUrl?: string;
  isImage?: boolean;
  size?: number;
};

export async function transcribeSpeech({
  audioBase64,
  mimeType,
  lang = 'vi',
}: {
  audioBase64: string;
  mimeType: string;
  lang?: 'vi' | 'en';
}): Promise<string> {
  const payload = await mobileApiRequest<{ data?: { text?: string } }>('/ai-support/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Platform': 'mobile' },
    body: JSON.stringify({ audioBase64, mimeType, lang }),
  });
  return String(payload?.data?.text || '').trim();
}

export async function quickAskAi({
  question = '',
  history = [],
  preferredLang = 'vi',
  attachment = null,
}: {
  question?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  preferredLang?: 'vi' | 'en';
  attachment?: QuickAiAttachment | null;
}): Promise<QuickAiReply> {
  const cleanAttachment = attachment
    ? {
      name: attachment.name || '',
      mimeType: attachment.mimeType || '',
      ...(attachment.dataBase64 ? { dataBase64: attachment.dataBase64 } : {}),
      ...(attachment.textContent ? { textContent: attachment.textContent } : {}),
    }
    : null;
  const payload = await mobileApiRequest<{ data?: QuickAiReply }>('/ai-support/quick-ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Platform': 'mobile' },
    body: JSON.stringify({
      question,
      history,
      preferredLang,
      ...(cleanAttachment ? { attachment: cleanAttachment } : {}),
    }),
  });
  return {
    answer: String(payload?.data?.answer || '').trim(),
    source: payload?.data?.source || 'ai',
    lang: payload?.data?.lang,
    actions: Array.isArray(payload?.data?.actions) ? payload.data.actions : [],
    model: payload?.data?.model,
    questionQuota: payload?.data?.questionQuota,
    imageQuota: payload?.data?.imageQuota,
  };
}

export async function submitQuickAskFeedback({
  rating,
  comment = '',
  question = '',
  answer = '',
  source = 'ai',
  model = '',
  responseId = '',
}: {
  rating: 'helpful' | 'inaccurate';
  comment?: string;
  question?: string;
  answer?: string;
  source?: string;
  model?: string;
  responseId?: string;
}): Promise<{ id: string; rating: string; reviewStatus: string; autoPromotedToKnowledge: boolean; deduplicated?: boolean; updated?: boolean }> {
  const payload = await mobileApiRequest<{ data?: { id: string; rating: string; reviewStatus: string; autoPromotedToKnowledge: boolean; deduplicated?: boolean; updated?: boolean } }>(
    '/ai-support/quick-ask/feedback',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Platform': 'mobile' },
      body: JSON.stringify({ rating, comment, question, answer, source, model, responseId, platform: 'mobile' }),
    }
  );
  return payload?.data || { id: '', rating, reviewStatus: 'pending_admin_review', autoPromotedToKnowledge: false };
}

export async function reportQuickAskClientError(errorType: 'timeout' | 'network' | 'other' = 'network'): Promise<void> {
  try {
    await mobileApiRequest('/ai-support/quick-ask/client-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Platform': 'mobile' },
      body: JSON.stringify({ platform: 'mobile', errorType }),
    });
  } catch {
    /* non-blocking */
  }
}
