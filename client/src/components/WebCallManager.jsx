import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff, X } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useData } from '../context/DataContext';
import { getMessagingRole } from '../lib/messagingRoles';
import { resolveMessagingActor } from '../lib/messagingIdentity';
import { isRealAvatar, resolveAvatarUrl } from '../utils/defaultAvatars';
import { isSoundMuted } from '../utils/sound';
import { useToast } from '../utils/useToast';
import { WEB_CALL_START_EVENT } from '../utils/webCall';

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
  const callCapable = Boolean(meId && (meRole === 'student' || meRole === 'teacher'));

  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [callStatus, setCallStatus] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [muted, setMuted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const incomingRef = useRef(null);
  const activeCallRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteDescriptionReadyRef = useRef(false);
  const pendingCandidatesRef = useRef([]);
  const offerStartedRef = useRef(false);
  const finishedRef = useRef(false);
  const closeTimerRef = useRef(null);
  const ringAudioCtxRef = useRef(null);
  const ringTimerRef = useRef(null);

  incomingRef.current = incomingCall;
  activeCallRef.current = activeCall;

  const stopRingtone = useCallback(() => {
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
        osc.frequency.setValueAtTime(mode === 'incoming' ? 520 : 425, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(mode === 'incoming' ? 0.08 : 0.04, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.58);
      };
      playPulse();
      ringTimerRef.current = window.setInterval(playPulse, mode === 'incoming' ? 1600 : 2400);
    } catch { /* ignore Web Audio block */ }
  }, [stopRingtone]);

  const closeMedia = useCallback(() => {
    stopRingtone();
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
  }, [stopRingtone]);

  const scheduleModalClose = useCallback((delay = 1100) => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setActiveCall(null);
      setCallStatus('');
      setErrorMessage('');
      setMuted(false);
      setElapsedSeconds(0);
    }, delay);
  }, []);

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
      if (!event.candidate || !socket?.connected) return;
      socket.emit('call:ice', {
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
        setCallStatus('connected');
      } else if (peer.connectionState === 'failed') {
        finishedRef.current = true;
        socket?.emit('call:end', { callId, conversationId });
        closeMedia();
        setErrorMessage('Kết nối âm thanh bị gián đoạn.');
        setCallStatus('ended');
        scheduleModalClose(1400);
      }
    });

    return peer;
  }, [closeMedia, scheduleModalClose, socket, stopRingtone]);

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
    if (activeCallRef.current) {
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
        socket.emit('call:invite', {
          callId,
          conversationId,
          callType: 'audio',
          participantName: participant.displayName || params.participantName || '',
        });
      } else {
        socket.emit('call:accept', { callId, conversationId });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể bắt đầu cuộc gọi.';
      finishedRef.current = true;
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
    if (!activeCall || callStatus !== 'connected') return undefined;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall, callStatus]);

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
        || (meRole === 'teacher' && caller.role === 'student');
      if (!rolesMatch || activeCallRef.current) {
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
      try {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        socket.emit('call:offer', {
          callId: payload.callId,
          conversationId: payload.conversationId,
          description: { type: offer.type, sdp: offer.sdp },
        });
        setCallStatus('Đang kết nối…');
      } catch {
        finishedRef.current = true;
        closeMedia();
        setErrorMessage('Không thể khởi tạo âm thanh.');
        scheduleModalClose(1400);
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
        setCallStatus('Đang kết nối…');
      } catch {
        finishedRef.current = true;
        closeMedia();
        setErrorMessage('Không thể nhận âm thanh cuộc gọi.');
        scheduleModalClose(1400);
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
        setCallStatus('connected');
      } catch {
        finishedRef.current = true;
        closeMedia();
        setErrorMessage('Không thể đồng bộ kết nối âm thanh.');
        scheduleModalClose(1400);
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
      closeMedia();
      setCallStatus('Cuộc gọi bị từ chối');
      scheduleModalClose(1100);
    };

    const onTimeout = (payload) => {
      dismissIncomingIfMatch(payload);
      if (!matchesActive(payload) || finishedRef.current) return;
      finishedRef.current = true;
      closeMedia();
      setCallStatus('Không có người trả lời');
      scheduleModalClose(1100);
    };

    const onEnded = (payload) => {
      dismissIncomingIfMatch(payload);
      if (!matchesActive(payload) || finishedRef.current) return;
      finishedRef.current = true;
      closeMedia();
      setCallStatus(payload?.reason === 'disconnected' ? 'Cuộc gọi bị ngắt kết nối' : 'Cuộc gọi đã kết thúc');
      scheduleModalClose(900);
    };

    const onMissed = (payload) => {
      dismissIncomingIfMatch(payload);
    };

    const onCallError = (payload) => {
      if (!matchesActive(payload)) return;
      finishedRef.current = true;
      closeMedia();
      const msg = getWebCallErrorMessage(payload?.code);
      setErrorMessage(msg);
      setCallStatus('Cuộc gọi kết thúc');
      toast.error(msg);
      scheduleModalClose(1600);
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
  }, [callCapable, closeMedia, meRole, scheduleModalClose, socket, staffs, startRingtone, stopRingtone, students, teachers, toast]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeMedia();
  }, [closeMedia]);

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

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks?.().forEach((track) => {
      track.enabled = !next;
    });
    setMuted(next);
  };

  if (!callCapable || typeof document === 'undefined') return null;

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
          <div className="w-full max-w-[360px] rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-md">
              <PhoneIncoming size={24} className="animate-pulse" aria-hidden="true" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">Cuộc gọi thoại đến</h3>
            <p className="mt-1.5 text-lg font-extrabold text-slate-900 truncate">{incomingCall.callerName}</p>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              {incomingCall.callerRole === 'teacher' ? 'Giảng viên' : 'Học viên'} đang gọi cho bạn…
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
          role="dialog"
          aria-label="Cuộc gọi thoại"
          className="fixed bottom-5 right-5 z-[100075] w-[min(340px,calc(100vw-2rem))] rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <CallAvatar user={activeCall.participant} />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-white">{activeCall.participant?.name}</p>
                <p className="text-xs font-medium text-slate-300">
                  {activeCall.participant?.role === 'teacher' ? 'Giảng viên' : 'Học viên'}
                  {!isConnected ? ' · Mất kết nối' : ''}
                </p>
                <p className={`mt-1 text-xs font-bold ${errorMessage ? 'text-red-300' : 'text-emerald-300'}`}>
                  {errorMessage || (callStatus === 'connected' ? `Đang nói chuyện · ${formatCallElapsed(elapsedSeconds)}` : callStatus)}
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
