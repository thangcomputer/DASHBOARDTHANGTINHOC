import { createPortal } from 'react-dom';
import { X, Star, Award, Mic2, User } from 'lucide-react';
import { resolveAvatarUrl } from '../../utils/defaultAvatars';
import { voiceRegionLabel } from '../../constants/voiceRegions';
import { getDewSkillThemeAttr } from '../../utils/dewskillTheme';

/**
 * Modal thẻ GV khi HV bấm thông báo phân công.
 */
export default function StudentAssignedTeacherModal({ open, teacher, loading = false, onClose }) {
  if (!open) return null;

  const name = teacher?.name || 'Giảng viên';
  const specialty = teacher?.specialty || '';
  const age = teacher?.age;
  const avg = Number(teacher?.averageRating) || 0;
  const count = Number(teacher?.ratingCount) || 0;
  const region = voiceRegionLabel(teacher?.voiceRegion) || 'Chưa cập nhật';
  const accountTheme = getDewSkillThemeAttr();
  const avatarSrc = resolveAvatarUrl({
    avatar: teacher?.avatar,
    name,
    role: 'teacher',
    id: teacher?.id || teacher?._id,
  });

  const infoRows = [
    {
      label: 'Tuổi',
      value: age != null ? `${age} tuổi` : 'Chưa cập nhật',
      Icon: User,
      badgeCls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    },
    {
      label: 'Chuyên môn',
      value: specialty || 'Chưa cập nhật',
      Icon: Award,
      badgeCls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
      wrapValue: true,
    },
    {
      label: 'Đánh giá',
      value: count > 0 ? `${avg.toFixed(1)} / 5 · ${count} lượt` : 'Chưa có đánh giá',
      Icon: Star,
      badgeCls: 'bg-amber-50 text-amber-500 dark:bg-amber-950/40 dark:text-amber-400',
    },
    {
      label: 'Giọng',
      value: region,
      Icon: Mic2,
      badgeCls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    },
  ];

  const node = (
    <div
      className="fixed inset-0 z-[280] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assigned-teacher-title"
      data-theme="dewskill"
      data-account-theme={accountTheme}
    >
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-sm overflow-hidden rounded-[24px] border border-emerald-100/90 bg-white shadow-2xl dark:border-emerald-900/60 dark:bg-slate-900">
        <div className="flex items-start gap-3 px-5 py-4 border-b border-emerald-100/80 bg-gradient-to-r from-emerald-50/95 via-teal-50/60 to-white dark:border-slate-800 dark:from-emerald-950/50 dark:via-slate-900 dark:to-slate-900">
          <div className="w-12 h-12 rounded-2xl overflow-hidden bg-emerald-100/80 shrink-0 border border-emerald-200/80 shadow-xs dark:bg-emerald-950/60 dark:border-emerald-800/70">
            {avatarSrc ? (
              <img src={avatarSrc} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <User size={22} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold tracking-wide text-emerald-700 dark:text-emerald-400">Giảng viên phụ trách</p>
            <h2 id="assigned-teacher-title" className="font-extrabold text-slate-900 dark:text-slate-100 text-base truncate">
              {loading ? 'Đang tải…' : name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-emerald-100/80 text-slate-500 hover:text-emerald-700 transition-colors cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
            aria-label="Đóng"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 text-sm text-slate-700 dark:text-slate-200">
          {infoRows.map(({ label, value, Icon: RowIcon, badgeCls, wrapValue }) => (
            <div key={label} className="flex items-start gap-3">
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${badgeCls}`}>
                <RowIcon size={16} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-wide text-slate-400">{label}</p>
                <p className={`font-bold text-slate-900 dark:text-slate-100 ${wrapValue ? 'break-words' : ''}`}>{value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="dew-btn-primary btn-droplet w-full min-h-[44px] px-5 py-2.5 text-sm font-extrabold text-white cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return node;
  return createPortal(node, document.body);
}
