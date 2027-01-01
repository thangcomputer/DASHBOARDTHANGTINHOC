import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GripHorizontal, Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useData } from '../context/DataContext';
import { getMessagingRole } from '../lib/messagingRoles';
import { resolveMessagingActor } from '../lib/messagingIdentity';
import { isRealAvatar, resolveAvatarUrl } from '../utils/defaultAvatars';
import { isSoundMuted } from '../utils/sound';
import { useToast } from '../utils/useToast';
import {
  ACTIVE_CALL_LEAVE_WARNING,
  WEB_CALL_START_EVENT,
  clampCallPopupPosition,
  shouldWarnBeforeUnloadCall,
} from '../utils/webCall';

const CALL_POPUP_POS_STORAGE_KEY = 'cms_web_call_popup_pos';

function readStoredCallPopupPos() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = JSON.parse(sessionStorage.getItem(CALL_POPUP_POS_STORAGE_KEY) || 'null');
    if (
      raw
      && typeof raw === 'object'
      && Number.isFinite(raw.x)
      && Number.isFinite(raw.y)
    ) {
      return { x: raw.x, y: raw.y };
    }
  } catch { /* ignore storage errors */ }
  return null;
}

function saveStoredCallPopupPos(pos) {
  if (typeof window === 'undefined' || !pos) return;
  try {
    sessionStorage.setItem(CALL_POPUP_POS_STORAGE_KEY, JSON.stringify(pos));
  } catch { /* ignore storage errors */ }
}

// Quá thời gian này mà âm thanh chưa thông hoặc chưa nối lại được thì tự kết thúc
const CALL_CONNECT_TIMEOUT_MS = 20_000;
const CALL_ANSWER_TIMEOUT_MS = 60_000;

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

function getWebCallErrorMessage(code) {
  if (code === 'USER_BUSY') return 'Máy bận - người này đang trong một cuộc gọi khác.';
  if (code === 'CALL_RATE_LIMITED') return 'Bạn đã gọi quá nhiều lần. Vui lòng thử lại sau.';
  if (code === 'CALL_NOT_ALLOWED') return 'Bạn không có quyền gọi trong cuộc trò chuyện này.';
  if (code === 'CALL_NOT_AVAILABLE') return 'Cuộc gọi không còn khả dụng.';
  if (code === 'USER_OFFLINE') return 'Người nhận hiện chưa trực tuyến.';
  if (code === 'CALL_REJECTED_BY_RECIPIENT') return 'Người nhận hiện đang từ chối cuộc gọi.';
  if (code === 'CALL_DELIVERY_FAILED') return 'Không thể gửi thông báo cuộc gọi đến người nhận.';
  return 'Không thể kết nối cuộc gọi. Vui lòng kiểm tra micro và kết nối mạng.';
}

function getWebCallEndedMessage(reason) {
  if (reason === 'disconnected') return 'Cuộc gọi bị ngắt kết nối';
  if (reason === 'answered_elsewhere') return 'Bạn đã nghe máy trên thiết bị khác';
  return 'Cuộc gọi đã kết thúc';
}

