import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Calendar, MessageSquare } from 'lucide-react';
import { useData } from '../context/DataContext';
import api from '../services/api';
import {
  formatLocalDateKey,
  getScheduleDisplayKind,
  normalizeScheduleDate,
} from '../utils/scheduleTime';
import {
  LOGIN_OVERLAY_EVENT,
  getActiveLoginOverlayIds,
  setLoginOverlay,
  setLoginOverlayCheckPending,
} from '../utils/loginOverlayGate';
import { visibleInboxUnread } from '../lib/inboxUnread';
import { LMS_PLAYER_OPEN_EVENT, isLmsPlayerOpen } from '../utils/lmsPlayerOverlay';
import { isFreePortalLocked, isStudentSchedulesApiBlocked } from './student/dailyPractice/FreeFeatureLock';

export const LOGIN_ALERT_STORAGE_PREFIX = 'cms_login_alert';

function storageKey(userId) {
  return `${LOGIN_ALERT_STORAGE_PREFIX}_v2_${userId}`;
}

/** Logout dùng localStorage.clear() - giữ lại cờ đã xem popup. */
export function snapshotLoginAlertStorage() {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LOGIN_ALERT_STORAGE_PREFIX)) out[k] = localStorage.getItem(k);
    }
  } catch { /* ignore */ }
  return out;
}

export function restoreLoginAlertStorage(snap) {
  try {
    Object.entries(snap || {}).forEach(([k, v]) => {
      if (v != null) localStorage.setItem(k, v);
    });
  } catch { /* ignore */ }
}

function inboxPath(role) {
  if (role === 'student') return '/student/inbox';
  if (role === 'teacher') return '/teacher/inbox';
  return '/admin/inbox';
}

function isQuietPath(pathname) {
  const p = String(pathname || '');
  return p.includes('/exam') || p.includes('/test') || p.includes('/inbox');
}

function scheduleId(s) {
  const id = String(s?._id || s.id || '').trim();
  if (id) return id;
  const date = normalizeScheduleDate(s?.date);
  const time = String(s?.startTime || '').trim();
  return date && time ? `${date}|${time}` : '';
}

function readAck(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return { unread: null, scheduleIds: [] };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const ids = Array.isArray(parsed.scheduleIds)
      ? parsed.scheduleIds.map(String).filter(Boolean)
      : [];
    return {
      unread: typeof parsed.unread === 'number' ? parsed.unread : null,
      scheduleIds: ids,
    };
  } catch {
    return { unread: null, scheduleIds: [] };
  }
}

function writeAck(userId, unread, scheduleIds) {
  if (!userId) return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify({
      unread: Number(unread) || 0,
      scheduleIds: [...new Set((scheduleIds || []).map(String).filter(Boolean))],
    }));
  } catch { /* ignore */ }
}


function pickUpcomingClasses(list) {
  const upcoming = (list || []).filter((s) => {
    const status = String(s.status || 'scheduled');
    if (status === 'cancelled' || status === 'completed' || status === 'no_show') return false;
    const kind = getScheduleDisplayKind(s);
    return kind === 'upcoming' || kind === 'ongoing';
  });
  upcoming.sort((a, b) => {
    const ka = `${normalizeScheduleDate(a.date)}-${a.startTime || ''}`;
    const kb = `${normalizeScheduleDate(b.date)}-${b.startTime || ''}`;
    return ka.localeCompare(kb);
  });
  return upcoming;
}

function formatClassLine(s) {
  const time = [s.startTime, s.endTime].filter(Boolean).join('–');
  const course = s.course || s.courseName || s.title || s.subject || '';
  const today = formatLocalDateKey(new Date());
  const dateKey = normalizeScheduleDate(s.date);
  const dateLabel = dateKey && dateKey !== today
    ? new Date(`${dateKey}T12:00:00+07:00`).toLocaleDateString('vi-VN', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
    })
    : '';
  return [dateLabel, time, course].filter(Boolean).join(' · ') || 'Buổi học';
}

/**
 * Popup lúc vào trang: tin người thật chưa đọc; lịch kèm theo.
 * Khi đang học LMS (player full-screen): cho hiện lại nếu có tin mới hoặc lịch mới chưa ack.
 */
