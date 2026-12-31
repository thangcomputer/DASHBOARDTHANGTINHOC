import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, FileText, Loader2, Sparkles, Upload, X } from 'lucide-react';
import api from '../../../services/api';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import giaSuTinHoc24hClassApi from '../../../services/giaSuTinHoc24hClassApi';
import { useToast } from '../../../utils/useToast';
import { useLanguage } from '../../../context/LanguageContext';

const ACCEPTED_FILES = '.pdf,.docx,.xlsx,.xlsm,.xls,.pptx,.png,.jpg,.jpeg,.webp';
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const INPUT = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200';

const tr = (translate, text) => translate(text);

function lessonPathNodes(lesson) {
  return [
    {
      key: 'study',
      label: 'Học bài',
      icon: 'book',
      sortOrder: 0,
      stepVideos: {
        learn: lesson.content
          ? [{ title: lesson.title, content: lesson.content }]
          : [],
      },
    },
    { key: 'practice-1', label: 'Luyện tập', icon: 'dumbbell', sortOrder: 1 },
    { key: 'challenge', label: 'Thử thách', icon: 'flame', sortOrder: 2 },
    { key: 'practice-2', label: 'Luyện tập', icon: 'dumbbell', sortOrder: 3 },
    { key: 'complete', label: 'Hoàn thành', icon: 'crown', sortOrder: 4 },
  ];
}

