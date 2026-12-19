import { BookOpen, Calendar } from 'lucide-react';
import { DuoButton } from '../duo';
import { meetLessonName } from '../../utils/meetJoin';

/**
 * Empty "Lịch học hôm nay" cho HV cổng miễn phí / gói Meet.
 * @param {'default'|'purchase'|'renew'} mode
 */
export default function MeetScheduleEmptyState({
  mode = 'default',
  freePortalUi = false,
  nextSchedule = null,
  sessionRange = '',
  formatDayLabel = (d) => d,
  nextMeet = null,
  onViewSchedule,
  onPurchaseMeet,
  onRenewMeet,
}) {
  if (mode === 'purchase') {
    if (freePortalUi) {
      return (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50/75 px-4 py-3.5">
          <div className="flex w-full items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100/90 text-emerald-600 shadow-2xs">
              <Calendar size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900">Hôm nay bạn chưa có buổi học trực tuyến nào</p>
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                Các khóa học có lịch kèm Google Meet sẽ tự động hiển thị tại đây.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onPurchaseMeet}
            className="dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
          >
            <BookOpen size={13} aria-hidden="true" />
            <span>Khám phá khóa có Meet</span>
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-col items-center justify-center p-4 text-center rounded-xl border border-dashed border-emerald-200/80 bg-emerald-50/30">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100/90 text-emerald-600 shadow-2xs">
          <BookOpen size={22} aria-hidden="true" />
        </div>
        <p className="mt-2.5 text-sm font-extrabold text-slate-900">Đăng ký khóa học</p>
        <p className="mt-1 max-w-sm text-xs font-medium text-slate-600">
          Khám phá danh mục khóa học GiaSuTinHoc24h để chọn lộ trình phù hợp, học thực hành và chấm điểm trực tiếp.
        </p>
        <DuoButton
          variant="primary"
          size="md"
          className="mt-3 !from-emerald-500 !to-emerald-700"
          icon={<BookOpen size={16} color="#FFFFFF" aria-hidden="true" />}
          label="Đăng ký khóa học"
          onClick={onPurchaseMeet}
        />
      </div>
    );
  }

  if (mode === 'renew') {
    return (
      <div className={`flex flex-col items-center justify-center p-4 text-center ${freePortalUi ? 'rounded-2xl bg-slate-50/75 border border-white py-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]' : 'rounded-xl border border-dashed border-orange-200 bg-orange-50/40'}`}>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 shadow-2xs">
          <Calendar size={22} aria-hidden="true" />
        </div>
        <p className="mt-2.5 text-sm font-extrabold text-slate-900">Gói Meet đã hết hạn</p>
        <p className="mt-1 max-w-sm text-xs font-medium text-slate-600">
          Gia hạn để tiếp tục nhận lịch học Meet và vào lớp cùng giảng viên.
        </p>
        {freePortalUi ? (
          <button
            type="button"
            onClick={onRenewMeet}
            className="dew-btn-primary mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <Calendar size={15} color="#FFFFFF" aria-hidden="true" /> Gia hạn ngay
          </button>
        ) : (
          <DuoButton
            variant="primary"
            size="md"
            className="mt-3"
            icon={<Calendar size={16} color="#FFFFFF" aria-hidden="true" />}
            label="Gia hạn ngay"
            onClick={onRenewMeet}
          />
        )}
      </div>
    );
  }

  if (freePortalUi) {
    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-slate-50/70 border border-white py-4 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-200/70 text-slate-500">
            <Calendar size={18} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-700">Hôm nay chưa có lịch Meet</p>
            {nextSchedule ? (
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                Lịch tới: <strong className="text-slate-800">{nextSchedule.title || nextSchedule.subject || 'Buổi học'}</strong>
                {' · '}
                {sessionRange} ({formatDayLabel(nextSchedule.date)})
              </p>
            ) : nextMeet ? (
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                Lịch Meet tới: <strong className="text-slate-800">{meetLessonName(nextMeet)}</strong>
                {' · '}
                {nextMeet.startTime}–{nextMeet.endTime} ({formatDayLabel(nextMeet.day)})
              </p>
            ) : null}
          </div>
        </div>
        {onViewSchedule ? (
          <DuoButton
            variant="secondary"
            size="sm"
            className="shrink-0"
            icon={<Calendar size={14} className="text-slate-600" aria-hidden="true" />}
            label="Xem lịch học"
            onClick={onViewSchedule}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Calendar size={18} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-700">Hôm nay không có lịch</p>
          {nextSchedule ? (
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Lịch tới: <strong className="text-slate-800">{nextSchedule.title || nextSchedule.subject || 'Buổi học'}</strong>
              {' · '}
              {sessionRange} ({formatDayLabel(nextSchedule.date)})
            </p>
          ) : nextMeet ? (
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Lịch Meet tới: <strong className="text-slate-800">{meetLessonName(nextMeet)}</strong>
              {' · '}
              {nextMeet.startTime}–{nextMeet.endTime} ({formatDayLabel(nextMeet.day)})
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-slate-400">Bạn có thể tự ôn luyện hoặc làm bài tập hôm nay nhé!</p>
          )}
        </div>
      </div>
      {onViewSchedule ? (
        <DuoButton
          variant="secondary"
          size="sm"
          className="shrink-0"
          icon={<Calendar size={14} className="text-slate-600" aria-hidden="true" />}
          label="Xem lịch học"
          onClick={onViewSchedule}
        />
      ) : null}
    </div>
  );
}
