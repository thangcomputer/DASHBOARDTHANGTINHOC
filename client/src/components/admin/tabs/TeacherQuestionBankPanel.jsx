import React, { useCallback } from 'react';
import CmsSelect from '../../ui/CmsSelect';
import { useAdminTab } from '../AdminTabContext';
import { useAdminTraining } from '../hooks/AdminTrainingContext';
import { useData } from '../../../context/DataContext';
import {
  Clock, Trash2, Plus, Download, FileSpreadsheet, Upload, Loader2, FileText,
  Edit3, X, Save, Search, HelpCircle, CheckCircle2, ImageIcon, ListChecks, PenLine,
} from 'lucide-react';
import { downloadTeacherQuestionsExcelTemplate } from '../../../utils/studentQuestionsExcel';
import {
  getEssayQuestionFile,
  isValidMcQuestion,
  questionMatchesExamSubject,
} from '../../../utils/htmlContent';
import api, { apiFetch, buildMediaDownloadUrl, resolveMediaUrl } from '../../../services/api';
import { getExamSubjectMeta } from '../../../utils/examSubjects';
import { useLanguage } from '../../../context/LanguageContext';

const DIFF_LABELS = { easy: 'Cơ bản', medium: 'TB', hard: 'Nâng cao' };

function getTeacherMcQuestionsForExam(teacherQuestions, subjectId) {
  return (teacherQuestions || []).filter(
    (question) => isValidMcQuestion(question) && questionMatchesExamSubject(question.section, subjectId),
  );
}

function getTeacherEssayQuestionsForExam(teacherQuestions, subjectId) {
  return (teacherQuestions || []).filter((question) => {
    const type = String(question?.type || '').toLowerCase();
    const isEssay = ['essay', 'tu_luan', 'tuluan'].includes(type)
      || (!['multiple', 'mc', 'tracnghiem'].includes(type)
        && Boolean(question?.practiceFileName || question?.sampleAnswer || question?.attachedFileUrl || question?.practiceFileUrl));
    return isEssay && questionMatchesExamSubject(question?.section, subjectId);
  });
}

function QuestionRow({ q, index, onEdit, onDelete, showImage }) {
  const isEssay = String(q.type).toLowerCase() === 'essay';
  const essayFile = isEssay ? getEssayQuestionFile(q) : null;
  const correctIdx = Number(q.correct);
  const correctLetter = ['A', 'B', 'C', 'D'][correctIdx];

  return (
    <div className="group flex items-start gap-3 p-3 rounded-xl border border-transparent hover:border-slate-200 hover:bg-white transition">
      <span className="w-7 h-7 shrink-0 rounded-lg bg-slate-100 text-slate-500 text-xs font-black flex items-center justify-center mt-0.5">
        {index + 1}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 mb-1">
          <span className="text-[10px] font-bold  tracking-wide text-slate-400">
            {DIFF_LABELS[q.difficulty] || 'TB'}
          </span>
          {!isEssay && correctLetter && (
            <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
              Đáp án {correctLetter}
            </span>
          )}
        </div>
        <p className="text-sm font-semibold text-slate-800 leading-snug">{q.q}</p>
        {showImage && q.imageUrl && (
          <img
            src={resolveMediaUrl(q.imageUrl)}
            alt=""
            className="mt-2 max-h-24 rounded-lg border border-slate-200 object-contain bg-white"
          />
        )}
        {essayFile && (
          <a
            href={buildMediaDownloadUrl(essayFile.fileUrl, essayFile.fileName)}
            target="_blank"
            rel="noreferrer"
            className="mt-1 text-xs font-bold text-slate-700 flex items-center gap-1 hover:underline"
          >
            <FileText size={12} /> {essayFile.fileName}
          </a>
        )}
      </div>
      <div className="flex gap-1 opacity-70 group-hover:opacity-100 shrink-0">
        <button type="button" onClick={() => onEdit(q)} className="p-2 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100">
          <Edit3 size={13} />
        </button>
        <button type="button" onClick={() => onDelete(q)} className="p-2 rounded-lg bg-red-50 text-red-500 hover:bg-red-100">
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, title, hint }) {
  return (
    <div className="py-10 px-4 text-center">
      <Icon size={32} className="mx-auto mb-2 text-slate-200" />
      <p className="text-sm font-bold text-slate-400">{title}</p>
      {hint && <p className="text-xs text-slate-300 mt-1">{hint}</p>}
    </div>
  );
}