export default function DailyPracticeCurriculumImportModal({ course, existingTopics = [], onClose, onImported }) {
  const toast = useToast();
  const { tr: translate } = useLanguage();
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [file, setFile] = useState(null);
  const [outline, setOutline] = useState(null);
  const [savedTopicIds, setSavedTopicIds] = useState([]);
  const [savedLessonCount, setSavedLessonCount] = useState(0);
  const [linkedToCourse, setLinkedToCourse] = useState(false);

  const chooseFile = async (event) => {
    const input = event.currentTarget;
    const selected = input.files?.[0];
    input.value = '';
    if (!selected) return;
    setFile(null);
    setOutline(null);
    setSavedTopicIds([]);
    setSavedLessonCount(0);
    setLinkedToCourse(false);
    if (selected.size > MAX_FILE_BYTES) {
      toast.error(tr(translate, 'File dùng để tạo câu hỏi không được vượt quá 25 MB.'));
      return;
    }

    setUploading(true);
    try {
      const result = await api.settings.uploadTrainingFile(selected);
      if (!result?.success || !result.fileUrl) {
        throw new Error(tr(translate, result?.message || 'Không tải được tài liệu'));
      }
      setFile({ fileUrl: result.fileUrl, name: selected.name });
      toast.success(tr(translate, 'Đã tải tài liệu lên máy chủ'));
    } catch (error) {
      toast.error(error.message || tr(translate, 'Không tải được tài liệu'));
    } finally {
      setUploading(false);
    }
  };

  const readDocument = async () => {
    if (!file?.fileUrl) return;
    setGenerating(true);
    try {
      const result = await dailyPracticeApi.admin.curriculumOutlineFromDocument({
        sourceFileUrl: file.fileUrl,
        sourceFileName: file.name,
      });
      if (!Array.isArray(result?.topics) || !result.topics.length) {
        throw new Error(tr(translate, 'AI chưa trích xuất được cấu trúc giáo trình.'));
      }
      setOutline(result);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setGenerating(false);
    }
  };

  const linkSavedTopics = async (topicIds) => {
    const currentIds = (Array.isArray(course?.dailyPracticeTopicIds) ? course.dailyPracticeTopicIds : [])
      .map((id) => String(id?._id || id))
      .filter(Boolean);
    const nextIds = [...new Set([...currentIds, ...topicIds])];
    await giaSuTinHoc24hClassApi.update(course._id, { dailyPracticeTopicIds: nextIds });
    await onImported(topicIds);
    setLinkedToCourse(true);
  };

  const createCurriculum = async () => {
    if (!outline?.topics?.length || !course?._id) return;
    setImporting(true);
    const createdTopicIds = [...savedTopicIds];
    let createdLessons = savedLessonCount;
    try {
      for (const [topicIndex, topic] of outline.topics.entries()) {
        let topicId = createdTopicIds[topicIndex];
        if (!topicId) {
          const matchingTopic = existingTopics.find(
            (existing) => String(existing.name || '').trim().toLocaleLowerCase() === topic.name.trim().toLocaleLowerCase(),
          );
          if (matchingTopic) {
            topicId = String(matchingTopic.id || matchingTopic._id || '');
          } else {
            const savedTopic = await dailyPracticeApi.admin.createTopic({
              name: topic.name,
              description: topic.description,
              icon: 'book',
              color: 'red',
              sortOrder: topicIndex,
              active: true,
            });
            topicId = String(savedTopic?.id || savedTopic?._id || '');
            if (!topicId) throw new Error(tr(translate, 'Chủ đề đã lưu nhưng không nhận được mã chủ đề.'));
          }
          createdTopicIds[topicIndex] = topicId;
          setSavedTopicIds([...createdTopicIds]);
        }

        const existingUnits = await dailyPracticeApi.admin.units(topicId);
        const knownLessonTitles = new Set((existingUnits?.units || []).map(
          (unit) => String(unit.title || '').trim().toLocaleLowerCase(),
        ));
        for (const [lessonIndex, lesson] of topic.lessons.entries()) {
          const lessonKey = lesson.title.trim().toLocaleLowerCase();
          if (knownLessonTitles.has(lessonKey)) continue;
          await dailyPracticeApi.admin.createUnit(topicId, {
            title: lesson.title,
            description: lesson.description,
            sortOrder: lessonIndex,
            active: true,
            pathNodes: lessonPathNodes(lesson),
          });
          knownLessonTitles.add(lessonKey);
          createdLessons += 1;
          setSavedLessonCount(createdLessons);
        }
      }

      setSavedTopicIds(createdTopicIds);
      setSavedLessonCount(createdLessons);
      await linkSavedTopics(createdTopicIds);
      toast.success(`${tr(translate, 'Đã nhập')} ${createdTopicIds.length} ${tr(translate, 'chủ đề')} · ${lessonCount} ${tr(translate, 'các bài học')}.`);
      onClose();
    } catch (error) {
      setSavedTopicIds(createdTopicIds);
      setSavedLessonCount(createdLessons);
      toast.error(
        createdTopicIds.length
          ? `${tr(translate, 'Đã tạo một phần')} (${createdTopicIds.length} ${tr(translate, 'chủ đề')}, ${createdLessons} ${tr(translate, 'bài học')}). ${error.message}`
          : error.message,
      );
    } finally {
      setImporting(false);
    }
  };

  const busy = uploading || generating || importing;
  const lessonCount = outline?.topics?.reduce((total, topic) => total + topic.lessons.length, 0) || 0;

  return createPortal(
    <div className="fixed inset-0 z-[9400] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <section className="flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="dp-curriculum-title">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <div>
            <h2 id="dp-curriculum-title" className="text-base font-black text-slate-900">
              {tr(translate, 'Tạo lộ trình lớp từ tài liệu')}
            </h2>
            <p className="text-xs text-slate-500">{course?.name}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label={tr(translate, 'Đóng')} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-40">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800">
            {tr(translate, 'AI sẽ đọc mục lục và nội dung, tạo bản xem trước gồm đầy đủ chủ đề, bài học và nội dung tóm tắt. Chỉ lưu vào lớp sau khi bạn xác nhận.')}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
              {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {uploading ? tr(translate, 'Đang tải tài liệu…') : tr(translate, file ? 'Đổi tài liệu' : 'Chọn tài liệu')}
              <input type="file" className="hidden" accept={ACCEPTED_FILES} disabled={busy} onChange={chooseFile} />
            </label>
            {file ? <span className="inline-flex max-w-full items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700"><FileText size={14} /><span className="max-w-[300px] truncate">{file.name}</span></span> : null}
            {file && !outline ? (
              <button type="button" onClick={readDocument} disabled={busy} className="cms-btn cms-btn-primary">
                {generating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {generating ? tr(translate, 'AI đang đọc toàn bộ giáo trình…') : tr(translate, 'Đọc và xem trước')}
              </button>
            ) : null}
          </div>
          <p className="text-[11px] text-slate-500">{tr(translate, 'Hỗ trợ PDF, Word, Excel, PowerPoint và ảnh PNG/JPG/WebP. Tối đa 25 MB.')}</p>

          {outline ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">
                <span>{outline.topicCount || outline.topics.length} {tr(translate, 'chủ đề')}</span>
                <span>{lessonCount} {tr(translate, 'các bài học')}</span>
                <button type="button" onClick={readDocument} disabled={busy} className="ml-auto text-xs underline disabled:opacity-50">{tr(translate, 'Đọc lại tài liệu')}</button>
              </div>
              <div className="space-y-2">
                {outline.topics.map((topic, topicIndex) => (
                  <details key={`${topic.name}-${topicIndex}`} className="rounded-xl border border-slate-200" open={topicIndex === 0}>
                    <summary className="flex cursor-pointer items-center gap-2 px-3 py-2.5 text-sm font-black text-slate-800">
                      <BookOpen size={15} className="shrink-0 text-slate-500" />
                      <span>{tr(translate, 'Chủ đề')} {topicIndex + 1}: {topic.name}</span>
                      <span className="ml-auto shrink-0 text-xs font-semibold text-slate-500">{topic.lessons.length} {tr(translate, 'các bài học')}</span>
                    </summary>
                    <div className="space-y-2 border-t border-slate-100 px-3 py-2.5">
                      {topic.description ? <p className="text-xs text-slate-600">{topic.description}</p> : null}
                      {topic.lessons.map((lesson, lessonIndex) => (
                        <details key={`${lesson.title}-${lessonIndex}`} className="rounded-lg bg-slate-50 px-3 py-2">
                          <summary className="cursor-pointer text-xs font-bold text-slate-700">{tr(translate, 'Bài')} {lessonIndex + 1}: {lesson.title}</summary>
                          <div className="mt-1 space-y-1 text-xs text-slate-600">
                            {lesson.description ? <p>{lesson.description}</p> : null}
                            {lesson.content ? <p className="whitespace-pre-line">{lesson.content}</p> : null}
                          </div>
                        </details>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          ) : null}

          {savedTopicIds.length > 0 && !linkedToCourse ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              {tr(translate, 'Đã tạo')} {savedTopicIds.length} {tr(translate, 'chủ đề')} · {savedLessonCount} {tr(translate, 'các bài học')}. {tr(translate, 'Một phần đã được lưu. Thử lại để tiếp tục; nội dung đã có sẽ được bỏ qua.')}
            </p>
          ) : null}
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button type="button" onClick={onClose} disabled={busy} className="cms-btn cms-btn-outline">{tr(translate, 'Hủy')}</button>
          {savedTopicIds.length > 0 && !linkedToCourse ? (
            <button type="button" onClick={createCurriculum} disabled={busy} className="cms-btn cms-btn-primary">
              {importing ? <Loader2 size={16} className="animate-spin" /> : null}{tr(translate, 'Tiếp tục nhập')}
            </button>
          ) : outline ? (
            <button type="button" onClick={createCurriculum} disabled={busy || !course?._id} className="cms-btn cms-btn-primary">
              {importing ? <Loader2 size={16} className="animate-spin" /> : null}
              {importing ? tr(translate, 'Đang tạo cấu trúc lớp…') : `${tr(translate, 'Tạo')} ${outline.topics.length} ${tr(translate, 'chủ đề')} · ${lessonCount} ${tr(translate, 'các bài học')}`}
            </button>
          ) : null}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