function formatCallElapsed(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function createCallId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function CallAvatar({ user }) {
  const [src, setSrc] = useState(() => resolveAvatarUrl(user));
  const fallback = useMemo(() => resolveAvatarUrl({ ...user, avatar: '' }), [user]);

  useEffect(() => {
    setSrc(resolveAvatarUrl(user));
  }, [user]);

  return (
    <img
      src={src}
      alt={user?.name || 'Người dùng'}
      className={`h-14 w-14 rounded-full object-cover ring-2 ring-white/25 ${isRealAvatar(user?.avatar) ? '' : 'bg-slate-800'}`}
      onError={() => {
        if (src !== fallback) setSrc(fallback);
      }}
    />
  );
}

/**
 * WebRTC audio caller & incoming-call modal sharing the exact server.js / Mobile CallScreen signaling.
 */
export default function WebCallManager({ session, role }) {
  const { socket, isConnected } = useSocket() || {};
  const { students = [], teachers = [], staffs = [], markCallsSeen } = useData() || {};
  const toast = useToast();

  const meId = String(session?.id || session?._id || '').trim();
  const meRole = useMemo(() => getMessagingRole(session) || role || '', [session, role]);
  const callCapable = Boolean(meId && (meRole === 'student' || meRole === 'teacher' || meRole === 'staff'));

  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [callLive, setCallLive] = useState(false);
  const [callStatus, setCallStatus] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [mediaInterrupted, setMediaInterrupted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [popupPos, setPopupPos] = useState(() => readStoredCallPopupPos());
  const [dragging, setDragging] = useState(false);

  const incomingRef = useRef(null);
  const activeCallRef = useRef(null);
  const callCardRef = useRef(null);
  const dragStateRef = useRef(null);
  const popupPosRef = useRef(popupPos);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteDescriptionReadyRef = useRef(false);
  const pendingCandidatesRef = useRef([]);
  const offerStartedRef = useRef(false);
  const finishedRef = useRef(false);
  const closeTimerRef = useRef(null);
  const connectTimerRef = useRef(null);
  const signalingStartedRef = useRef(false);
  const callSocketRef = useRef(null);
  const ringAudioCtxRef = useRef(null);
  const ringTimerRef = useRef(null);
  const ringAudioRef = useRef(null);
  const ringUnlockRef = useRef(null);

  incomingRef.current = incomingCall;
  activeCallRef.current = activeCall;

  const stopRingtone = useCallback(() => {
    if (ringUnlockRef.current) {
      ringUnlockRef.current();
      ringUnlockRef.current = null;
    }
    if (ringAudioRef.current) {
      ringAudioRef.current.pause();
      ringAudioRef.current = null;
    }
    if (ringTimerRef.current) {
      window.clearInterval(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (ringAudioCtxRef.current) {
      try {
        void ringAudioCtxRef.current.close();
      } catch { /* ignore */ }
      ringAudioCtxRef.current = null;
    }
  }, []);

  const startRingtone = useCallback((mode) => {
    stopRingtone();
    if (isSoundMuted() || typeof window === 'undefined') return;
    if (mode === 'incoming') {
      const audio = new Audio('/audio/incoming-call-ringtone.wav');
      audio.loop = true;
      audio.volume = 1;
      ringAudioRef.current = audio;
      audio.play().catch(() => {
        if (ringAudioRef.current !== audio) return;
        // Trình duyệt chặn âm thanh khi trang chưa được chạm: đổ chuông ngay ở lần chạm đầu tiên.
        const events = ['pointerdown', 'keydown'];
        const unlock = () => {
          if (ringAudioRef.current === audio) audio.play().catch(() => {});
        };
        events.forEach((name) => window.addEventListener(name, unlock, { once: true }));
        ringUnlockRef.current = () => events.forEach((name) => window.removeEventListener(name, unlock));
      });
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      ringAudioCtxRef.current = ctx;
      const playPulse = () => {
        if (!ringAudioCtxRef.current || isSoundMuted()) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(425, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.58);
      };
      playPulse();
      ringTimerRef.current = window.setInterval(playPulse, 2400);
    } catch { /* ignore Web Audio block */ }
  }, [stopRingtone]);

  const clearConnectTimer = useCallback(() => {
    window.clearTimeout(connectTimerRef.current);
    connectTimerRef.current = null;
  }, []);

  const closeMedia = useCallback(() => {
    stopRingtone();
    clearConnectTimer();
    setMediaInterrupted(false);
    signalingStartedRef.current = false;
    if (peerRef.current) {
      try { peerRef.current.close(); } catch { /* ignore */ }
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      try {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch { /* ignore */ }
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      try { remoteAudioRef.current.srcObject = null; } catch { /* ignore */ }
    }
    remoteDescriptionReadyRef.current = false;
    pendingCandidatesRef.current = [];
    offerStartedRef.current = false;
  }, [clearConnectTimer, stopRingtone]);

  const scheduleModalClose = useCallback((delay = 1100) => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setCallLive(false);
      setActiveCall(null);
      setCallStatus('');
      setErrorMessage('');
      setMuted(false);
      setElapsedSeconds(0);
    }, delay);
  }, []);

  const failActiveCall = useCallback((message) => {
    const current = activeCallRef.current;
    if (!current || finishedRef.current) return;
    finishedRef.current = true;
    setCallLive(false);
    if (socket?.connected) {
      socket.emit('call:end', { callId: current.callId, conversationId: current.conversationId });
    }
    closeMedia();
    setErrorMessage(message);
    setCallStatus('Cuộc gọi kết thúc');
    scheduleModalClose(2500);
  }, [closeMedia, scheduleModalClose, socket]);

  const armConnectTimer = useCallback((delay, message) => {
    clearConnectTimer();
    connectTimerRef.current = window.setTimeout(() => failActiveCall(message), delay);
  }, [clearConnectTimer, failActiveCall]);

  const setupPeerConnection = useCallback((callId, conversationId) => {
    const RTC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (!RTC) {
      throw new Error('Trình duyệt không hỗ trợ cuộc gọi thoại WebRTC.');
    }
    const peer = new RTC({ iceServers: ICE_SERVERS });
    peerRef.current = peer;
    remoteDescriptionReadyRef.current = false;
    pendingCandidatesRef.current = [];

    peer.addEventListener('icecandidate', (event) => {
      // Đang rớt mạng thì socket tự giữ lại và gửi khi nối lại
      if (!event.candidate || finishedRef.current) return;
      socket?.emit('call:ice', {
        callId,
        conversationId,
        candidate: {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
        },
      });
    });

    peer.addEventListener('track', (event) => {
      const [remoteStream] = event.streams || [];
      if (remoteStream && remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        void remoteAudioRef.current.play?.().catch(() => {});
      }
    });

    peer.addEventListener('connectionstatechange', () => {
      if (finishedRef.current) return;
      if (peer.connectionState === 'connected') {
        stopRingtone();
        clearConnectTimer();
        setMediaInterrupted(false);
        setCallStatus('connected');
      } else if (peer.connectionState === 'disconnected') {
        setMediaInterrupted(true);
      } else if (peer.connectionState === 'failed') {
        failActiveCall('Kết nối âm thanh bị gián đoạn.');
      }
    });

    return peer;
  }, [clearConnectTimer, failActiveCall, socket, stopRingtone]);

  const acquireMicStream = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Trình duyệt không hỗ trợ truy cập micro (cần HTTPS hoặc localhost).');
    }
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch {
      throw new Error('Không thể truy cập micro. Vui lòng cấp quyền micro trên trình duyệt.');
    }
  }, []);

  const endCurrentCall = useCallback((notifyPeer = true) => {
    const current = activeCallRef.current;
    if (!current || finishedRef.current) return;
    finishedRef.current = true;
    setCallLive(false);
    if (notifyPeer && socket?.connected) {
      socket.emit('call:end', {
        callId: current.callId,
        conversationId: current.conversationId,
      });
    }
    closeMedia();
    setCallStatus('Cuộc gọi đã kết thúc');
    scheduleModalClose(700);
  }, [closeMedia, scheduleModalClose, socket]);

  const beginCallSession = useCallback(async (params) => {
    if (!callCapable || !socket?.connected) {
      toast.error('Chưa sẵn sàng kết nối máy chủ cuộc gọi. Vui lòng thử lại sau.');
      return;
    }
    if (activeCallRef.current && !finishedRef.current) {
      toast.info('Bạn đang trong một cuộc gọi khác.');
      return;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const callId = params.callId || createCallId();
    const conversationId = String(params.conversationId || '');
    const direction = params.direction === 'incoming' ? 'incoming' : 'outgoing';
    const participant = resolveMessagingActor(
      {
        id: params.participantId,
        role: params.participantRole,
        name: params.participantName,
        avatar: params.participantAvatar,
      },
      { teachers, students, staffs },
    );

    finishedRef.current = false;
    setCallLive(true);
    setMuted(false);
    setElapsedSeconds(0);
    setErrorMessage('');
    setCallStatus(direction === 'outgoing' ? 'Đang kiểm tra kết nối…' : 'Đang kết nối…');
    setActiveCall({
      callId,
      conversationId,
      direction,
      participant: {
        id: params.participantId,
        role: params.participantRole,
        name: participant.displayName || params.participantName || 'Người dùng',
        avatar: participant.avatar || params.participantAvatar || '',
      },
    });
    void markCallsSeen?.({ conversationId });

    try {
      const stream = await acquireMicStream();
      if (finishedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStreamRef.current = stream;
      const peer = setupPeerConnection(callId, conversationId);
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));

      if (direction === 'outgoing') {
        startRingtone('outgoing');
        signalingStartedRef.current = true;
        armConnectTimer(CALL_ANSWER_TIMEOUT_MS, 'Không có người trả lời.');
        socket.emit('call:invite', {
          callId,
          conversationId,
          callType: 'audio',
          participantName: participant.displayName || params.participantName || '',
        });
      } else {
        signalingStartedRef.current = true;
        armConnectTimer(CALL_CONNECT_TIMEOUT_MS, 'Không kết nối được âm thanh. Vui lòng gọi lại.');
        socket.emit('call:accept', { callId, conversationId });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể bắt đầu cuộc gọi.';
      finishedRef.current = true;
      setCallLive(false);
      closeMedia();
      if (direction === 'incoming' && socket?.connected) {
        socket.emit('call:reject', { callId, conversationId });
      }
      setErrorMessage(msg);
      setCallStatus('Cuộc gọi không kết nối được');
      toast.error(msg);
      scheduleModalClose(1800);
    }
  }, [
    acquireMicStream,
    armConnectTimer,
    callCapable,
    closeMedia,
    markCallsSeen,
    scheduleModalClose,
    setupPeerConnection,
    socket,
    staffs,
    startRingtone,
    students,
    teachers,
    toast,
  ]);

  // Trigger from Inbox / IncomingMessageToast / FloatingMessenger ("Gọi lại" / Header call button)
  useEffect(() => {
    if (!callCapable) return undefined;
    const onStartCallEvent = (event) => {
      const detail = event?.detail;
      if (!detail?.conversationId || !detail?.participantId || !detail?.participantRole) return;
      void beginCallSession({ ...detail, direction: 'outgoing' });
    };
    window.addEventListener(WEB_CALL_START_EVENT, onStartCallEvent);
    return () => window.removeEventListener(WEB_CALL_START_EVENT, onStartCallEvent);
  }, [beginCallSession, callCapable]);

  // Live timer when connected
  useEffect(() => {
    if (!activeCall || !callLive || callStatus !== 'connected') return undefined;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall, callLive, callStatus]);

  // Rớt mạng: giữ cuộc gọi, nối lại thì báo máy chủ, quá lâu thì kết thúc
  useEffect(() => {
    if (!callLive) {
      callSocketRef.current = null;
      return undefined;
    }
    if (isConnected) {
      const current = activeCallRef.current;
      const knownSocket = callSocketRef.current;
      callSocketRef.current = { socket };
      // Kết nối vừa có lại, hoặc là kết nối mới sau khi đổi phiên đăng nhập
      if (knownSocket && knownSocket.socket !== socket && current && signalingStartedRef.current) {
        socket?.emit('call:resume', { callId: current.callId, conversationId: current.conversationId });
      }
      return undefined;
    }
    callSocketRef.current = { socket: null };
    const timer = window.setTimeout(
      () => failActiveCall('Mất kết nối với máy chủ. Hãy gọi lại khi có mạng.'),
      CALL_CONNECT_TIMEOUT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [callLive, failActiveCall, isConnected, socket]);

  // Socket signaling lifecycle
  useEffect(() => {
    if (!callCapable || !socket) return undefined;

    const matchesActive = (payload) => Boolean(
      activeCallRef.current
      && payload?.callId === activeCallRef.current.callId
      && payload?.conversationId === activeCallRef.current.conversationId,
    );

    const onIncoming = (event = {}) => {
      const { callId, conversationId, caller } = event;
      if (!callId || !conversationId || !caller?.id || !caller?.role) return;
      const rolesMatch = (meRole === 'student' && caller.role === 'teacher')
        || (meRole === 'teacher' && caller.role === 'student')
        || (meRole === 'student' && caller.role === 'staff');
      if (!rolesMatch || (activeCallRef.current && !finishedRef.current)) {
        socket.emit('call:reject', { callId, conversationId });
        return;
      }
      const actor = resolveMessagingActor(
        { id: caller.id, role: caller.role, name: caller.name },
        { teachers, students, staffs },
      );
      setIncomingCall({
        callId,
        conversationId,
        callerId: String(caller.id),
        callerRole: String(caller.role),
        callerName: actor.displayName || caller.name || 'Người gọi',
        callerAvatar: actor.avatar || '',
      });
      startRingtone('incoming');
    };

    const dismissIncomingIfMatch = (payload) => {
      const inc = incomingRef.current;
      if (inc && payload?.callId === inc.callId && payload?.conversationId === inc.conversationId) {
        stopRingtone();
        setIncomingCall(null);
      }
    };

    const onChecking = (payload) => {
      if (matchesActive(payload) && activeCallRef.current?.direction === 'outgoing') {
        setCallStatus('Đang kiểm tra kết nối người nhận…');
      }
    };

    const onRinging = (payload) => {
      if (matchesActive(payload) && activeCallRef.current?.direction === 'outgoing') {
        setCallStatus('Đang đổ chuông…');
      }
    };

    const onAccepted = async (payload) => {
      if (!matchesActive(payload) || activeCallRef.current?.direction !== 'outgoing') return;
      stopRingtone();
      const peer = peerRef.current;
      if (!peer || offerStartedRef.current || finishedRef.current) return;
      offerStartedRef.current = true;
      armConnectTimer(CALL_CONNECT_TIMEOUT_MS, 'Không kết nối được âm thanh. Vui lòng gọi lại.');
      setCallStatus('Đang kết nối…');
      try {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        socket.emit('call:offer', {
          callId: payload.callId,
          conversationId: payload.conversationId,
          description: { type: offer.type, sdp: offer.sdp },
        });
      } catch {
        failActiveCall('Không thể khởi tạo âm thanh.');
      }
    };

    const onOffer = async (payload) => {
      if (!matchesActive(payload) || !payload?.description || activeCallRef.current?.direction !== 'incoming') return;
      const peer = peerRef.current;
      if (!peer) return;
      try {
        await peer.setRemoteDescription(payload.description);
        remoteDescriptionReadyRef.current = true;
        for (const candidate of pendingCandidatesRef.current.splice(0)) {
          await peer.addIceCandidate(candidate);
        }
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socket.emit('call:answer', {
          callId: payload.callId,
          conversationId: payload.conversationId,
          description: { type: answer.type, sdp: answer.sdp },
        });
      } catch {
        failActiveCall('Không thể nhận âm thanh cuộc gọi.');
      }
    };

    const onAnswer = async (payload) => {
      if (!matchesActive(payload) || !payload?.description || activeCallRef.current?.direction !== 'outgoing') return;
      const peer = peerRef.current;
      if (!peer) return;
      try {
        await peer.setRemoteDescription(payload.description);
        remoteDescriptionReadyRef.current = true;
        for (const candidate of pendingCandidatesRef.current.splice(0)) {
          await peer.addIceCandidate(candidate);
        }
      } catch {
        failActiveCall('Không thể đồng bộ kết nối âm thanh.');
      }
    };

    const onIce = async (payload) => {
      if (!matchesActive(payload) || !payload?.candidate) return;
      const peer = peerRef.current;
      if (!peer) return;
      if (!remoteDescriptionReadyRef.current) {
        pendingCandidatesRef.current.push(payload.candidate);
        return;
      }
      try {
        await peer.addIceCandidate(payload.candidate);
      } catch { /* ignore late ICE */ }
    };

    const onRejected = (payload) => {
      dismissIncomingIfMatch(payload);
      if (!matchesActive(payload) || finishedRef.current) return;
      finishedRef.current = true;
      setCallLive(false);
      closeMedia();
      setCallStatus('Cuộc gọi bị từ chối');
      scheduleModalClose(2000);
    };

    const onTimeout = (payload) => {
      dismissIncomingIfMatch(payload);
      if (!matchesActive(payload) || finishedRef.current) return;
      finishedRef.current = true;
      setCallLive(false);
      closeMedia();
      setCallStatus('Không có người trả lời');
      scheduleModalClose(2000);
    };

    const onEnded = (payload) => {
      dismissIncomingIfMatch(payload);
      if (!matchesActive(payload) || finishedRef.current) return;
      finishedRef.current = true;
      setCallLive(false);
      closeMedia();
      setCallStatus(getWebCallEndedMessage(payload?.reason));
      scheduleModalClose(payload?.reason === 'ended' ? 900 : 2000);
    };

    const onMissed = (payload) => {
      dismissIncomingIfMatch(payload);
    };

    const onCallError = (payload) => {
      if (!matchesActive(payload) || finishedRef.current) return;
      finishedRef.current = true;
      setCallLive(false);
      closeMedia();
      const msg = getWebCallErrorMessage(payload?.code);
      setErrorMessage(msg);
      setCallStatus('Cuộc gọi kết thúc');
      toast.error(msg);
      scheduleModalClose(2500);
    };

    socket.on('call:incoming', onIncoming);
    socket.on('call:checking', onChecking);
    socket.on('call:ringing', onRinging);
    socket.on('call:accepted', onAccepted);
    socket.on('call:rejected', onRejected);
    socket.on('call:timeout', onTimeout);
    socket.on('call:ended', onEnded);
    socket.on('call:missed', onMissed);
    socket.on('call:error', onCallError);
    socket.on('call:offer', onOffer);
    socket.on('call:answer', onAnswer);
    socket.on('call:ice', onIce);

    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:checking', onChecking);
      socket.off('call:ringing', onRinging);
      socket.off('call:accepted', onAccepted);
      socket.off('call:rejected', onRejected);
      socket.off('call:timeout', onTimeout);
      socket.off('call:ended', onEnded);
      socket.off('call:missed', onMissed);
      socket.off('call:error', onCallError);
      socket.off('call:offer', onOffer);
      socket.off('call:answer', onAnswer);
      socket.off('call:ice', onIce);
    };
  }, [armConnectTimer, callCapable, closeMedia, failActiveCall, meRole, scheduleModalClose, socket, staffs, startRingtone, stopRingtone, students, teachers, toast]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeMedia();
  }, [closeMedia]);

  // Warn before reloading/closing tab while in a call or ringing, and hang up cleanly on confirmed exit.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const warnActive = shouldWarnBeforeUnloadCall({
      callLive,
      hasIncomingCall: Boolean(incomingCall),
    });
    window.__CMS_ACTIVE_CALL__ = warnActive;
    if (!warnActive) return undefined;

    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = ACTIVE_CALL_LEAVE_WARNING;
      return ACTIVE_CALL_LEAVE_WARNING;
    };

    const onPageHide = () => {
      const current = activeCallRef.current;
      if (current && !finishedRef.current) {
        finishedRef.current = true;
        socket?.emit('call:end', {
          callId: current.callId,
          conversationId: current.conversationId,
        });
      } else if (incomingRef.current) {
        socket?.emit('call:reject', {
          callId: incomingRef.current.callId,
          conversationId: incomingRef.current.conversationId,
        });
      }
      closeMedia();
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
      window.__CMS_ACTIVE_CALL__ = false;
    };
  }, [callLive, closeMedia, incomingCall, socket]);

  const handleRespondIncoming = (accept) => {
    const call = incomingCall;
    stopRingtone();
    setIncomingCall(null);
    if (!call) return;
    if (!accept) {
      socket?.emit('call:reject', { callId: call.callId, conversationId: call.conversationId });
      return;
    }
    void beginCallSession({
      callId: call.callId,
      conversationId: call.conversationId,
      participantId: call.callerId,
      participantRole: call.callerRole,
      participantName: call.callerName,
      participantAvatar: call.callerAvatar,
      direction: 'incoming',
    });
  };

  useEffect(() => {
    popupPosRef.current = popupPos;
  }, [popupPos]);

  useEffect(() => {
    if (!activeCall) return undefined;
    const clampCurrent = () => {
      const current = popupPosRef.current;
      const el = callCardRef.current;
      if (!current || !el) return;
      const rect = el.getBoundingClientRect();
      const next = clampCallPopupPosition({
        x: current.x,
        y: current.y,
        width: rect.width,
        height: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      });
      if (next.x !== current.x || next.y !== current.y) {
        popupPosRef.current = next;
        setPopupPos(next);
        saveStoredCallPopupPos(next);
      }
    };
    const frameId = window.requestAnimationFrame(clampCurrent);
    window.addEventListener('resize', clampCurrent);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', clampCurrent);
    };
  }, [activeCall]);

  const handleCallPopupPointerDown = useCallback((e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target?.closest?.('button, a, input, [role="button"]')) return;
    const el = callCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
  }, []);

  const handleCallPopupPointerMove = useCallback((e) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const next = clampCallPopupPosition({
      x: state.originX + (e.clientX - state.startX),
      y: state.originY + (e.clientY - state.startY),
      width: state.width,
      height: state.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    popupPosRef.current = next;
    setPopupPos(next);
  }, []);

  const handleCallPopupPointerEnd = useCallback((e) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch { /* ignore */ }
    dragStateRef.current = null;
    setDragging(false);
    if (popupPosRef.current) {
      saveStoredCallPopupPos(popupPosRef.current);
    }
  }, []);

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks?.().forEach((track) => {
      track.enabled = !next;
    });
    setMuted(next);
  };

  if (!callCapable || typeof document === 'undefined') return null;

  let statusText = callStatus;
  if (errorMessage) statusText = errorMessage;
  else if (callLive && (!isConnected || mediaInterrupted)) statusText = 'Mạng yếu, đang kết nối lại…';
  else if (callStatus === 'connected') statusText = `Đang nói chuyện · ${formatCallElapsed(elapsedSeconds)}`;

  return createPortal(
    <>
      <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />
      {incomingCall ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cuộc gọi thoại đến"
          className="fixed inset-0 z-[100080] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-[380px] rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-[116px] w-[116px] items-center justify-center rounded-[28px] border border-slate-200 bg-white shadow-[0_10px_28px_rgba(15,23,42,0.12)]">
              <img
                src="/brand/logo-badge.webp"
                alt="GiaSuTinHoc24h"
                className="h-[104px] w-[104px] rounded-[22px] object-contain"
              />
            </div>
            <div className="mx-auto mb-3 inline-flex rounded-full border border-red-100 bg-red-50 px-3 py-1 text-[10px] font-black tracking-[0.12em] text-red-700">
              TRUNG TÂM THẮNG TIN HỌC
            </div>
            <h3 className="text-base font-extrabold text-slate-900">Cuộc gọi thoại đến</h3>
            <p className="mt-1.5 text-lg font-extrabold text-slate-900 truncate">{incomingCall.callerName}</p>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              {incomingCall.callerRole === 'staff'
                ? 'Chuyên viên hỗ trợ đang gọi cho bạn'
                : incomingCall.callerRole === 'teacher'
                  ? 'Giảng viên đang gọi cho bạn'
                  : 'Học viên đang gọi cho bạn'}…
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleRespondIncoming(false)}
                className="flex min-w-[124px] items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-red-700 transition cursor-pointer"
              >
                <PhoneOff size={17} aria-hidden="true" />
                <span>Từ chối</span>
              </button>
              <button
                type="button"
                data-tone="success"
                onClick={() => handleRespondIncoming(true)}
                className="flex min-w-[124px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                <Phone size={17} aria-hidden="true" />
                <span>Nghe máy</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {activeCall ? (
        <div
          ref={callCardRef}
          role="dialog"
          aria-label="Cuộc gọi thoại"
          title="Kéo để di chuyển khung cuộc gọi"
          onPointerDown={handleCallPopupPointerDown}
          onPointerMove={handleCallPopupPointerMove}
          onPointerUp={handleCallPopupPointerEnd}
          onPointerCancel={handleCallPopupPointerEnd}
          style={popupPos ? { left: `${popupPos.x}px`, top: `${popupPos.y}px` } : undefined}
          className={`fixed ${popupPos ? '' : 'bottom-5 right-5'} z-[100075] w-[min(340px,calc(100vw-2rem))] touch-none select-none rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
          <div className="mx-auto -mt-2 mb-2 flex items-center justify-center text-slate-500/80" aria-hidden="true">
            <GripHorizontal size={16} />
          </div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <CallAvatar user={activeCall.participant} />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-white">{activeCall.participant?.name}</p>
                <p className="text-xs font-medium text-slate-300">
                  {{ teacher: 'Giảng viên', staff: 'Chuyên viên hỗ trợ' }[activeCall.participant?.role] || 'Học viên'}
                </p>
                <p className={`mt-1 text-xs font-bold ${errorMessage ? 'text-red-300' : 'text-emerald-300'}`}>
                  {statusText}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => endCurrentCall(true)}
              aria-label="Đóng khung cuộc gọi"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={toggleMute}
              className={`flex h-11 min-w-[116px] items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition cursor-pointer ${
                muted ? 'bg-amber-600 text-white hover:bg-amber-700' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
              }`}
            >
              {muted ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
              <span>{muted ? 'Bật mic' : 'Tắt mic'}</span>
            </button>
            <button
              type="button"
              onClick={() => endCurrentCall(true)}
              className="flex h-11 min-w-[116px] items-center justify-center gap-1.5 rounded-2xl bg-red-600 px-4 text-xs font-extrabold text-white hover:bg-red-700 transition cursor-pointer"
            >
              <PhoneOff size={16} aria-hidden="true" />
              <span>Kết thúc</span>
            </button>
          </div>
        </div>
      ) : null}
    </>,
    document.body,
  );
}