export default function LoginInboxAlertPopup({ role, userId, adminRole = '', blocked = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { getConversations, getSchedulesByStudent, syncMessages } = useData();
  const [payload, setPayload] = useState(null);
  const [decided, setDecided] = useState(false);
  const [extraBlock, setExtraBlock] = useState(false);
  const [lmsOpen, setLmsOpen] = useState(() => isLmsPlayerOpen());
  const [lmsNudge, setLmsNudge] = useState(0);
  const decidedRef = useRef(false);
  const extrasRef = useRef({});
  const convRef = useRef(getConversations);
  const schedFnRef = useRef(getSchedulesByStudent);
  const syncRef = useRef(syncMessages);
  const busy = blocked || extraBlock;

  useEffect(() => { convRef.current = getConversations; }, [getConversations]);
  useEffect(() => { schedFnRef.current = getSchedulesByStudent; }, [getSchedulesByStudent]);
  useEffect(() => { syncRef.current = syncMessages; }, [syncMessages]);

  useEffect(() => {
    const onLms = (e) => {
      const open = Boolean(e?.detail?.open);
      setLmsOpen(open);
      if (open) {
        // Do not reopen the login alert when the LMS/player is opened later.
        setLmsNudge((n) => n + 1);
      }
    };
    setLmsOpen(isLmsPlayerOpen());
    window.addEventListener(LMS_PLAYER_OPEN_EVENT, onLms);
    return () => window.removeEventListener(LMS_PLAYER_OPEN_EVENT, onLms);
  }, []);

  useEffect(() => {
    const syncFromGate = () => {
      const ids = getActiveLoginOverlayIds().filter((id) => id !== 'login-inbox-alert');
      const next = {};
      ids.forEach((id) => { next[id] = true; });
      extrasRef.current = next;
      setExtraBlock(ids.length > 0);
    };
    const onOverlay = (e) => {
      const id = String(e?.detail?.id || '');
      if (!id || id.startsWith('pending:') || id === 'login-inbox-alert') return;
      extrasRef.current[id] = Boolean(e.detail?.open);
      if (!e.detail?.open) delete extrasRef.current[id];
      setExtraBlock(Object.values(extrasRef.current).some(Boolean));
    };
    syncFromGate();
    window.addEventListener(LOGIN_OVERLAY_EVENT, onOverlay);
    return () => window.removeEventListener(LOGIN_OVERLAY_EVENT, onOverlay);
  }, []);

  useEffect(() => {
    const pendingCheck = Boolean(userId) && !isQuietPath(location.pathname) && !decided;
    setLoginOverlayCheckPending('login-inbox-alert-checking', pendingCheck);
    return () => setLoginOverlayCheckPending('login-inbox-alert-checking', false);
  }, [userId, location.pathname, decided]);

  useEffect(() => {
    const open = Boolean(payload && !busy);
    setLoginOverlay('login-inbox-alert', open);
    return () => setLoginOverlay('login-inbox-alert', false);
  }, [payload, busy]);

  useEffect(() => {
    if (busy || !userId || decidedRef.current) return undefined;
    if (isQuietPath(location.pathname)) return undefined;
    if (payload) return undefined;

    let cancelled = false;

    const loadUpcoming = async () => {
      if (role !== 'student') return [];
      let session = null;
      try {
        session = JSON.parse(localStorage.getItem('student_user') || 'null');
      } catch { /* ignore */ }
      if (isStudentSchedulesApiBlocked(session)) return [];
      try {
        const res = await api.schedules.getByStudent(userId);
        if (res?.success && Array.isArray(res.data) && res.data.length) {
          const list = pickUpcomingClasses(res.data);
          if (list.length) return list;
        }
      } catch { /* ignore */ }
      const fn = schedFnRef.current;
      if (typeof fn === 'function') return pickUpcomingClasses(fn(userId));
      return [];
    };

    const readUnread = () => {
      const convs = typeof convRef.current === 'function' ? (convRef.current(userId) || []) : [];
      return visibleInboxUnread(convs, { userId, adminRole: role === 'admin' ? adminRole : '' });
    };

    const run = async () => {
      let session = null;
      try {
        session = JSON.parse(localStorage.getItem('student_user') || 'null');
      } catch { /* ignore */ }
      const skipMsgSync = role === 'student' && isFreePortalLocked(session);
      if (!skipMsgSync && typeof syncRef.current === 'function') {
        try { await syncRef.current(userId); } catch { /* ignore */ }
      }
      // Đợi React cập nhật messages - tránh đếm nhầm lời chào AI.
      await new Promise((r) => setTimeout(r, 400));
      if (cancelled) return;
      let unread = readUnread();
      if (unread <= 0) {
        await new Promise((r) => setTimeout(r, 400));
        if (cancelled) return;
        unread = readUnread();
      }

      let upcoming = await loadUpcoming();
      if (role === 'student' && upcoming.length === 0) {
        await new Promise((r) => setTimeout(r, 800));
        if (cancelled) return;
        upcoming = await loadUpcoming();
      }

      if (cancelled || decidedRef.current) return;
      decidedRef.current = true;
      setDecided(true);

      const ack = readAck(userId);
      const ackedUnread = ack.unread;
      const ackedIds = new Set(ack.scheduleIds || []);
      const currentIds = upcoming.map(scheduleId).filter(Boolean);
      const newIds = currentIds.filter((id) => !ackedIds.has(id));

      if (unread === 0 && ackedUnread != null && ackedUnread > 0) {
        writeAck(userId, 0, ack.scheduleIds);
      }

      // Ngoài LMS: chỉ hiện khi có tin mới. Khi vừa vào LMS, kiểm tra một lần.
      // Message popup is a login-time alert only. Realtime messages are handled
      // by the floating messenger badge/chat-head, not by this modal.
      const showMsg = !lmsOpen && unread > 0 && (ackedUnread == null || unread > ackedUnread);
      const showSchedOnly = lmsOpen && role === 'student' && newIds.length > 0;
      if (!showMsg && !showSchedOnly) {
        writeAck(userId, unread, [...ackedIds, ...currentIds]);
        return;
      }

      const mergedIds = [...ackedIds, ...currentIds];
      writeAck(userId, Math.max(unread, Number(ackedUnread) || 0), mergedIds);

      setPayload({
        unread: showMsg ? unread : 0,
        upcoming: newIds.length > 0 ? upcoming.slice(0, 3) : (showMsg ? [] : upcoming.slice(0, 3)),
      });
    };

    const delayMs = lmsOpen ? 600 : (role === 'student' ? 2400 : 1000);
    const timer = setTimeout(run, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [busy, userId, role, location.pathname, lmsOpen, payload, lmsNudge]);

  const confirmView = (path) => {
    setPayload(null);
    navigate(path);
  };

  if (!payload || busy) return null;

  const { unread, upcoming } = payload;
  const hasMsg = unread > 0;
  const hasSched = upcoming.length > 0;
  const firstClass = upcoming[0];
  const extraClasses = Math.max(0, upcoming.length - 1);
  const todayKey = formatLocalDateKey(new Date());
  const isToday = firstClass && normalizeScheduleDate(firstClass.date) === todayKey;

  const node = (
    <div
      className="fixed inset-0 z-[170] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-inbox-alert-title"
    >
      <div className="absolute inset-0 bg-slate-950/45" aria-hidden="true" />
      <div className="relative z-10 w-[min(100%,380px)] rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="px-5 pt-5 pb-4 space-y-4">
          {hasMsg ? (
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <MessageSquare size={18} />
              </span>
              <div className="min-w-0">
                <h2 id="login-inbox-alert-title" className="text-[15px] font-bold text-slate-900 leading-tight">
                  Bạn có tin nhắn mới
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {unread} tin chưa đọc
                </p>
              </div>
            </div>
          ) : (
            <h2 id="login-inbox-alert-title" className="sr-only">Lịch học sắp tới</h2>
          )}

          {hasSched ? (
            <div className={`flex items-start gap-3 ${hasMsg ? 'pt-3 border-t border-slate-100' : ''}`}>
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Calendar size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-slate-900 leading-tight">
                  {hasMsg
                    ? (isToday ? 'Lịch hôm nay' : 'Lịch sắp tới')
                    : (isToday ? 'Hôm nay bạn có lịch' : 'Bạn có lịch học')}
                </p>
                <p className="mt-1 text-sm text-slate-600 leading-snug">
                  {formatClassLine(firstClass)}
                  {extraClasses > 0 ? ` · +${extraClasses} buổi` : ''}
                </p>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 pt-1">
            {hasMsg && hasSched ? (
              <>
                <button
                  type="button"
                  onClick={() => confirmView(inboxPath(role))}
                  className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                >
                  Xem tin nhắn
                </button>
                <button
                  type="button"
                  onClick={() => confirmView('/student#schedule')}
                  className="h-11 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-bold hover:bg-slate-50"
                >
                  Xem lịch
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => confirmView(hasMsg ? inboxPath(role) : '/student#schedule')}
                className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                Xem ngay
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(node, document.body);
}
