import React from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';

/** Confirm delete student or teacher. */
export default function ConfirmDeleteEntityModal({ modal, onCancel, onConfirm, isSubmitting }) {
  const { tr } = useLanguage();
  if (!modal) return null;
  return (
    <>
      <div className="cms-sheet-backdrop" onClick={onCancel} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('Xác nhận xoá')}
        className="cms-sheet w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cms-sheet-handle md:hidden" aria-hidden="true" />
        <div className="cms-sheet-header">
          <span className="cms-sheet-header__side bg-red-50 text-red-600" aria-hidden="true">
            <Trash2 size={18} />
          </span>
          <h3 className="cms-sheet-header__title">{tr('Xác nhận xoá')}</h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng"
            className="cms-sheet-header__side bg-slate-50 text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        <div className="cms-sheet-body space-y-4">
          <p className="text-center text-[12px] text-slate-500">
            {tr(modal.type === 'teacher' ? 'Giảng viên' : 'Học viên')}
          </p>
          <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-center">
            <p className="text-red-800 font-semibold text-base">{modal.name || 'Học viên'}</p>
            <div className="flex items-center justify-center gap-2 mt-2 flex-wrap text-[12px] text-red-700">
              {modal.code && (
                <span className="px-2 py-0.5 rounded-md bg-red-100/80 border border-red-200 font-medium">
                  {tr('Mã:')} {modal.code}
                </span>
              )}
              {modal.phone && (
                <span className="px-2 py-0.5 rounded-md bg-red-100/80 border border-red-200">
                  {tr('SĐT:')} {modal.phone}
                </span>
              )}
              {modal.course && (
                <span className="px-2 py-0.5 rounded-md bg-red-100/80 border border-red-200">
                  {tr('Khóa:')} {modal.course}
                </span>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-amber-800 text-sm font-semibold flex items-center gap-2">
              <AlertTriangle size={16} />
              {tr('Hành động này không thể hoàn tác!')}
            </p>
            <p className="text-amber-700 text-[12px] mt-1">
              {tr('Tất cả dữ liệu liên quan sẽ bị xoá vĩnh viễn.')}
            </p>
          </div>
        </div>
        <div className="cms-sheet-footer">
          <button type="button" onClick={onCancel} className="cms-btn cms-btn-outline">{tr('Huỷ bỏ')}</button>
          <button type="button" onClick={onConfirm} className="cms-btn cms-btn-primary" disabled={isSubmitting}>
            <Trash2 size={16} /> {tr('Xoá ngay')}
          </button>
        </div>
      </div>
    </>
  );
}
