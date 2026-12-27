import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { attendanceMakeupAPI, financeAPI, payrollAPI, teachersAPI } from '../../../services/api';
import CmsSelect from '../../ui/CmsSelect';
import { useToast } from '../../../utils/useToast';
import { useLanguage } from '../../../context/LanguageContext';

const STATUS_META = {
  draft: { label: 'Nháp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  pending_review: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Đã duyệt', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  partially_paid: { label: 'Trả một phần', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  paid: { label: 'Đã trả đủ', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  disputed: { label: 'Đang đối soát', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  adjusted: { label: 'Đã điều chỉnh', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  locked: { label: 'Đã khóa kỳ', cls: 'bg-slate-800 text-white border-slate-900' },
};

const MAKEUP_STATUS_META = {
  pending: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Đã duyệt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Đã từ chối', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const REQUEST_TYPE_LABELS = {
  makeup: 'Học bù / Điểm danh bù',
  substitute: 'Dạy thay',
  late_attendance: 'Chốt muộn',
};

function currentVnMonth() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 7);
}

function fmtMoney(v) {
  return `${(Number(v) || 0).toLocaleString('vi-VN')}đ`;
}

function assertOk(res, fallback) {
  if (res && res.success === false) {
    throw new Error(res.message || fallback);
  }
  return res;
}

export default function AdminPayrollReconciliationPanel({ branchId = 'all', canManage = false }) {
  const { tr } = useLanguage();
  const toast = useToast();
  const [subTab, setSubTab] = useState('payroll');
  const [month, setMonth] = useState(currentVnMonth);
  const [statusFilter, setStatusFilter] = useState('all');

  // Payroll statements state
  const [teachers, setTeachers] = useState([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [statements, setStatements] = useState([]);
  const [loadingPayroll, setLoadingPayroll] = useState(false);
  const [actionBusyId, setActionBusyId] = useState('');

  // Inline modal/action state (pay, adjust, dispute)
  const [activeAction, setActiveAction] = useState(null); // { type: 'pay'|'adjust'|'dispute', statement }
  const [formAmount, setFormAmount] = useState('');
  const [formReason, setFormReason] = useState('');
  const [formMethod, setFormMethod] = useState('bank_transfer');

  // 4-way reconciliation state
  const [recon, setRecon] = useState(null);
  const [loadingRecon, setLoadingRecon] = useState(false);

  // Makeup requests state
  const [makeupStatus, setMakeupStatus] = useState('pending');
  const [makeupRequests, setMakeupRequests] = useState([]);
  const [loadingMakeup, setLoadingMakeup] = useState(false);
  const [reviewNoteById, setReviewNoteById] = useState({});

  const loadTeachers = useCallback(async () => {
    try {
      const list = await teachersAPI.getAll(branchId && branchId !== 'all' ? { branchId } : {});
      const rows = Array.isArray(list) ? list : (list?.data || []);
      setTeachers(rows);
      if (rows.length > 0 && !selectedTeacherId) {
        setSelectedTeacherId(String(rows[0]._id || rows[0].id || ''));
      }
    } catch {
      /* non-fatal; teachers dropdown can still remain empty */
    }
  }, [branchId, selectedTeacherId]);

  const loadStatements = useCallback(async () => {
    setLoadingPayroll(true);
    try {
      const res = assertOk(
        await payrollAPI.getAll({ month, branchId, status: statusFilter }),
        tr('Không tải được danh sách bảng lương'),
      );
      setStatements(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error(tr(err?.message || 'Lỗi tải bảng lương tháng'));
    } finally {
      setLoadingPayroll(false);
    }
  }, [month, branchId, statusFilter, toast, tr]);

  const loadReconciliation = useCallback(async () => {
    setLoadingRecon(true);
    try {
      const res = assertOk(
        await financeAPI.reconciliation4Way({ branchId, month }),
        tr('Không tải được dữ liệu đối soát 4 nguồn'),
      );
      setRecon(res?.data || res || null);
    } catch (err) {
      toast.error(tr(err?.message || 'Lỗi tải đối soát 4 nguồn'));
    } finally {
      setLoadingRecon(false);
    }
  }, [branchId, month, toast, tr]);

  const loadMakeupRequests = useCallback(async () => {
    setLoadingMakeup(true);
    try {
      const res = assertOk(
        await attendanceMakeupAPI.getAll({ status: makeupStatus, branchId }),
        tr('Không tải được yêu cầu điểm danh bù'),
      );
      setMakeupRequests(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error(tr(err?.message || 'Lỗi tải yêu cầu điểm danh bù'));
    } finally {
      setLoadingMakeup(false);
    }
  }, [makeupStatus, branchId, toast, tr]);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  useEffect(() => {
    if (subTab === 'payroll') loadStatements();
    else if (subTab === 'reconcile4way') loadReconciliation();
    else if (subTab === 'makeup') loadMakeupRequests();
  }, [subTab, loadStatements, loadReconciliation, loadMakeupRequests]);

  const handleGenerate = async () => {
    if (!selectedTeacherId || !month) {
      toast.error(tr('Chọn giảng viên và tháng cần tạo bảng lương'));
      return;
    }
    setActionBusyId('generate');
    try {
      assertOk(
        await payrollAPI.generate({ teacherId: selectedTeacherId, month }),
        tr('Tạo bảng lương thất bại'),
      );
      toast.success(tr(`Đã tạo/cập nhật bảng lương tháng ${month}`));
      await loadStatements();
    } catch (err) {
      toast.error(tr(err?.message || 'Không thể tạo bảng lương'));
    } finally {
      setActionBusyId('');
    }
  };

  const runStatementAction = async (id, fn, okMsg) => {
    setActionBusyId(id);
    try {
      assertOk(await fn(), tr('Thao tác bảng lương thất bại'));
      toast.success(tr(okMsg));
      setActiveAction(null);
      await loadStatements();
    } catch (err) {
      toast.error(tr(err?.message || 'Thao tác thất bại'));
    } finally {
      setActionBusyId('');
    }
  };

  const handleSubmitModalAction = async (e) => {
    e.preventDefault();
    if (!activeAction?.statement) return;
    const st = activeAction.statement;
    const id = String(st._id || st.id);
    if (activeAction.type === 'pay') {
      const amt = Number(formAmount);
      if (!amt || amt <= 0) {
        toast.error(tr('Nhập số tiền chi trả hợp lệ'));
        return;
      }
      const idempotencyKey = `pay-${id}-${amt}-${Date.now()}`;
      await runStatementAction(
        id,
        () => payrollAPI.pay(id, { amount: amt, paymentMethod: formMethod, note: formReason, idempotencyKey }),
        'Đã ghi nhận chi trả lương giảng viên',
      );
    } else if (activeAction.type === 'adjust') {
      const amt = Number(formAmount);
      if (!Number.isFinite(amt) || amt === 0) {
        toast.error(tr('Số tiền điều chỉnh phải khác 0 (dương: thưởng/cộng, âm: khấu trừ)'));
        return;
      }
      if (!formReason.trim()) {
        toast.error(tr('Vui lòng nhập lý do điều chỉnh'));
        return;
      }
      await runStatementAction(
        id,
        () => payrollAPI.adjust(id, { amount: amt, reason: formReason.trim() }),
        'Đã lưu điều chỉnh bảng lương',
      );
    } else if (activeAction.type === 'dispute') {
      if (!formReason.trim()) {
        toast.error(tr('Vui lòng nhập lý do đối soát / tranh chấp'));
        return;
      }
      await runStatementAction(
        id,
        () => payrollAPI.dispute(id, { reason: formReason.trim() }),
        'Đã chuyển bảng lương sang trạng thái đối soát',
      );
    }
  };

  const handleReviewMakeup = async (reqDoc, decision) => {
    const id = String(reqDoc._id || reqDoc.id);
    setActionBusyId(id);
    try {
      assertOk(
        await attendanceMakeupAPI.review(id, {
          decision,
          reviewNote: reviewNoteById[id] || '',
          finalizeAttendance: decision === 'approve',
        }),
        tr('Không thể xử lý yêu cầu'),
      );
      toast.success(tr(decision === 'approve' ? 'Đã duyệt & chốt điểm danh bù' : 'Đã từ chối yêu cầu điểm danh bù'));
      await loadMakeupRequests();
    } catch (err) {
      toast.error(tr(err?.message || 'Lỗi duyệt yêu cầu'));
    } finally {
      setActionBusyId('');
    }
  };

  const statementTotals = useMemo(() => statements.reduce(
    (acc, s) => ({
      net: acc.net + (Number(s.netPayableAmount ?? s.calculatedAmount) || 0),
      paid: acc.paid + (Number(s.paidAmount) || 0),
      remaining: acc.remaining + (Number(s.remainingAmount) || 0),
    }),
    { net: 0, paid: 0, remaining: 0 },
  ), [statements]);

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
            {tr('Quản trị Lương GV, Đối soát 4 nguồn & Duyệt Điểm danh bù')}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr('Chu trình bảng lương 8 trạng thái, đối soát chéo Lịch học – Bảng lương – Học phí – Sổ cái và yêu cầu điểm danh bù.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-2xl">
          {[
            { id: 'payroll', label: 'Bảng lương 8 trạng thái', icon: FileSpreadsheet },
            { id: 'reconcile4way', label: 'Đối soát 4 nguồn', icon: Scale },
            { id: 'makeup', label: 'Điểm danh bù', icon: ClipboardCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  active ? 'bg-white text-slate-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon size={14} />
                {tr(tab.label)}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'payroll' && (
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 bg-slate-50/80 border border-slate-200/70 rounded-2xl p-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">{tr('Tháng lương')}</label>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">{tr('Trạng thái')}</label>
                <CmsSelect
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 !py-1.5 text-xs font-bold text-slate-800"
                >
                  <option value="all">{tr('Tất cả 8 trạng thái')}</option>
                  {Object.entries(STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>{tr(v.label)}</option>
                  ))}
                </CmsSelect>
              </div>
              <button
                type="button"
                onClick={loadStatements}
                disabled={loadingPayroll}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw size={13} className={loadingPayroll ? 'animate-spin' : ''} /> {tr('Làm mới')}
              </button>
            </div>

            {canManage && (
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">{tr('Giảng viên')}</label>
                  <CmsSelect
                    value={selectedTeacherId}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 !py-1.5 text-xs font-bold text-slate-800 max-w-[210px]"
                  >
                    <option value="">{tr('-- Chọn giảng viên --')}</option>
                    {teachers.map((t) => (
                      <option key={String(t._id || t.id)} value={String(t._id || t.id)}>
                        {t.name}
                      </option>
                    ))}
                  </CmsSelect>
                </div>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={actionBusyId === 'generate'}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-600 text-white px-3.5 py-1.5 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  <Plus size={14} /> {tr('Tạo / Đồng bộ bảng lương')}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5">
              <span className="text-slate-500 font-semibold">{tr(`Tổng phải trả (${statements.length} kỳ)`)}</span>
              <p className="text-base font-black text-slate-900 tabular-nums mt-0.5">{fmtMoney(statementTotals.net)}</p>
            </div>
            <div className="rounded-2xl bg-slate-100/70 border border-slate-200/70 px-3.5 py-2.5">
              <span className="text-emerald-700 font-semibold">{tr('Đã thanh toán')}</span>
              <p className="text-base font-black text-slate-700 tabular-nums mt-0.5">{fmtMoney(statementTotals.paid)}</p>
            </div>
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200/70 px-3.5 py-2.5">
              <span className="text-amber-700 font-semibold">{tr('Còn lại cần chi')}</span>
              <p className="text-base font-black text-amber-700 tabular-nums mt-0.5">{fmtMoney(statementTotals.remaining)}</p>
            </div>
          </div>

          {activeAction && (
            <form
              onSubmit={handleSubmitModalAction}
              className="rounded-2xl border border-slate-200 bg-slate-100/60 p-3.5 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold text-slate-700">
                  {activeAction.type === 'pay' && `${tr('Chi trả lương')} — ${activeAction.statement.teacherName} (${activeAction.statement.month})`}
                  {activeAction.type === 'adjust' && `${tr('Điều chỉnh lương')} — ${activeAction.statement.teacherName}`}
                  {activeAction.type === 'dispute' && `${tr('Mở đối soát')} — ${activeAction.statement.teacherName}`}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveAction(null)}
                  className="text-slate-500 hover:text-slate-800 font-bold"
                >
                  {tr('Đóng')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {activeAction.type !== 'dispute' && (
                  <input
                    type="number"
                    placeholder={tr(activeAction.type === 'pay' ? 'Số tiền chi trả (VNĐ)' : 'Số tiền +/- (VNĐ)')}
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold"
                  />
                )}
                {activeAction.type === 'pay' && (
                  <CmsSelect
                    value={formMethod}
                    onChange={(e) => setFormMethod(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 !py-1.5 font-bold"
                  >
                    <option value="bank_transfer">{tr('Chuyển khoản')}</option>
                    <option value="cash">{tr('Tiền mặt')}</option>
                    <option value="vietqr">VietQR</option>
                  </CmsSelect>
                )}
                <input
                  type="text"
                  placeholder={tr(activeAction.type === 'pay' ? 'Ghi chú chứng từ (tuỳ chọn)' : 'Lý do bắt buộc')}
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold sm:col-span-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={!!actionBusyId}
                  className="rounded-xl bg-red-600 hover:bg-red-600 text-white px-4 py-1.5 font-bold cursor-pointer"
                >
                  {tr('Xác nhận')}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-slate-200/80 rounded-2xl">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[11px]">
                <tr>
                  <th className="text-left px-3 py-2.5">{tr('Giảng viên / Kỳ')}</th>
                  <th className="text-right px-3 py-2.5">{tr('Số buổi')}</th>
                  <th className="text-right px-3 py-2.5">{tr('Thực nhận')}</th>
                  <th className="text-right px-3 py-2.5">{tr('Đã trả')}</th>
                  <th className="text-right px-3 py-2.5">{tr('Còn lại')}</th>
                  <th className="text-center px-3 py-2.5">{tr('Trạng thái')}</th>
                  <th className="text-right px-3 py-2.5">{tr('Thao tác')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {statements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-400">
                      {tr(loadingPayroll ? 'Đang tải bảng lương...' : 'Chưa có bảng lương nào trong kỳ đã chọn.')}
                    </td>
                  </tr>
                ) : statements.map((st) => {
                  const id = String(st._id || st.id);
                  const meta = STATUS_META[st.status] || { label: st.status, cls: 'bg-slate-100 text-slate-700' };
                  const busy = actionBusyId === id;
                  return (
                    <tr key={id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-slate-900">{st.teacherName || tr('Giảng viên')}</p>
                        <p className="text-[11px] text-slate-500">{tr('Period')} {st.month}</p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{st.sessionsCount ?? st.totalSessions ?? 0}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">{fmtMoney(st.netPayableAmount ?? st.calculatedAmount)}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-700 tabular-nums">{fmtMoney(st.paidAmount)}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-amber-700 tabular-nums">{fmtMoney(st.remainingAmount)}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${meta.cls}`}>
                          {tr(meta.label)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {canManage && st.status !== 'locked' && (
                          <div className="inline-flex flex-wrap justify-end gap-1">
                            {st.status === 'draft' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => runStatementAction(id, () => payrollAPI.submit(id), 'Đã gửi duyệt bảng lương')}
                                className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-bold hover:bg-amber-100 cursor-pointer"
                              >
                                {tr('Gửi duyệt')}
                              </button>
                            )}
                            {['draft', 'pending_review', 'disputed', 'adjusted'].includes(st.status) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => runStatementAction(id, () => payrollAPI.approve(id, {}), 'Đã phê duyệt bảng lương')}
                                className="px-2 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 font-bold hover:bg-sky-100 cursor-pointer"
                              >
                                {tr('Duyệt')}
                              </button>
                            )}
                            {['approved', 'partially_paid', 'adjusted'].includes(st.status) && (Number(st.remainingAmount) || 0) > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setFormAmount(String(st.remainingAmount || st.netPayableAmount || st.calculatedAmount || 0));
                                  setFormReason('');
                                  setFormMethod('bank_transfer');
                                  setActiveAction({ type: 'pay', statement: st });
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-600 cursor-pointer"
                              >
                                <Banknote size={12} /> {tr('Chi trả')}
                              </button>
                            )}
                            {['draft', 'pending_review', 'approved', 'disputed', 'adjusted'].includes(st.status) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setFormAmount('');
                                  setFormReason('');
                                  setActiveAction({ type: 'adjust', statement: st });
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-bold hover:bg-slate-100 cursor-pointer"
                              >
                                <SlidersHorizontal size={12} /> {tr('Adjust')}
                              </button>
                            )}
                            {['pending_review', 'approved'].includes(st.status) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setFormReason('');
                                  setActiveAction({ type: 'dispute', statement: st });
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold hover:bg-rose-100 cursor-pointer"
                              >
                                {tr('Đối soát')}
                              </button>
                            )}
                            {st.status === 'paid' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => runStatementAction(id, () => payrollAPI.lock(id, {}), 'Đã khóa kỳ bảng lương')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 text-white font-bold hover:bg-red-600 cursor-pointer"
                              >
                                <Lock size={12} /> {tr('Khóa kỳ')}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'reconcile4way' && (
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
              />
              <button
                type="button"
                onClick={loadReconciliation}
                disabled={loadingRecon}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw size={13} className={loadingRecon ? 'animate-spin' : ''} /> {tr('Đối soát lại')}
              </button>
            </div>
            {recon?.monthLabel && (
              <span className="text-xs font-bold text-slate-500">{tr('Kỳ đối soát')}: {recon.monthLabel}</span>
            )}
          </div>

          {recon && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-slate-500 font-bold">{tr('1. Lịch dạy & Điểm danh')}</p>
                  <p className="text-base font-black text-slate-900 mt-1 tabular-nums">
                    {fmtMoney(recon.sources?.schedules?.earnedAmount)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {tr(`${recon.sources?.schedules?.payableCount || 0} buổi hợp lệ · ${recon.sources?.schedules?.unpaidSessionCount || 0} buổi chưa trả`)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-slate-500 font-bold">{tr('2. Bảng lương & Phiếu chi')}</p>
                  <p className="text-base font-black text-slate-700 mt-1 tabular-nums">
                    {fmtMoney(recon.sources?.payroll?.transactionsPaidTotal)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {tr(`${recon.sources?.payroll?.statementsCount || 0} bảng lương · ${recon.sources?.payroll?.phantomTxCount || 0} phiếu chi treo`)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-slate-500 font-bold">{tr('3. Ghi danh vs Hóa đơn')}</p>
                  <p className="text-base font-black text-slate-700 mt-1 tabular-nums">
                    {fmtMoney(recon.sources?.tuition?.invoiceIssuedTotal)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {tr('Lệch ghi danh/HĐ')}: {fmtMoney(recon.deltas?.enrollmentVsInvoice)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-slate-500 font-bold">{tr('4. Sổ cái kế toán (Ledger)')}</p>
                  <p className="text-base font-black text-slate-900 mt-1 tabular-nums">
                    {fmtMoney(recon.sources?.ledger?.teacherSalary)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {tr('Thu ròng')}: {fmtMoney(recon.sources?.ledger?.netRevenue)} · {tr('Lệch lương')}: {fmtMoney(recon.deltas?.txPaidVsLedgerSalary)}
                  </p>
                </div>
              </div>

              {Array.isArray(recon.anomalies) && recon.anomalies.length > 0 ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3 space-y-1.5">
                  <p className="text-xs font-extrabold text-rose-800 inline-flex items-center gap-1.5">
                    <AlertTriangle size={14} /> {tr(`Phát hiện ${recon.anomalies.length} cảnh báo lệch đối soát`)}
                  </p>
                  {recon.anomalies.map((a, idx) => (
                    <p key={`${a.type}-${idx}`} className="text-xs text-rose-700">
                      • [{a.type}] {a.message}
                    </p>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-100/70 px-3.5 py-2.5 text-xs font-bold text-slate-700 inline-flex items-center gap-2">
                  <CheckCircle2 size={15} /> {tr('Các nguồn dữ liệu trong kỳ đã khớp, chưa phát hiện sai lệch bất thường.')}
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200/80 rounded-2xl">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[11px]">
                    <tr>
                      <th className="text-left px-3 py-2">{tr('Giảng viên')}</th>
                      <th className="text-right px-3 py-2">{tr('Buổi hợp lệ')}</th>
                      <th className="text-right px-3 py-2">{tr('Công phát sinh')}</th>
                      <th className="text-right px-3 py-2">{tr('Bảng lương')}</th>
                      <th className="text-right px-3 py-2">{tr('Đã chi (TX)')}</th>
                      <th className="text-right px-3 py-2">{tr('Chênh lệch')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(recon.teachers || []).map((row) => (
                      <tr key={row.teacherId} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-bold text-slate-900">{row.teacherName}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{row.payableCount}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmtMoney(row.earnedAmount)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmtMoney(row.statementCalculated)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700 font-bold">{fmtMoney(row.transactionPaid)}</td>
                        <td className={`px-3 py-2 text-right tabular-nums font-bold ${row.deltaEarnedVsPaid !== 0 ? 'text-amber-700' : 'text-slate-500'}`}>
                          {fmtMoney(row.deltaEarnedVsPaid)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'makeup' && (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CmsSelect
              value={makeupStatus}
              onChange={(e) => setMakeupStatus(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 !py-1.5 text-xs font-bold text-slate-800"
            >
              <option value="pending">{tr('Chờ duyệt')}</option>
              <option value="approved">{tr('Đã duyệt')}</option>
              <option value="rejected">{tr('Đã từ chối')}</option>
              <option value="all">{tr('Tất cả')}</option>
            </CmsSelect>
            <button
              type="button"
              onClick={loadMakeupRequests}
              disabled={loadingMakeup}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw size={13} className={loadingMakeup ? 'animate-spin' : ''} /> {tr('Làm mới')}
            </button>
          </div>

          <div className="space-y-2.5">
            {makeupRequests.length === 0 ? (
              <p className="text-center py-8 text-xs text-slate-400">
                {tr(loadingMakeup ? 'Đang tải yêu cầu điểm danh bù...' : 'Không có yêu cầu điểm danh bù nào.')}
              </p>
            ) : makeupRequests.map((reqDoc) => {
              const id = String(reqDoc._id || reqDoc.id);
              const meta = MAKEUP_STATUS_META[reqDoc.status] || { label: reqDoc.status, cls: 'bg-slate-100 text-slate-700' };
              const busy = actionBusyId === id;
              return (
                <div key={id} className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 flex flex-col gap-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">{reqDoc.teacherName || tr('Giảng viên')}</span>
                      <span className="text-slate-400">•</span>
                      <span className="font-bold text-slate-700">{tr('Học viên:')} {reqDoc.studentName || tr('Học viên')}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                        {tr(REQUEST_TYPE_LABELS[reqDoc.requestType] || reqDoc.requestType)}
                      </span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${meta.cls}`}>
                      {tr(meta.label)}
                    </span>
                  </div>
                  {reqDoc.reason && (
                    <p className="text-slate-600 whitespace-pre-wrap">{reqDoc.reason}</p>
                  )}
                  {reqDoc.status === 'pending' && canManage && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder={tr('Ghi chú duyệt / lý do từ chối...')}
                        value={reviewNoteById[id] || ''}
                        onChange={(e) => setReviewNoteById((prev) => ({ ...prev, [id]: e.target.value }))}
                        className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewMakeup(reqDoc, 'approve')}
                        className="inline-flex items-center gap-1 rounded-xl bg-red-600 hover:bg-red-600 text-white px-3 py-1.5 font-bold cursor-pointer"
                      >
                        <CheckCircle2 size={13} /> {tr('Duyệt & chốt bù')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewMakeup(reqDoc, 'reject')}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 font-bold cursor-pointer"
                      >
                        <XCircle size={13} /> {tr('Từ chối')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
