import { Star, X } from 'lucide-react';

/** Thẻ nhỏ mời đánh giá, thay cho bảng chặn màn hình. */
export default function MilestoneRatingCard({ milestone, teacherName = '', onOpen, onLater }) {
  const isCourseEnd = milestone !== 'lesson_1';
  return (
    <section aria-label="Mời đánh giá" className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <Star size={20} className="shrink-0 fill-amber-400 text-amber-500" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-extrabold text-slate-900">
          {isCourseEnd ? 'Khóa học của bạn thế nào?' : 'Buổi học đầu tiên thế nào?'}
        </h3>
        <p className="truncate text-xs font-semibold text-slate-600">
          {teacherName ? `Đánh giá ${isCourseEnd ? 'trung tâm và ' : ''}${teacherName}` : 'Chỉ mất khoảng 1 phút'}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="shrink-0 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-900 hover:bg-slate-100 cursor-pointer"
      >
        Đánh giá
      </button>
      <button
        type="button"
        onClick={onLater}
        aria-label="Để sau"
        title="Để sau"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
