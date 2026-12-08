import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { generateVietQRUrl } from './bankSelectUtils';
import TransferPaymentDetails from './shared/TransferPaymentDetails';
import TransferPaymentHeader from './shared/TransferPaymentHeader';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../utils/useToast';
import api from '../services/api';
const POLL_MS = 3000;
const IS_DEV = import.meta.env.DEV;

export default function VideoCoursePayModal({
  courseTitle,
  sessionId,
  refCode,
  amount,
  onClose,
  onPaid,
  onSessionAlreadyPaid,
  getPaymentSession = api.trainingLms.getVideoPurchaseSession,
  simulatePayment,
  paidEvent = 'videoCourse:paid',
  paymentTitle = 'Thanh toán khóa video',
}) {
  const [centerBank, setCenterBank] = useState(null);
  const [loadingBank, setLoadingBank] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const [polling, setPolling] = useState(false);
  const [simulatingPayment, setSimulatingPayment] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const pollRef = useRef(null);
  const timerRef = useRef(null);
  const onPaidRef = useRef(onPaid);
  const onSessionAlreadyPaidRef = useRef(onSessionAlreadyPaid);
  const firedRef = useRef(false);
  const { socket } = useSocket() || {};
  const toast = useToast();
  onPaidRef.current = onPaid;
  onSessionAlreadyPaidRef.current = onSessionAlreadyPaid;

  useEffect(() => {
    firedRef.current = false;
    setSessionReady(false);
    setSeconds(0);
    setPolling(false);
  }, [sessionId]);

  const markPaid = () => {
    if (firedRef.current) return;
    firedRef.current = true;
    setPolling(false);
    if (pollRef.current) clearInterval(pollRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    onPaidRef.current?.();
  };

  const markAlreadyPaid = () => {
    if (firedRef.current) return;
    firedRef.current = true;
    setPolling(false);
    if (pollRef.current) clearInterval(pollRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    if (onSessionAlreadyPaidRef.current) {
      onSessionAlreadyPaidRef.current();
    } else if (onPaidRef.current) {
      onPaidRef.current();
    } else {
      onClose?.();
    }
  };

  const qrUrl = centerBank?.bankCode && centerBank?.accountNumber
    ? generateVietQRUrl(
      centerBank.bankCode,
      centerBank.accountNumber,
      amount,
      refCode,
      centerBank.accountName || '',
    )
    : null;

  useEffect(() => {
    let cancelled = false;
    setLoadingBank(true);
    api.settings.getPayment()
      .then((res) => {
        if (cancelled) return;
        if (res?.success && res.data?.bankCode && res.data?.accountNumber) {
          setCenterBank(res.data);
        } else setCenterBank(null);
      })
      .catch(() => { if (!cancelled) setCenterBank(null); })
      .finally(() => { if (!cancelled) setLoadingBank(false); });
    return () => { cancelled = true; };
  }, []);

  // Kiểm tra session trước khi hiện QR - tránh modal success khi reload session đã paid
  useEffect(() => {
    if (!sessionId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await getPaymentSession(sessionId);
        if (cancelled) return;
        if (res?.paid || res?.status === 'paid') {
          markAlreadyPaid();
          return;
        }
      } catch { /* ignore */ }
      if (!cancelled) setSessionReady(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ khi đổi sessionId
  }, [sessionId, getPaymentSession]);

  useEffect(() => {
    if (!sessionId || !sessionReady || firedRef.current) return undefined;
    setPolling(true);
    setSeconds(0);

    const tick = async () => {
      try {
        const res = await getPaymentSession(sessionId);
        if (res?.paid || res?.status === 'paid') markPaid();
      } catch { /* ignore */ }
    };
    pollRef.current = setInterval(tick, POLL_MS);
    tick();

    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [sessionId, sessionReady, getPaymentSession]);

  useEffect(() => {
    if (!socket || !sessionId || !sessionReady) return undefined;
    const onPaidEvt = (payload) => {
      if (payload?.sessionId && payload.sessionId !== sessionId) return;
      markPaid();
    };
    socket.on(paidEvent, onPaidEvt);
    return () => socket.off(paidEvent, onPaidEvt);
  }, [socket, sessionId, sessionReady, paidEvent]);

  const handleTestPaid = async () => {
    if (simulatePayment) {
      setSimulatingPayment(true);
      try {
        await simulatePayment();
      } catch (err) {
        toast.error(err.message || 'Không thể giả lập thanh toán');
        setSimulatingPayment(false);
        return;
      }
    }
    toast.success('Test: giả lập thanh toán thành công');
    markPaid();
  };

  if (!sessionReady) return null;

  return createPortal(
    <div className="fixed inset-0 z-[140000] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl">
        <TransferPaymentHeader title={paymentTitle} onClose={onClose} />

        <div className="space-y-2.5 p-3">
          {loadingBank ? (
            <div className="flex flex-col items-center justify-center py-10 text-slate-400 gap-2">
              <Loader2 className="animate-spin" size={28} />
              <span className="text-xs font-medium">Đang tải thông tin thanh toán…</span>
            </div>
          ) : (
            <TransferPaymentDetails
              courseName={courseTitle}
              amount={amount}
              qrUrl={qrUrl}
              bankName={centerBank?.bankName || centerBank?.bankCode}
              accountNumber={centerBank?.accountNumber}
              accountName={centerBank?.accountName}
              loading={loadingBank}
              error="Chưa cấu hình tài khoản ngân hàng trung tâm. Không tạo được mã QR."
            />
          )}

          {qrUrl && !loadingBank ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
              <RefreshCw size={12} className={polling ? 'animate-spin text-indigo-500 shrink-0' : 'shrink-0'} />
              {polling
                ? `Đang tự động kiểm tra thanh toán… (${seconds}s)`
                : 'Chờ xác nhận thanh toán'}
            </div>
          ) : null}

          {IS_DEV && qrUrl && !loadingBank ? (
            <button
              type="button"
              onClick={handleTestPaid}
              disabled={simulatingPayment}
              className="mt-4 w-full py-2.5 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold hover:bg-amber-100 transition disabled:cursor-wait disabled:opacity-60"
            >
              {simulatingPayment ? 'Đang giả lập thanh toán…' : 'Đã thanh toán (test - chỉ dev)'}
            </button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
