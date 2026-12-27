import React, { useEffect, useMemo, useState } from 'react';
import CmsSelect from '../../ui/CmsSelect';
import {
  Edit3, X, Save, KeyRound, CreditCard, MapPin, DollarSign, Star, CalendarCheck,
} from 'lucide-react';
import { BankSelect } from '../../BankSelect';
import TeacherScheduleHistoryPanel from '../../TeacherScheduleHistoryPanel';
import { useData } from '../../../context/DataContext';
import { useLanguage } from '../../../context/LanguageContext';
import { apiFetch } from '../../../services/api';
import { toBranchId } from '../../../utils/branchIds';
import CourseSubjectSelector from './CourseSubjectSelector';
import { formatSubjectIdsAsSpecialty, resolveTeacherSubjectIds } from '../../../utils/examSubjects';
import {
  formatHoaHong,
  STAR_BONUS_AMOUNT,
  STAR_BONUS_MIN_STARS,
  STAR_BONUS_MIN_STUDENTS,
} from '../../../utils/teacherCommission';
import { VOICE_REGION_OPTIONS } from '../../../constants/voiceRegions';

const SALARY_PRESETS = [100000, 130000, 150000, 180000];

export default function EditTeacherModal({
  editTeacher, setEditTeacher, onClose, onSave, onResetPassword, isSuperAdmin, safeBranches,
  getTeacherRating,
}) {
  const { examSubjectsCatalog } = useData() || {};
  const { tr } = useLanguage();
  const [loadedBranches, setLoadedBranches] = useState(null);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesError, setBranchesError] = useState('');

  useEffect(() => {
    if (!isSuperAdmin) return undefined;
    let cancelled = false;
    setBranchesLoading(true);
    setBranchesError('');
    apiFetch('/branches/all')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result?.success) {
          throw new Error(result?.message || 'Không tải được danh sách chi nhánh');
        }
        if (!cancelled) {
          setLoadedBranches(Array.isArray(result.data) ? result.data : []);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setBranchesError(error.message || 'Không tải được danh sách chi nhánh');
        }
      })
      .finally(() => {
        if (!cancelled) setBranchesLoading(false);
      });
    return () => { cancelled = true; };
  }, [isSuperAdmin]);

  useEffect(() => {
    if (!editTeacher) return;
    const hasIds = Array.isArray(editTeacher.subjectIds) && editTeacher.subjectIds.length > 0;
    if (hasIds) {
      const expected = formatSubjectIdsAsSpecialty(editTeacher.subjectIds, examSubjectsCatalog);
      if (expected && expected !== editTeacher.specialty) {
        setEditTeacher((p) => (p ? { ...p, specialty: expected } : p));
      }
      return;
    }
    const resolved = resolveTeacherSubjectIds(editTeacher, examSubjectsCatalog);
    if (!resolved.length) return;
    setEditTeacher((prev) => {
      if (!prev || (Array.isArray(prev.subjectIds) && prev.subjectIds.length > 0)) return prev;
      return {
        ...prev,
        subjectIds: resolved,
        specialty: formatSubjectIdsAsSpecialty(resolved, examSubjectsCatalog) || prev.specialty,
      };
    });
  }, [editTeacher?.id, editTeacher?._id, examSubjectsCatalog, setEditTeacher]);

  const rating = useMemo(() => {
    if (!editTeacher || typeof getTeacherRating !== 'function') return null;
    return getTeacherRating(editTeacher.id || editTeacher._id, editTeacher);
  }, [editTeacher, getTeacherRating]);

  if (!editTeacher) return null;

  const isHistory = editTeacher._tab === 'history';
  const salary = Number(editTeacher.baseSalaryPerSession) || 0;
  const avg = Number(rating?.avg) || 0;
  const count = Number(rating?.count) || 0;
  const currentBranchId = toBranchId(editTeacher.branchId);
  const branchSource = loadedBranches?.length
    ? loadedBranches
    : (safeBranches?.length ? safeBranches : loadedBranches || []);
  const branches = branchSource.filter((branch) => (
    branch
    && (branch.isActive !== false || toBranchId(branch) === currentBranchId)
  ));
  const currentBranchObject = editTeacher.branchId && typeof editTeacher.branchId === 'object'
    ? editTeacher.branchId
    : null;
  const hasCurrentBranchOption = currentBranchId
    && branches.some((branch) => toBranchId(branch) === currentBranchId);

  return (
    <>
      <div className="cms-sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('Hồ sơ giảng viên')}
        className="cms-sheet cms-sheet--wide cms-sheet--compact cms-sheet--teacher-form w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cms-sheet-handle md:hidden" aria-hidden="true" />
        <div className="cms-sheet-header">
          <span className="cms-sheet-header__side bg-sky-50 text-sky-600" aria-hidden="true">
            {isHistory ? <CalendarCheck size={18} /> : <Edit3 size={18} />}
          </span>
          <div className="min-w-0 px-1 text-center">
            <h3 className="cms-sheet-header__title">
              {tr(isHistory ? 'Lịch sử sắp lịch' : 'Hồ sơ giảng viên')}
            </h3>
            {editTeacher.name && (
              <p className="text-xs text-slate-500 mt-0.5 truncate">{editTeacher.name}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="cms-sheet-header__side bg-slate-50 text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cms-sheet-body">
          {isHistory ? (
            <TeacherScheduleHistoryPanel teacherId={editTeacher.id || editTeacher._id} />
          ) : (
            <div className="space-y-4">
              {/* 1. Cá nhân */}
              <section>
                <div className="cms-step">
                  <span className="cms-step__num">1</span>
                  <span className="cms-step__label">{tr('Thông tin cá nhân')}</span>
                </div>
                <div className="cms-form space-y-2.5">
                  <div className="cms-form-row">
                    <div>
                      <label className="cms-label">{tr('Họ tên')}</label>
                      <input
                        type="text"
                        value={editTeacher.name || ''}
                        onChange={(e) => setEditTeacher((p) => ({ ...p, name: e.target.value }))}
                        className="cms-input"
                      />
                    </div>
                    <div>
                      <label className="cms-label">{tr('SĐT / Zalo')}</label>
                      <input
                        type="text"
                        value={editTeacher.phone || ''}
                        onChange={(e) => setEditTeacher((p) => ({ ...p, phone: e.target.value }))}
                        className="cms-input font-mono"
                      />
                    </div>
                  </div>
                  <div className="cms-form-row">
                    <div>
                      <label className="cms-label">Email</label>
                      <input
                        type="email"
                        value={editTeacher.email || ''}
                        onChange={(e) => setEditTeacher((p) => ({ ...p, email: e.target.value }))}
                        className="cms-input"
                        placeholder="email@example.com"
                      />
                    </div>
                    <div>
                      <label className="cms-label">{tr('Tuổi')}</label>
                      <input
                        type="number"
                        min="18"
                        max="100"
                        value={editTeacher.age ?? ''}
                        onChange={(e) => setEditTeacher((p) => ({ ...p, age: e.target.value }))}
                        className="cms-input"
                        placeholder={tr('Ví dụ: 30')}
                      />
                    </div>
                    <div>
                      <label className="cms-label">{tr('Ngày vào làm')}</label>
                      <input
                        type="date"
                        value={editTeacher.startDate ? new Date(editTeacher.startDate).toISOString().split('T')[0] : ''}
                        onChange={(e) => setEditTeacher((p) => ({ ...p, startDate: e.target.value }))}
                        className="cms-input"
                      />
                    </div>
                  </div>
                  <div className="cms-form-row">
                    <div>
                      <label className="cms-label">{tr('Địa chỉ')}</label>
                      <input
                        type="text"
                        value={editTeacher.address || ''}
                        onChange={(e) => setEditTeacher((p) => ({ ...p, address: e.target.value }))}
                        className="cms-input"
                        placeholder={tr('Nhập địa chỉ...')}
                      />
                    </div>
                    <div>
                      <label className="cms-label">{tr('Giọng (vùng miền)')}</label>
                      <CmsSelect
                        value={editTeacher.voiceRegion || ''}
                        onChange={(e) => setEditTeacher((p) => ({ ...p, voiceRegion: e.target.value }))}
                        className="cms-input cursor-pointer"
                      >
                        <option value="">- {tr('Chưa chọn')} -</option>
                        {VOICE_REGION_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </CmsSelect>
                    </div>
                  </div>
                  <div>
                    <label className="cms-label">{tr('Giới thiệu (Bio)')}</label>
                    <input
                      type="text"
                      value={editTeacher.bio || ''}
                      onChange={(e) => setEditTeacher((p) => ({ ...p, bio: e.target.value }))}
                      className="cms-input"
                      placeholder={tr('Kinh nghiệm, bằng cấp...')}
                    />
                  </div>
                </div>
              </section>

              {/* 2. Công việc */}
              <section>
                <div className="cms-step">
                  <span className="cms-step__num cms-step__num--muted">2</span>
                  <span className="cms-step__label">{tr('Chuyên môn & trạng thái')}</span>
                </div>
                <div className="cms-form space-y-2.5">
                  <CourseSubjectSelector
                    catalog={examSubjectsCatalog}
                    value={editTeacher.subjectIds || []}
                    accent="red"
                    onChange={(ids) => setEditTeacher((p) => ({
                      ...p,
                      subjectIds: ids,
                      specialty: formatSubjectIdsAsSpecialty(ids, examSubjectsCatalog),
                    }))}
                  />

                  <div className="cms-form-row">
                    <div>
                      <label className="cms-label">{tr('Trạng thái duyệt')}</label>
                      <CmsSelect
                        value={String(editTeacher.status || 'inactive').toLowerCase()}
                        className="cms-input"
                        disabled
                      >
                        <option value="inactive">{tr('Chưa cấp quyền')}</option>
                        <option value="pending">{tr('Cấp quyền thi (chờ làm bài)')}</option>
                        <option value="active">{tr('Đã cấp quyền (Active)')}</option>
                        <option value="locked">{tr('Đã khóa')}</option>
                        <option value="suspended">{tr('Tạm ngưng quyền giảng dạy')}</option>
                      </CmsSelect>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {tr('Dùng menu thao tác để cấp, tạm ngưng hoặc khôi phục quyền giảng dạy.')}
                      </p>
                    </div>
                    <div>
                      <label className="cms-label flex items-center gap-1">
                        <MapPin size={12} /> {tr('Chi nhánh')}
                      </label>
                      {isSuperAdmin ? (
                        <>
                          <CmsSelect
                            value={currentBranchId}
                            onChange={(e) => {
                              const id = e.target.value;
                              const b = branches.find((x) => toBranchId(x) === String(id));
                              setEditTeacher((p) => ({
                                ...p,
                                branchId: id,
                                branchCode: b?.code || '',
                              }));
                            }}
                            className="cms-input"
                          >
                            <option value="">- {tr('Chưa phân chi nhánh')} -</option>
                            {currentBranchId && !hasCurrentBranchOption && (
                              <option value={currentBranchId}>
                                {currentBranchObject?.name || editTeacher.branchCode || `Chi nhánh ${currentBranchId}`}
                              </option>
                            )}
                            {branches.map((b) => (
                              <option key={toBranchId(b)} value={toBranchId(b)}>
                                {b.name}{b.code ? ` (${b.code})` : ''}
                              </option>
                            ))}
                          </CmsSelect>
                          {branchesLoading && branches.length === 0 && (
                            <p className="mt-1 text-xs text-slate-500">{tr('Đang tải danh sách chi nhánh…')}</p>
                          )}
                          {!branchesLoading && branches.length === 0 && (
                            <p className="mt-1 text-xs text-amber-600">
                              {branchesError || tr('Chưa có chi nhánh.')}
                            </p>
                          )}
                          {branchesError && branches.length > 0 && (
                            <p className="mt-1 text-xs text-amber-600">{branchesError}</p>
                          )}
                        </>
                      ) : (
                        <input
                          type="text"
                          readOnly
                          value={editTeacher.branchCode || tr('Chi nhánh hiện tại')}
                          className="cms-input opacity-70 cursor-not-allowed"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* 3. Lương */}
              <section>
                <div className="cms-step">
                  <span className="cms-step__num cms-step__num--muted">3</span>
                  <span className="cms-step__label">{tr('Lương cứng & thưởng sao')}</span>
                </div>
                <div className="cms-form space-y-2.5">
                  <div className="cms-form-row">
                    <div>
                      <label className="cms-label flex items-center gap-1.5">
                        <DollarSign size={12} /> {tr('Lương cứng / buổi')}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={salary || ''}
                        onChange={(e) => setEditTeacher((p) => ({
                          ...p,
                          baseSalaryPerSession: Number(e.target.value.replace(/\D/g, '')) || 0,
                        }))}
                        className="cms-input font-mono font-semibold tabular-nums"
                        placeholder="150000"
                      />
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {SALARY_PRESETS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setEditTeacher((p) => ({ ...p, baseSalaryPerSession: amt }))}
                            className={`text-xs font-semibold px-2 py-1 rounded-md border transition ${salary === amt
                                ? 'border-sky-400 bg-sky-50 text-sky-800'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                          >
                            {formatHoaHong(amt)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="cms-label flex items-center gap-1.5">
                        <Star size={12} className="text-amber-500 fill-amber-500" /> {tr('Thưởng sao / tháng (VNĐ)')}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editTeacher.customStarBonusAmount != null ? editTeacher.customStarBonusAmount : 200000}
                        onChange={(e) => setEditTeacher((p) => ({
                          ...p,
                          customStarBonusAmount: Number(e.target.value.replace(/\D/g, '')) || 0,
                        }))}
                        className="cms-input font-mono font-semibold tabular-nums"
                        placeholder="200000"
                      />
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {[100000, 200000, 300000, 500000].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setEditTeacher((p) => ({ ...p, customStarBonusAmount: amt }))}
                            className={`text-xs font-semibold px-2 py-1 rounded-md border transition ${(editTeacher.customStarBonusAmount ?? 200000) === amt
                                ? 'border-amber-400 bg-amber-50 text-amber-800'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                          >
                            {formatHoaHong(amt)}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {count > 0
                          ? <>{tr('Đánh giá HV:')} <strong className="text-amber-700">{avg}/5★</strong> ({count} {tr('đánh giá')})</>
                          : tr('Chưa có đánh giá từ HV')}
                      </p>
                    </div>

                  </div>
                </div>
              </section>

              {/* 4. Ngân hàng */}
              <section>
                <div className="cms-step">
                  <span className="cms-step__num cms-step__num--muted">4</span>
                  <span className="cms-step__label">{tr('Ngân hàng nhận lương')}</span>
                </div>
                <div className="cms-form space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
                  <div>
                    <label className="cms-label flex items-center gap-1.5">
                      <CreditCard size={12} /> {tr('Ngân hàng')}
                    </label>
                    <BankSelect
                      value={editTeacher.bankAccount?.bankCode || ''}
                      onChange={(bank) => setEditTeacher((p) => ({
                        ...p,
                        bankAccount: {
                          ...(p.bankAccount || {}),
                          bankCode: bank.bin,
                          bankName: bank.shortName,
                        },
                      }))}
                    />
                  </div>
                  <div className="cms-form-row">
                    <div>
                      <label className="cms-label">{tr('Số tài khoản')}</label>
                      <input
                        type="text"
                        value={editTeacher.bankAccount?.accountNumber || ''}
                        onChange={(e) => setEditTeacher((p) => ({
                          ...p,
                          bankAccount: {
                            ...(p.bankAccount || {}),
                            accountNumber: e.target.value.replace(/\D/g, ''),
                          },
                        }))}
                        className="cms-input font-mono"
                        placeholder="123456789"
                      />
                    </div>
                    <div>
                      <label className="cms-label">{tr('Chủ tài khoản')}</label>
                      <input
                        type="text"
                        value={editTeacher.bankAccount?.accountHolder || editTeacher.bankAccount?.accountName || ''}
                        onChange={(e) => setEditTeacher((p) => ({
                          ...p,
                          bankAccount: {
                            ...(p.bankAccount || {}),
                            accountHolder: e.target.value.toUpperCase(),
                            accountName: e.target.value.toUpperCase(),
                          },
                        }))}
                        className="cms-input "
                        placeholder="Nguyen Van A"
                      />
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>

        <div className={`cms-sheet-footer ${!isHistory ? 'cms-sheet-footer--triple' : ''}`}>
          <button type="button" onClick={onClose} className="cms-btn cms-btn-outline">
            {tr(isHistory ? 'Đóng' : 'Huỷ')}
          </button>
          {!isHistory && (
            <>
              <button
                type="button"
                onClick={() => onResetPassword?.(editTeacher.id || editTeacher._id, editTeacher.name)}
                className="cms-btn cms-btn-outline"
              >
                <KeyRound size={15} /> {tr('Cấp MK')}
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={!(Array.isArray(editTeacher.subjectIds) && editTeacher.subjectIds.filter(Boolean).length)}
                className="cms-btn cms-btn-primary"
              >
                <Save size={16} /> {tr('Lưu')}
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
