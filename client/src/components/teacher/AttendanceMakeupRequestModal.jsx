import React, { useCallback, useMemo, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { attendanceMakeupAPI, messagesAPI } from '../../services/api';
import { useToast } from '../../utils/useToast';
import {
  buildAttendanceMakeupDraft,
  getMakeupSessionSummary,
  pickAdminContactForMakeup,
} from '../../utils/attendanceMakeupRequest';
import {
  getMakeupPending,
  makeupPendingKey,
  markMakeupPending,
} from '../../utils/attendanceMakeupPendingStore';

/**
 * Popup yêu cầu điểm danh bù (GV → Admin).
 * Dùng từ Nhật ký giảng dạy; không thay thế nút trên thẻ HV.
 */
export default function AttendanceMakeupRequestModal({
  open,
  onClose,
  student,
  schedule,
  teacherName = 'Giảng viên',
  teacherId = '',
}) {
  const toast = useToast();
  const [sending, setSending] = useState(false);

  const summary = useMemo(
    () => getMakeupSessionSummary({ student, schedule }),
    [student, schedule],
  );

  const pendingKey = useMemo(() => makeupPendingKey({
    scheduleId: schedule?._id || schedule?.id,
    studentId: student?._id || student?.id,
    date: schedule?.date,
    course: schedule?.course || schedule?.courseName || student?.course,
  }), [schedule, student]);

  const alreadyPending = Boolean(
    schedule?.makeupRequestPending
    || (pendingKey && getMakeupPending(pendingKey)),
  );

  const handleSend = useCallback(async () => {
    if (alreadyPending || sending) return;
    setSending(true);
    try {
      const draft = buildAttendanceMakeupDraft({
        student,
        schedule,
        teacherName,
      });
      const scheduleId = String(schedule?._id || schedule?.id || '').trim();
      if (scheduleId) {
        const created = await attendanceMakeupAPI.create({
          scheduleId,
          requestType: 'makeup',
          reason: draft,
        });
        if (created?.code === 'MAKEUP_REQUEST_ALREADY_PENDING') {
          if (pendingKey) {
            markMakeupPending(pendingKey, {
              scheduleId,
              studentId: String(student?._id || student?.id || ''),
            });
          }
          onClose?.();
          toast.info('Buổi học này đã được gửi yêu cầu điểm danh bù cho Admin trước đó.');
          return;
        }
        if (created && created.success === false) {
          throw new Error(created.message || 'Không lưu được yêu cầu điểm danh bù');
        }
      }
      let peer = { id: 'admin', name: 'Admin', role: 'admin', adminRole: 'SUPER_ADMIN' };
      try {
        const res = await messagesAPI.getContacts();
        if (res?.success) {
          peer = pickAdminContactForMakeup(res.data || []);
        }
      } catch {
        /* fallback admin mailbox */
      }
      await messagesAPI.send({
        senderId: teacherId || 'teacher',
        senderName: teacherName,
        senderRole: 'teacher',
        receiverId: String(peer.id),
        receiverName: peer.name || 'Admin',
        receiverRole: peer.role || 'admin',
        content: draft,
        messageType: 'text',
      });
      if (pendingKey) {
        markMakeupPending(pendingKey, {
          scheduleId: String(schedule?._id || schedule?.id || ''),
          studentId: String(student?._id || student?.id || ''),
        });
      }
      onClose?.();
      toast.success('Đã gửi yêu cầu điểm danh bù tới Admin.');
    } catch (err) {
      toast.error(err?.message || 'Không gửi được yêu cầu. Thử lại sau.');
    } finally {
      setSending(false);
    }
  }, [
    alreadyPending,
    sending,
    student,
    schedule,
    teacherName,
    teacherId,
    pendingKey,
    onClose,
    toast,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex flex-col items-center justify-center z-[200] p-3 sm:p-4 animate-in fade-in duration-300"
      role="presentation"
      onClick={() => !sending && onClose?.()}
    >
      <div
        className="bg-white rounded-3xl size-[min(92vw,88dvh,30rem)] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-300 border border-white"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-4 sm:px-5 text-white flex justify-between items-start gap-3">
          <div>
            <h3 className="font-black text-lg  tracking-tight">Điểm danh bù</h3>
            <p className="text-amber-50 text-xs font-bold mt-1">Quá hạn cửa sổ điểm danh 1 giờ</p>
          </div>
          <button
            type="button"
            onClick={() => !sending && onClose?.()}
            className="hover:bg-white/10 p-2 rounded-2xl transition-all shrink-0"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 p-4 sm:p-5 space-y-3 text-sm overflow-y-auto">
          <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-3">
            <p className="text-[10px] font-black tracking-widest text-amber-700 mb-2">Thông tin buổi học</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              <p className="font-bold text-slate-800 col-span-2">HV: {summary.name}</p>
              {summary.course ? (
                <p className="text-slate-600 col-span-2">
                  Khóa: <span className="font-semibold text-blue-700">{summary.course}</span>
                </p>
              ) : null}
              {summary.total > 0 ? (
                <p className="text-slate-600">
                  Buổi: <span className="font-black">{summary.sessionNo}/{summary.total}</span>
                </p>
              ) : null}
              <p className="text-slate-600">
                Giờ: <span className="font-semibold">{summary.timeRange}</span>
              </p>
              <p className="text-slate-600 col-span-2">
                Lịch: <span className="font-semibold">{summary.dateLabel}</span>
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-slate-700 leading-relaxed">
            <p className="font-bold text-slate-900">Giảng viên lưu ý:</p>
            <p>Bạn chịu trách nhiệm về buổi học này.</p>
            <p>
              Admin sẽ liên hệ học viên để xác nhận học viên đã học buổi này chưa.
              Chỉ khi học viên đồng ý đã học, buổi này mới được tính cho giảng viên.
            </p>
          </div>
          {alreadyPending ? (
            <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              Đã gửi cho Admin - đang chờ Admin xét duyệt điểm danh bù.
            </p>
          ) : null}
        </div>
        <div className="bg-slate-50 px-4 py-3 sm:px-5 flex gap-3">
          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={sending}
            className="dew-btn-white flex-1 py-3 font-black text-slate-600 disabled:opacity-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending || alreadyPending}
            className="dew-btn-amber flex-[1.4] py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-black shadow-lg shadow-orange-200 transition-all hover:from-amber-600 hover:to-orange-700 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
            {alreadyPending ? 'Đã gửi cho Admin' : 'Gửi'}
          </button>
        </div>
      </div>
    </div>
  );
}
