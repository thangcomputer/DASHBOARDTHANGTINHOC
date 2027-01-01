import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Mic, MicOff, PhoneOff } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CallAudio } from '../components/CallAudio';
import { CallRingback } from '../components/CallRingback';
import { useAuth } from '../app/AuthContext';
import { spacing, typography } from '../theme/tokens';
import type { AppStackParamList } from '../navigation/types';
import { createCallPeerConnection, getCallAudioStream } from '../services/callRtc';
import type { CallDescription, CallIceCandidate, CallMediaStream, CallPeerConnection } from '../services/callRtc.types';
import { emit, SOCKET_EVENTS, waitForConnection } from '../services/socketService';
import { setAudioModeAsync } from 'expo-audio';
import Constants from 'expo-constants';

type CallRoute = RouteProp<AppStackParamList, 'Call'>;
type CallPayload = {
  callId?: string;
  conversationId?: string;
  description?: CallDescription;
  candidate?: CallIceCandidate;
  code?: string;
  reason?: string;
};

// Quá thời gian này mà âm thanh chưa thông hoặc chưa nối lại được thì tự kết thúc
const CALL_CONNECT_TIMEOUT_MS = 20_000;
const CALL_ANSWER_TIMEOUT_MS = 60_000;

function getCallEndedMessage(reason?: string) {
  if (reason === 'disconnected') return 'Cuộc gọi bị ngắt kết nối';
  if (reason === 'answered_elsewhere') return 'Bạn đã nghe máy trên thiết bị khác';
  return 'Cuộc gọi đã kết thúc';
}

function getCallErrorMessage(code?: string) {
  if (code === 'USER_BUSY') return 'Máy bận - người này đang trong một cuộc gọi khác.';
  if (code === 'CALL_RATE_LIMITED') return 'Bạn đã gọi quá nhiều lần. Vui lòng thử lại sau.';
  if (code === 'CALL_NOT_ALLOWED') return 'Bạn không có quyền gọi trong cuộc trò chuyện này.';
  if (code === 'CALL_NOT_AVAILABLE') return 'Cuộc gọi không còn khả dụng.';
  if (code === 'USER_OFFLINE') return 'Người nhận hiện chưa có online.';
  if (code === 'CALL_REJECTED_BY_RECIPIENT') return 'Không thể gọi được vì người nhận đã từ chối cuộc gọi.';
  if (code === 'CALL_DELIVERY_FAILED') return 'Không thể gửi thông báo cuộc gọi đến người nhận.';
  return 'Không thể kết nối cuộc gọi. Vui lòng kiểm tra micro và kết nối mạng.';
}

function getParticipantRoleLabel(role?: string) {
  if (role === 'teacher') return 'Giảng viên';
  if (role === 'staff' || role === 'admin') return 'Chuyên viên hỗ trợ';
  return 'Học viên';
}