export default function TeacherQuestionBankPanel() {
  const { tr } = useLanguage();
  const {
    questions,
    teacherExamConfigLoaded,
    teacherExamMinutes,
    updateTeacherExamMinutes,
    teacherEssayExamMinutes,
    updateTeacherEssayExamMinutes,
    addQuestion,
    updateQuestion,
    removeQuestion,
  } = useData();

  const { showGlobalModal, toast, teacherQuestionsExcelInputRef, handleTeacherQuestionsExcelFile } = useAdminTab();
  const {
    resetQuestions, setQForm, BLANK_Q,
    qSection, setQSection,
    qForm, examSubjectsCatalog,
  } = useAdminTraining();
  const [courseCatalog, setCourseCatalog] = React.useState([]);
  const [courseCatalogLoading, setCourseCatalogLoading] = React.useState(true);
  const [courseCatalogError, setCourseCatalogError] = React.useState('');
  const [selectedCourseId, setSelectedCourseId] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await apiFetch('/courses');
        const json = await response.json();
        if (!response.ok || !json?.success) {
          throw new Error(json?.message || 'Không tải được danh mục khóa học');
        }
        if (!cancelled) {
          setCourseCatalog(Array.isArray(json.data) ? json.data : []);
          setCourseCatalogError('');
        }
      } catch (error) {
        if (!cancelled) setCourseCatalogError(error.message || 'Không tải được danh mục khóa học');
      } finally {
        if (!cancelled) setCourseCatalogLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const inferredCourse = courseCatalog.find((course) => (
    Array.isArray(course.examSubjects)
    && course.examSubjects.some((id) => String(id).trim().toLowerCase() === String(qSection || '').trim().toLowerCase())
  ));
  const selectedCourse = courseCatalog.find((course) => (
    String(course._id || course.id) === selectedCourseId
  )) || inferredCourse || courseCatalog[0] || null;
  const effectiveCourseId = selectedCourse ? String(selectedCourse._id || selectedCourse.id) : '';
  const sectionOpts = Array.isArray(selectedCourse?.examSubjects)
    ? [...new Set(selectedCourse.examSubjects.map((id) => String(id).trim().toLowerCase()).filter(Boolean))]
      .map((id) => ({ id, label: getExamSubjectMeta(id, examSubjectsCatalog).label }))
    : [];
  const courseSubjectIds = React.useMemo(
    () => [...new Set((courseCatalog || []).flatMap((course) => (
      Array.isArray(course.examSubjects) ? course.examSubjects.map((id) => String(id).trim().toLowerCase()) : []
    )).filter(Boolean))],
    [courseCatalog],
  );
  const activeSection = sectionOpts.find((section) => section.id === qSection) || sectionOpts[0] || null;
  const activeSectionId = activeSection?.id || '';

  const cleanupSignatureRef = React.useRef(null);
  React.useEffect(() => {
    if (courseCatalogLoading || courseCatalogError || !teacherExamConfigLoaded) return;
    const signature = [...courseSubjectIds].sort().join('|');
    if (cleanupSignatureRef.current === signature) return;
    cleanupSignatureRef.current = signature;
    api.settings.updateTeacherExamConfig({ allowedTeacherExamSubjectIds: courseSubjectIds })
      .then((res) => {
        const removed = Number(res.data?.prunedTeacherQuestions || 0)
          + Number(res.data?.prunedTeacherExamMinutes || 0)
          + Number(res.data?.prunedTeacherEssayExamMinutes || 0);
        if (removed > 0) toast.success(`Đã xóa dữ liệu ngân hàng cũ của ${removed} mục không còn trong khóa học admin.`);
      })
      .catch((error) => {
        cleanupSignatureRef.current = null;
        toast.error(error.message || 'Không thể xóa dữ liệu ngân hàng cũ.');
      });
  }, [courseCatalogLoading, courseCatalogError, teacherExamConfigLoaded, courseSubjectIds, toast]);

  const teacherExamMinutesRef = React.useRef(teacherExamMinutes);
  const teacherEssayExamMinutesRef = React.useRef(teacherEssayExamMinutes);
  teacherExamMinutesRef.current = teacherExamMinutes;
  teacherEssayExamMinutesRef.current = teacherEssayExamMinutes;

  const minutesSaveTimerRef = React.useRef(null);

  const persistExamMinutes = useCallback(async (tnPatch, tlPatch, { silent = false } = {}) => {
    const normalizeMap = (base, patch) => {
      const next = { ...(base || {}) };
      if (patch) {
        for (const [k, v] of Object.entries(patch)) {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 1 && n <= 600) next[k] = Math.round(n);
        }
      }
      return next;
    };
    const mergedTn = normalizeMap(teacherExamMinutesRef.current, tnPatch);
    const mergedTl = normalizeMap(teacherEssayExamMinutesRef.current, tlPatch);
    try {
      const res = await api.settings.updateTeacherExamConfig({
        teacherExamMinutes: mergedTn,
        teacherEssayExamMinutes: mergedTl,
      });
      if (!res?.success) throw new Error(res?.message || 'Lưu thất bại');
      const savedTn = res.data?.teacherExamMinutes;
      const savedTl = res.data?.teacherEssayExamMinutes;
      updateTeacherExamMinutes(savedTn && typeof savedTn === 'object' ? savedTn : mergedTn);
      updateTeacherEssayExamMinutes(savedTl && typeof savedTl === 'object' ? savedTl : mergedTl);
      if (!silent) toast.success('Đã lưu thời gian thi');
    } catch (err) {
      toast.error(err.message || 'Lưu thời gian thất bại');
    }
  }, [toast, updateTeacherExamMinutes, updateTeacherEssayExamMinutes]);

  const schedulePersistExamMinutes = useCallback((tnPatch, tlPatch) => {
    if (minutesSaveTimerRef.current) clearTimeout(minutesSaveTimerRef.current);
    minutesSaveTimerRef.current = setTimeout(() => {
      persistExamMinutes(tnPatch, tlPatch, { silent: true });
    }, 700);
  }, [persistExamMinutes]);

  React.useEffect(() => () => {
    if (minutesSaveTimerRef.current) clearTimeout(minutesSaveTimerRef.current);
  }, []);

  React.useEffect(() => {
    if (courseCatalogLoading) return;
    if (activeSectionId && activeSectionId !== qSection) setQSection(activeSectionId);
  }, [courseCatalogLoading, activeSectionId, qSection, setQSection]);

  const [mcSearch, setMcSearch] = React.useState('');
  const [tlSearch, setTlSearch] = React.useState('');
  const [imageUploading, setImageUploading] = React.useState(false);
  const [pdfUploading, setPdfUploading] = React.useState(false);

  React.useEffect(() => {
    setMcSearch('');
    setTlSearch('');
  }, [activeSectionId]);

  const mcQuestions = React.useMemo(() => {
    const list = activeSectionId ? getTeacherMcQuestionsForExam(questions, activeSectionId) : [];
    const q = mcSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) => String(item.q || '').toLowerCase().includes(q));
  }, [questions, activeSectionId, mcSearch]);

  const essayQuestions = React.useMemo(() => {
    const list = activeSectionId ? getTeacherEssayQuestionsForExam(questions, activeSectionId) : [];
    const q = tlSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) => String(item.q || '').toLowerCase().includes(q));
  }, [questions, activeSectionId, tlSearch]);

  const handleEssayPdfUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !qForm) return;
    setPdfUploading(true);
    try {
      const data = await api.settings.uploadTrainingFile(file);
      if (!data.success) throw new Error(data.message || 'Upload thất bại');
      setQForm({
        ...qForm,
        attachedFileUrl: data.fileUrl,
        attachedFileName: data.fileOriginalName || file.name,
      });
      toast.success('Đã tải file đề thực hành');
    } catch (err) {
      toast.error(err.message || 'Không tải được file');
    } finally {
      setPdfUploading(false);
    }
  };

  const handleQuestionImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !qForm) return;
    setImageUploading(true);
    try {
      const data = await api.settings.uploadTrainingFile(file);
      if (!data.success) throw new Error(data.message || 'Upload thất bại');
      setQForm({
        ...qForm,
        imageUrl: data.fileUrl,
        imageName: data.fileOriginalName || file.name,
      });
      toast.success('Đã thêm hình minh họa');
    } catch (err) {
      toast.error(err.message || 'Không tải được hình');
    } finally {
      setImageUploading(false);
    }
  };

  const confirmDeleteQuestion = (q) => {
    showGlobalModal({
      title: 'Xóa câu hỏi?',
      content: 'Câu hỏi sẽ bị xóa khỏi ngân hàng đề thi giảng viên.',
      type: 'warning',
      confirmText: 'Xóa',
      cancelText: 'Huỷ',
      onConfirm: () => removeQuestion(q.id),
    });
  };

  const openAddForm = (type) => {
    if (!activeSectionId) {
      toast.error('Khóa học này chưa có môn để tạo câu hỏi.');
      return;
    }
    setQForm({
      ...BLANK_Q,
      type,
      section: activeSectionId,
      imageUrl: '',
      imageName: '',
      attachedFileUrl: '',
      attachedFileName: '',
    });
  };

  const handleEditQuestion = (q) => {
    const file = getEssayQuestionFile(q);
    setQForm({
      ...q,
      attachedFileUrl: file?.fileUrl || '',
      attachedFileName: file?.fileName || '',
    });
  };

  const handleSaveQuestion = async () => {
    const section = qForm.section || activeSectionId;
    const isEssay = String(qForm.type).toLowerCase() === 'essay';
    const fileUrl = String(qForm.attachedFileUrl || '').trim();
    const fileName = String(qForm.attachedFileName || '').trim();

    if (isEssay) {
      const hasText = Boolean(qForm.q?.trim());
      const hasFile = Boolean(fileUrl);
      if (!hasText && !hasFile) {
        toast.error('Nhập nội dung câu hỏi hoặc tải file đề PDF/Excel!');
        return;
      }
    } else {
      if (!qForm.q?.trim()) {
        toast.error('Vui lòng nhập câu hỏi!');
        return;
      }
      if ((qForm.options || []).filter((o) => o?.trim()).length < 2) {
        toast.error('Cần ít nhất 2 đáp án!');
        return;
      }
    }

    const qText = qForm.q?.trim()
      || (isEssay && fileUrl ? 'Làm bài theo đề thực hành đính kèm.' : '');

    const payload = {
      ...qForm,
      type: isEssay ? 'essay' : 'multiple',
      section,
      q: qText,
    };
    if (isEssay) {
      payload.attachedFileUrl = fileUrl;
      payload.attachedFileName = fileName;
    } else {
      delete payload.attachedFileUrl;
      delete payload.attachedFileName;
    }
    delete payload.practiceFileUrl;
    delete payload.practiceFileName;

    let nextQuestions = [];
    if (qForm.id) {
      updateQuestion(qForm.id, payload);
      nextQuestions = (questions || []).map((q) => (
        q.id === qForm.id ? { ...q, ...payload, id: qForm.id } : q
      ));
    } else {
      const newItem = { ...payload, id: `q_${Date.now()}`, createdAt: Date.now() };
      addQuestion(newItem);
      nextQuestions = [...(questions || []), newItem];
    }

    try {
      await api.settings.updateTeacherExamConfig({
        questions: nextQuestions,
        teacherExamMinutes,
        teacherEssayExamMinutes,
      });
      toast.success(qForm.id ? 'Đã cập nhật!' : 'Đã thêm câu hỏi!');
      setQForm(null);
    } catch (err) {
      toast.error(err.message || 'Lưu server thất bại - thử lại');
    }
  };

  return (
    <div className="space-y-4">
      {/* Dữ liệu và cấu hình dành riêng cho ngân hàng đề thi giảng viên. */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_104px_104px] gap-3 items-start">
          <div className="min-w-0">
            <label className="text-[11px] font-bold tracking-wide text-slate-500 block mb-1.5">
              Khóa học
            </label>
            <CmsSelect
              value={effectiveCourseId}
              onChange={(e) => {
                const nextCourseId = e.target.value;
                setSelectedCourseId(nextCourseId);
                const nextCourse = courseCatalog.find((item) => String(item._id || item.id) === nextCourseId);
                const nextSubjectId = Array.isArray(nextCourse?.examSubjects)
                  ? String(nextCourse.examSubjects[0] || '').trim().toLowerCase()
                  : '';
                setQSection(nextSubjectId);
              }}
              disabled={courseCatalogLoading || !courseCatalog.length}
              className="w-full h-[42px] border-2 border-sky-200 rounded-xl px-3 text-sm font-bold text-sky-900 bg-sky-50/40 outline-none focus:border-sky-500 disabled:opacity-60"
            >
              {courseCatalog.map((course) => (
                <option key={course._id || course.id} value={course._id || course.id}>{course.name}</option>
              ))}
            </CmsSelect>
          </div>
          <div className="min-w-0">
            <label className="text-[11px] font-bold tracking-wide text-slate-500 block mb-1.5">
              Môn thi
            </label>
            <CmsSelect
              value={activeSectionId}
              onChange={(e) => setQSection(e.target.value)}
              disabled={!sectionOpts.length}
              className="w-full h-[42px] border-2 border-green-200 rounded-xl px-3 text-sm font-bold text-green-900 bg-green-50/40 outline-none focus:border-green-500 disabled:opacity-60"
            >
              {sectionOpts.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </CmsSelect>
          </div>
          <div>
            <label className="text-[11px] font-bold tracking-wide text-amber-700 block mb-1.5">
              Phút TN
            </label>
            <div className="h-[42px] flex items-center gap-1.5 border-2 border-amber-200 bg-amber-50/80 rounded-xl px-2.5">
              <Clock size={14} className="text-amber-700 shrink-0" />
              <input
                type="number"
                min={1}
                max={600}
                disabled={!activeSectionId}
                value={teacherExamMinutes?.[activeSectionId] ?? 90}
                onChange={(e) => {
                  const raw = e.target.value;
                  updateTeacherExamMinutes({ [activeSectionId]: raw });
                  const n = Number(raw);
                  if (Number.isFinite(n) && n >= 1 && n <= 600) {
                    schedulePersistExamMinutes({ [activeSectionId]: n }, null);
                  }
                }}
                onBlur={(e) => {
                  if (minutesSaveTimerRef.current) clearTimeout(minutesSaveTimerRef.current);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1 && n <= 600) {
                    persistExamMinutes({ [activeSectionId]: n }, null);
                  }
                }}
                className="w-full bg-transparent text-sm font-black text-slate-800 outline-none text-center disabled:cursor-not-allowed"
              />
            </div>
          </div>
          <div>
            <label className="text-[11px] font-bold tracking-wide text-slate-700 block mb-1.5">
              Phút TL
            </label>
            <div className="h-[42px] flex items-center gap-1.5 border-2 border-slate-200 bg-slate-100/60 rounded-xl px-2.5">
              <Clock size={14} className="text-slate-700 shrink-0" />
              <input
                type="number"
                min={1}
                max={600}
                disabled={!activeSectionId}
                value={teacherEssayExamMinutes?.[activeSectionId] ?? 60}
                onChange={(e) => {
                  const raw = e.target.value;
                  updateTeacherEssayExamMinutes({ [activeSectionId]: raw });
                  const n = Number(raw);
                  if (Number.isFinite(n) && n >= 1 && n <= 600) {
                    schedulePersistExamMinutes(null, { [activeSectionId]: n });
                  }
                }}
                onBlur={(e) => {
                  if (minutesSaveTimerRef.current) clearTimeout(minutesSaveTimerRef.current);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1 && n <= 600) {
                    persistExamMinutes(null, { [activeSectionId]: n });
                  }
                }}
                className="w-full bg-transparent text-sm font-black text-slate-800 outline-none text-center disabled:cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {(courseCatalogLoading || courseCatalogError || (!courseCatalogLoading && !courseCatalogError && selectedCourse && !sectionOpts.length) || (!courseCatalogLoading && !courseCatalogError && !courseCatalog.length)) && (
          <div className="text-[11px] space-y-1">
            {courseCatalogLoading && <p className="text-slate-500">Đang tải môn từ khóa học admin…</p>}
            {courseCatalogError && <p className="text-red-600">{courseCatalogError}</p>}
            {!courseCatalogLoading && !courseCatalogError && selectedCourse && !sectionOpts.length && (
              <p className="text-amber-600">Khóa này chưa có môn trong danh mục admin.</p>
            )}
            {!courseCatalogLoading && !courseCatalogError && !courseCatalog.length && (
              <p className="text-amber-600">Chưa có khóa học trong danh mục admin.</p>
            )}
          </div>
        )}

        <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
            {mcQuestions.length} TN · {essayQuestions.length} TL
          </span>
          <div className="flex flex-wrap gap-2 ml-auto">
            <button
              type="button"
              onClick={() => persistExamMinutes(teacherExamMinutesRef.current, teacherEssayExamMinutesRef.current)}
              className="h-9 px-3 rounded-xl border border-slate-200 text-slate-700 bg-slate-100 text-xs font-bold hover:bg-slate-100"
            >
              Lưu thời gian
            </button>
            <button
              type="button"
              onClick={() => {
                showGlobalModal({
                  title: 'Xóa toàn bộ ngân hàng?',
                  content: 'Xóa mọi câu trắc nghiệm và tự luận của tất cả môn. Không thể hoàn tác.',
                  type: 'warning',
                  confirmText: 'Xóa toàn bộ',
                  cancelText: 'Huỷ',
                  onConfirm: () => resetQuestions(),
                });
              }}
              className="h-9 px-3 rounded-xl border border-red-200 text-red-600 bg-red-50 text-xs font-bold hover:bg-red-100 inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 size={13} /> Xóa toàn bộ
            </button>
          </div>
        </div>
      </div>

      {/* Hai cột: Trắc nghiệm | Tự luận */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* ── TRẮC NGHIỆM ── */}
        <section className="bg-white rounded-2xl border-2 border-blue-100 shadow-sm overflow-hidden flex flex-col min-h-[420px]">
          <header className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-slate-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListChecks size={18} />
              <h3 className="font-bold text-sm">Trắc nghiệm</h3>
              <span className="text-xs bg-slate-200/80 text-slate-700 px-2 py-0.5 rounded-full font-bold">{mcQuestions.length}</span>
            </div>
          </header>
          <div className="px-3 py-2.5 border-b border-blue-50 flex flex-col min-[480px]:flex-row flex-wrap gap-2 bg-blue-50/40">
            <button
              type="button"
              onClick={() => openAddForm('multiple')}
              className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs w-full min-[480px]:w-auto"
            >
              <Plus size={14} /> Thêm câu
            </button>
            <button
              type="button"
              onClick={() => downloadTeacherQuestionsExcelTemplate(activeSectionId, activeSection?.label, 'multiple')}
              className="bg-white border border-blue-200 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-blue-50 w-full min-[480px]:w-auto"
            >
              <Download size={14} /> Mẫu Excel
            </button>
            <label className="bg-white border border-dashed border-blue-300 text-blue-800 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-blue-50 w-full min-[480px]:w-auto">
              <FileSpreadsheet size={14} /> Nhập Excel
              <input
                ref={teacherQuestionsExcelInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleTeacherQuestionsExcelFile}
              />
            </label>
          </div>
          <div className="px-3 py-2 border-b border-slate-100">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                value={mcSearch}
                onChange={(e) => setMcSearch(e.target.value)}
                placeholder="Tìm câu trắc nghiệm..."
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs outline-none focus:border-blue-400"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto max-h-[480px] p-2 space-y-0.5">
            {mcQuestions.length === 0 ? (
              <EmptyState
                icon={ListChecks}
                title="Chưa có câu trắc nghiệm"
              />
            ) : (
              mcQuestions.map((q, i) => (
                <QuestionRow
                  key={q.id}
                  q={q}
                  index={i}
                  showImage
                  onEdit={handleEditQuestion}
                  onDelete={confirmDeleteQuestion}
                />
              ))
            )}
          </div>
        </section>

        {/* ── TỰ LUẬN / THỰC HÀNH ── */}
        <section className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[420px]">
          <header className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-slate-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PenLine size={18} />
              <h3 className="font-bold text-sm">Tự luận / Thực hành</h3>
              <span className="text-xs bg-slate-200/80 text-slate-700 px-2 py-0.5 rounded-full font-bold">{essayQuestions.length}</span>
            </div>
          </header>
          <div className="px-3 py-2.5 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-slate-100/40">
            <button
              type="button"
              onClick={() => openAddForm('essay')}
              className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <Plus size={14} /> Thêm câu / đề TH
            </button>
          </div>
          <div className="px-3 py-2 border-b border-slate-100">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                value={tlSearch}
                onChange={(e) => setTlSearch(e.target.value)}
                placeholder="Tìm câu tự luận..."
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs outline-none focus:border-slate-900"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto max-h-[440px] p-2 space-y-0.5">
            {essayQuestions.length === 0 ? (
              <EmptyState
                icon={PenLine}
                title="Chưa có câu tự luận"
              />
            ) : (
              essayQuestions.map((q, i) => (
                <QuestionRow
                  key={q.id}
                  q={q}
                  index={i}
                  onEdit={handleEditQuestion}
                  onDelete={confirmDeleteQuestion}
                />
              ))
            )}
          </div>
        </section>
      </div>

      {/* Modal thêm/sửa câu */}
      {qForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl">
            <div className={`px-6 py-4 flex items-center justify-between text-white ${qForm.type === 'essay' ? 'bg-slate-900' : 'bg-slate-900'}`}>
              <h3 className="font-bold flex items-center gap-2">
                <HelpCircle size={20} />
                {tr(qForm.id ? 'Sửa câu hỏi' : 'Thêm câu hỏi')}
                <span className="text-xs font-bold bg-white/20 px-2 py-0.5 rounded-full">
                  {tr(qForm.type === 'essay' ? 'Tự luận' : 'Trắc nghiệm')}
                </span>
              </h3>
              <button aria-label="Đóng" type="button" onClick={() => setQForm(null)} className="p-2 hover:bg-white/10 rounded-full">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold  text-slate-500 block mb-1">{tr('Môn')}</label>
                  <CmsSelect
                    value={qForm.section || activeSectionId}
                    onChange={(e) => setQForm({ ...qForm, section: e.target.value })}
                    className="w-full border-2 border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-blue-400"
                  >
                    {sectionOpts.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </CmsSelect>
                </div>
                <div>
                  <label className="text-[11px] font-bold  text-slate-500 block mb-1">{tr('Độ khó')}</label>
                  <CmsSelect
                    value={qForm.difficulty}
                    onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })}
                    className="w-full border-2 border-slate-200 rounded-xl p-2.5 text-sm font-bold outline-none focus:border-blue-400"
                  >
                    <option value="easy">{tr('Cơ bản')}</option>
                    <option value="medium">{tr('Trung bình')}</option>
                    <option value="hard">{tr('Nâng cao')}</option>
                  </CmsSelect>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold  text-slate-500 block mb-1">{tr('Nội dung câu hỏi')}</label>
                <textarea
                  value={qForm.q}
                  onChange={(e) => setQForm({ ...qForm, q: e.target.value })}
                  rows={3}
                  className="w-full border-2 border-slate-200 rounded-xl p-3 text-sm outline-none focus:border-blue-400 resize-none"
                  placeholder={tr('Nhập câu hỏi...')}
                />
              </div>

              {qForm.type === 'multiple' && (
                <>
                  <div>
                    <label className="text-[11px] font-bold  text-slate-500 block mb-2">
                      {tr('Hình minh họa')} <span className="text-slate-400 font-normal normal-case">({tr('tùy chọn')})</span>
                    </label>
                    <div className="flex flex-wrap items-start gap-3">
                      {qForm.imageUrl ? (
                        <div className="relative">
                          <img
                            src={resolveMediaUrl(qForm.imageUrl)}
                            alt=""
                            className="max-h-32 rounded-xl border border-slate-200 object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => setQForm({ ...qForm, imageUrl: '', imageName: '' })}
                            className="absolute -top-2 -right-2 p-1 bg-emerald-500 text-white rounded-full shadow"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <label className={`flex flex-col items-center justify-center w-full sm:w-48 h-28 border-2 border-dashed border-blue-200 rounded-xl bg-blue-50/30 cursor-pointer hover:bg-blue-50 ${imageUploading ? 'opacity-60 pointer-events-none' : ''}`}>
                          {imageUploading ? (
                            <Loader2 size={24} className="animate-spin text-blue-500" />
                          ) : (
                            <>
                              <ImageIcon size={24} className="text-blue-400 mb-1" />
                              <span className="text-xs font-bold text-blue-600">{tr('Thêm hình ảnh')}</span>
                            </>
                          )}
                          <input type="file" className="hidden" accept="image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.jfif" onChange={handleQuestionImageUpload} />
                        </label>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold  text-slate-500 block mb-2">
                      {tr('Đáp án - bấm chữ cái để chọn đúng')}
                    </label>
                    <div className="space-y-2">
                      {(qForm.options || ['', '', '', '']).map((opt, i) => (
                        <div
                          key={i}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border-2 transition ${qForm.correct === i ? 'border-slate-200 bg-slate-100' : 'border-slate-100'}`}
                        >
                          <button
                            type="button"
                            onClick={() => setQForm({ ...qForm, correct: i })}
                            className={`w-7 h-7 rounded-lg shrink-0 text-xs font-black ${qForm.correct === i ? 'bg-emerald-50 border border-emerald-300 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200' : 'bg-slate-100 text-slate-400'}`}
                          >
                            {['A', 'B', 'C', 'D'][i]}
                          </button>
                          <input
                            value={opt}
                            onChange={(e) => {
                              const o = [...(qForm.options || [])];
                              o[i] = e.target.value;
                              setQForm({ ...qForm, options: o });
                            }}
                            className="flex-1 bg-transparent outline-none text-sm"
                            placeholder={`${tr('Đáp án')} ${['A', 'B', 'C', 'D'][i]}...`}
                          />
                          {qForm.correct === i && <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {qForm.type === 'essay' && (
                <>
                  <div>
                    <label className="text-[11px] font-bold  text-slate-500 block mb-2">
                      {tr('File đề riêng (PDF / Excel)')} <span className="text-slate-400 font-normal normal-case">- {tr('chỉ gắn với câu này')}</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {qForm.attachedFileUrl ? (
                        <>
                          <a
                            href={buildMediaDownloadUrl(qForm.attachedFileUrl, qForm.attachedFileName)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-orange-100 border border-orange-200 text-orange-900 text-xs font-bold max-w-full"
                          >
                            <FileText size={15} className="shrink-0" />
                            <span className="truncate">{qForm.attachedFileName || tr('Đề thực hành')}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setQForm({ ...qForm, attachedFileUrl: '', attachedFileName: '' })}
                            className="p-2 rounded-lg border border-red-200 text-red-500 bg-red-50 hover:bg-red-100"
                            title={tr('Xóa file')}
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      ) : (
                        <label className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-orange-300 bg-orange-50/60 text-orange-900 text-xs font-bold cursor-pointer hover:bg-orange-100 ${pdfUploading ? 'opacity-60 pointer-events-none' : ''}`}>
                          {pdfUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                          {tr('Chọn file PDF / Excel')}
                          <input
                            type="file"
                            className="hidden"
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                            onChange={handleEssayPdfUpload}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold  text-slate-500 block mb-1">{tr('Gợi ý chấm / đáp án mẫu')}</label>
                    <textarea
                      value={qForm.sampleAnswer || ''}
                      onChange={(e) => setQForm({ ...qForm, sampleAnswer: e.target.value })}
                      rows={3}
                      className="w-full border-2 border-slate-200 rounded-xl p-3 text-sm outline-none focus:border-slate-900 resize-none"
                      placeholder={tr('Nội dung gợi ý cho giáo viên chấm...')}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button type="button" onClick={() => setQForm(null)} className="flex-1 py-2.5 border-2 border-slate-200 rounded-xl font-semibold text-slate-600 text-sm">
                {tr('Huỷ')}
              </button>
              <button
                type="button"
                onClick={handleSaveQuestion}
                className={`flex-1 py-2.5 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 ${qForm.type === 'essay' ? 'bg-red-600 hover:bg-red-600' : 'bg-red-600 hover:bg-red-600'}`}
              >
                <Save size={16} /> {tr('Lưu')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