export function CallScreen() {
  const route = useRoute<CallRoute>();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { callId, conversationId, participantName, participantRole, direction } = route.params;
  const [status, setStatus] = useState(direction === 'outgoing' ? 'Đang kiểm tra kết nối người nhận…' : 'Đang kết nối…');
  const [errorMessage, setErrorMessage] = useState('');
  const [muted, setMuted] = useState(false);
  const [connected, setConnected] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [checkingRecipient, setCheckingRecipient] = useState(false);
  const [ringbackActive, setRingbackActive] = useState(direction === 'outgoing');
  const [remoteStream, setRemoteStream] = useState<CallMediaStream | null>(null);
  const peerRef = useRef<CallPeerConnection | null>(null);
  const localStreamRef = useRef<CallMediaStream | null>(null);
  const remoteDescriptionReady = useRef(false);
  const pendingCandidates = useRef<CallIceCandidate[]>([]);
  const offerStarted = useRef(false);
  const finished = useRef(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matchesCall = useCallback((payload: CallPayload) => (
    payload.callId === callId && payload.conversationId === conversationId
  ), [callId, conversationId]);

  const scheduleClose = useCallback((delay = 1000) => {
    if (exitTimer.current) clearTimeout(exitTimer.current);
    exitTimer.current = setTimeout(() => {
      exitTimer.current = null;
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.navigate('MainTabs', { screen: 'Messages' });
    }, delay);
  }, [navigation]);

  const closeMedia = useCallback(() => {
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
  }, []);

  const endCall = useCallback((notifyPeer = true) => {
    if (finished.current) return;
    finished.current = true;
    setConnected(false);
    setRingbackActive(false);
    if (notifyPeer) emit('call:end', { callId, conversationId });
    closeMedia();
    setStatus('Cuộc gọi đã kết thúc');
  }, [callId, closeMedia, conversationId]);

  useEffect(() => {
    if (!connected) return undefined;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    let active = true;
    let signalingStarted = false;
    let connectTimer: ReturnType<typeof setTimeout> | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    const unsentCandidates: CallIceCandidate[] = [];

    const clearCallTimers = () => {
      clearTimeout(connectTimer);
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    };

    const handleFailure = (message: string, notifyPeer = true) => {
      if (!active) return;
      if (finished.current) return;
      finished.current = true;
      clearCallTimers();
      setConnected(false);
      setRingbackActive(false);
      if (notifyPeer) emit('call:end', { callId, conversationId });
      closeMedia();
      setErrorMessage(message);
      setStatus('Cuộc gọi đã kết thúc');
      scheduleClose(2500);
    };

    const armConnectTimer = (delay: number, message: string) => {
      clearTimeout(connectTimer);
      connectTimer = setTimeout(() => handleFailure(message), delay);
    };

    const startOffer = async () => {
      const peer = peerRef.current;
      if (!peer || offerStarted.current || finished.current) return;
      offerStarted.current = true;
      armConnectTimer(CALL_CONNECT_TIMEOUT_MS, 'Không kết nối được âm thanh. Vui lòng gọi lại.');
      setStatus('Đang kết nối…');
      try {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        emit('call:offer', { callId, conversationId, description: offer });
      } catch {
        handleFailure('Không thể bắt đầu cuộc gọi. Vui lòng thử lại.');
      }
    };

    const addRemoteCandidate = async (candidate: CallIceCandidate) => {
      const peer = peerRef.current;
      if (!peer) return;
      if (!remoteDescriptionReady.current) {
        pendingCandidates.current.push(candidate);
        return;
      }
      try {
        await peer.addIceCandidate(candidate);
      } catch {
        handleFailure('Kết nối mạng cuộc gọi bị gián đoạn.');
      }
    };

    const subscriptions = [
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_ACCEPTED, (event: CallPayload) => {
        if (matchesCall(event) && direction === 'outgoing') {
          setRingbackActive(false);
          void startOffer();
        }
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_RINGING, (event: CallPayload) => {
        if (matchesCall(event) && direction === 'outgoing') {
          setCheckingRecipient(false);
          setStatus('Đang đổ chuông…');
        }
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_CHECKING, (event: CallPayload) => {
        if (matchesCall(event) && direction === 'outgoing') {
          setCheckingRecipient(true);
          setStatus('Đang kiểm tra kết nối người nhận…');
        }
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_REJECTED, (event: CallPayload) => {
        if (!matchesCall(event) || finished.current) return;
        finished.current = true;
        setConnected(false);
        setRingbackActive(false);
        closeMedia();
        setStatus('Cuộc gọi bị từ chối');
        scheduleClose(2000);
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_TIMEOUT, (event: CallPayload) => {
        if (!matchesCall(event) || finished.current) return;
        finished.current = true;
        setConnected(false);
        setRingbackActive(false);
        closeMedia();
        setStatus('Không có người trả lời');
        scheduleClose(2000);
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_ENDED, (event: CallPayload) => {
        if (!matchesCall(event) || finished.current) return;
        finished.current = true;
        setConnected(false);
        setRingbackActive(false);
        closeMedia();
        setStatus(getCallEndedMessage(event.reason));
        scheduleClose(event.reason === 'ended' ? 900 : 2000);
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_ERROR, (event: CallPayload) => {
        if (!matchesCall(event)) return;
        handleFailure(getCallErrorMessage(event.code), false);
      }),
      // Rớt mạng: giữ cuộc gọi, nối lại thì báo máy chủ, quá lâu thì kết thúc
      DeviceEventEmitter.addListener(SOCKET_EVENTS.DISCONNECTED, () => {
        if (finished.current || reconnectTimer) return;
        setInterrupted(true);
        reconnectTimer = setTimeout(
          () => handleFailure('Mất kết nối với máy chủ. Hãy gọi lại khi có mạng.'),
          CALL_CONNECT_TIMEOUT_MS,
        );
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CONNECTED, () => {
        // Đổi phiên đăng nhập cũng tạo kết nối mới nên luôn báo lại, không chỉ khi rớt mạng
        if (finished.current) return;
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
        setInterrupted(false);
        if (!signalingStarted) return;
        emit('call:resume', { callId, conversationId });
        for (const candidate of unsentCandidates.splice(0)) emit('call:ice', { callId, conversationId, candidate });
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_OFFER, async (event: CallPayload) => {
        if (!matchesCall(event) || !event.description) return;
        const peer = peerRef.current;
        if (!peer || direction !== 'incoming') return;
        try {
          await peer.setRemoteDescription(event.description);
          remoteDescriptionReady.current = true;
          for (const candidate of pendingCandidates.current.splice(0)) await peer.addIceCandidate(candidate);
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          emit('call:answer', { callId, conversationId, description: answer });
          setStatus('Đang kết nối…');
        } catch {
          handleFailure('Không thể nhận lời gọi. Vui lòng thử lại.');
        }
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_ANSWER, async (event: CallPayload) => {
        if (!matchesCall(event) || !event.description) return;
        const peer = peerRef.current;
        if (!peer || direction !== 'outgoing') return;
        try {
          await peer.setRemoteDescription(event.description);
          remoteDescriptionReady.current = true;
          for (const candidate of pendingCandidates.current.splice(0)) await peer.addIceCandidate(candidate);
        } catch {
          handleFailure('Không thể hoàn tất kết nối cuộc gọi.');
        }
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_ICE, (event: CallPayload) => {
        if (matchesCall(event) && event.candidate) void addRemoteCandidate(event.candidate);
      }),
    ];

    const initialize = async () => {
      try {
        const isExpoGo = String(Constants.appOwnership || '').toLowerCase() === 'expo'
          || String(Constants.executionEnvironment || '').toLowerCase().includes('store');
        if (isExpoGo) {
          handleFailure(
            'Cuộc gọi không chạy trong Expo Go. Hãy dùng Development Build hoặc APK/EAS có module WebRTC.',
          );
          return;
        }
        await waitForConnection();
        if (!active || finished.current) return;
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: true,
          interruptionMode: 'mixWithOthers',
        });
        const stream = await getCallAudioStream();
        if (!active || finished.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        localStreamRef.current = stream;
        const peer = createCallPeerConnection();
        peerRef.current = peer;
        peer.addLocalStream(stream);
        peer.onIceCandidate((candidate) => {
          if (!candidate || finished.current) return;
          if (!emit('call:ice', { callId, conversationId, candidate })) unsentCandidates.push(candidate);
        });
        peer.onRemoteStream((remote) => {
          if (active) setRemoteStream(remote);
        });
        peer.onConnectionStateChange((connectionState) => {
          if (finished.current) return;
          if (connectionState === 'connected') {
            clearTimeout(connectTimer);
            setInterrupted(false);
            setRingbackActive(false);
            setConnected(true);
            setStatus('Đang trong cuộc gọi');
          }
          if (connectionState === 'failed') handleFailure('Không thể kết nối hai thiết bị qua mạng hiện tại.');
          if (connectionState === 'disconnected') setInterrupted(true);
        });

        if (direction === 'outgoing') {
          if (!emit('call:invite', { callId, conversationId, callType: 'audio', participantName })) {
            handleFailure('Mất kết nối máy chủ. Vui lòng gọi lại.');
            return;
          }
          signalingStarted = true;
          armConnectTimer(CALL_ANSWER_TIMEOUT_MS, 'Không có người trả lời.');
        } else {
          if (!emit('call:accept', { callId, conversationId })) {
            handleFailure('Mất kết nối máy chủ. Vui lòng gọi lại.');
            return;
          }
          signalingStarted = true;
          armConnectTimer(CALL_CONNECT_TIMEOUT_MS, 'Không kết nối được âm thanh. Vui lòng gọi lại.');
          setStatus('Đã nhận cuộc gọi, đang kết nối…');
        }
      } catch (error) {
        const raw = error instanceof Error ? error.message : '';
        if (/native module|doesn't exist|does not exist|RTCPeerConnection/i.test(raw)) {
          handleFailure(
            'Cuộc gọi không chạy trong Expo Go vì thiếu module WebRTC native. Hãy dùng Development Build hoặc bản APK/EAS đã cài module.',
          );
        } else {
          handleFailure(raw || 'Không thể truy cập micro.');
        }
      }
    };

    void initialize();
    return () => {
      active = false;
      clearCallTimers();
      if (exitTimer.current) clearTimeout(exitTimer.current);
      if (!finished.current) emit('call:end', { callId, conversationId });
      finished.current = true;
      subscriptions.forEach((subscription) => subscription.remove());
      closeMedia();
    };
  }, [callId, closeMedia, conversationId, direction, matchesCall, participantName, scheduleClose]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const warning = 'Bạn đang trong cuộc gọi. Tải lại trang sẽ kết thúc cuộc gọi hiện tại.';
      const onBeforeUnload = (event: BeforeUnloadEvent) => {
        if (finished.current) return undefined;
        event.preventDefault();
        event.returnValue = warning;
        return warning;
      };
      const onPageHide = () => {
        if (!finished.current) {
          finished.current = true;
          emit('call:end', { callId, conversationId });
        }
      };
      window.addEventListener('beforeunload', onBeforeUnload);
      window.addEventListener('pagehide', onPageHide);
      return () => {
        window.removeEventListener('beforeunload', onBeforeUnload);
        window.removeEventListener('pagehide', onPageHide);
      };
    }
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (finished.current) return;
      e.preventDefault();
      Alert.alert(
        'Đang trong cuộc gọi',
        'Rời khỏi màn hình sẽ kết thúc cuộc gọi hiện tại. Bạn có chắc muốn kết thúc?',
        [
          { text: 'Ở lại cuộc gọi', style: 'cancel' },
          {
            text: 'Kết thúc cuộc gọi',
            style: 'destructive',
            onPress: () => {
              endCall(true);
              navigation.dispatch(e.data.action);
            },
          },
        ],
      );
    });
    return unsubscribe;
  }, [callId, conversationId, endCall, navigation]);

  const toggleMute = () => {
    const nextMuted = !muted;
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  };

  const formattedDuration = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(elapsedSeconds % 60).padStart(2, '0')}`;
  const liveStatus = connected ? `Đang trong cuộc gọi · ${formattedDuration}` : status;
  const statusDisplay = errorMessage
    || (finished.current ? status : (interrupted ? 'Mạng yếu, đang kết nối lại…' : liveStatus));

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top, spacing.xl),
          paddingBottom: Math.max(insets.bottom, spacing.xl),
        },
      ]}
    >
      <CallRingback active={ringbackActive && direction === 'outgoing' && !finished.current} />
      <CallAudio stream={remoteStream} />
      <View style={styles.callCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{participantName.trim().charAt(0).toUpperCase() || '?'}</Text>
        </View>
        <Text style={styles.name}>{participantName}</Text>
        <Text style={styles.role}>{getParticipantRoleLabel(participantRole)}</Text>
        <Text style={styles.status}>{statusDisplay}</Text>
      </View>
      <View style={styles.actions}>
        <Pressable
          onPress={toggleMute}
          style={[styles.action, muted && styles.actionMuted]}
          accessibilityRole="button"
          accessibilityLabel={muted ? 'Bật micro' : 'Tắt micro'}
        >
          {muted ? <MicOff size={24} color="#FFFFFF" /> : <Mic size={24} color="#FFFFFF" />}
          <Text style={styles.actionLabel}>{muted ? 'Bật mic' : 'Tắt mic'}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            endCall();
            navigation.goBack();
          }}
          style={({ pressed }) => [styles.endAction, pressed && styles.endActionPressed]}
          accessibilityRole="button"
          accessibilityLabel="Kết thúc cuộc gọi"
        >
          <PhoneOff size={24} color="#FFFFFF" />
          <Text style={styles.actionLabel}>Kết thúc</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0F172A', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.xl },
  callCard: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#C62828', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  avatarText: { color: '#FFFFFF', fontSize: 42, fontWeight: '700' },
  name: { color: '#FFFFFF', fontSize: typography.title, fontWeight: '700', textAlign: 'center' },
  role: { color: '#CBD5E1', fontSize: typography.body, marginTop: spacing.xs, textAlign: 'center' },
  status: { color: '#BFDBFE', fontSize: typography.body, marginTop: spacing.lg, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 42, paddingBottom: spacing.xl },
  action: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#334155', alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionMuted: { backgroundColor: '#475569' },
  endAction: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', gap: 4 },
  endActionPressed: { backgroundColor: '#B91C1C' },
  actionLabel: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '600' },
});
