import React, { useCallback, useEffect, useState } from 'react';
import CmsSelect from '../../ui/CmsSelect';
import { useAdminTab } from '../AdminTabContext';
import {
  BookOpen, Video, FileText, Download, ClipboardList, Trophy, Plus, HelpCircle,
  Edit3, Trash2, Save, Upload, Loader2, Star, CheckCircle2, X, PlayCircle,
  GraduationCap, Search, Clock, Layers, FileSpreadsheet, ImagePlus, Link2, RefreshCw,
} from 'lucide-react';
import AdminCourseBuilder from '../../AdminCourseBuilder';
import TeacherQuestionBankPanel from './TeacherQuestionBankPanel';
import RichTextEditor from '../shared/RichTextEditor';
import { resolveTeacherExamDate, isTeacherExamDateApproximate, practicalFileDisplayName, practicalFileDownloadUrl, practicalFileViewUrl } from '../utils/teacherExam';
import api, { apiFetch, buildMediaDownloadUrl, resolveMediaUrl } from '../../../services/api';
import { trainingUploadDisplayName } from '../utils/trainingUpload';
import ExamSubjectCheckboxGrid from '../shared/ExamSubjectCheckboxGrid';
import { BUILTIN_EXAM_SUBJECTS, getExamSubjectOptions, mapCourseToExamSubjectIds } from '../../../utils/examSubjects';
import { useData } from '../../../context/DataContext';
import { useLanguage } from '../../../context/LanguageContext';

function stripTransientVideoFields(item) {
  if (!item || typeof item !== 'object') return {};
  const {
    linkedCatalogCourse: _linked,
    isCatalogCourse: _isCat,
    isLegacyTeacherCourse: _isLegacy,
    ...rest
  } = item;
  return rest;
}

function findTeacherCourseContent(items, course, courses) {
  const courseId = String(course?._id || course?.id || '');
  const linked = items.find((item) => (
    String(item.courseId || item.course_id || '') === courseId
    || String(item.id || item._id || '') === courseId
  ));
  if (linked) return linked;

  const catalogIds = new Set((courses || []).map((row) => String(row._id || row.id || '')));
  const courseName = String(course?.name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  return items.find((item) => {
    if (item.courseId || item.course_id) return false;
    const itemId = String(item.id || item._id || '');
    return (!itemId || !catalogIds.has(itemId))
      && String(item.title || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase() === courseName;
  });
}

function buildVideoItemFromCatalogCourse(course, existingItem, subjectCatalog) {
  const courseId = String(course?._id || course?.id || '');
  const cleanExisting = stripTransientVideoFields(existingItem);
  const id = String(cleanExisting?.id || cleanExisting?._id || courseId || `course-${Date.now()}`);
  const catalogSubjects = Array.isArray(course?.examSubjects) && course.examSubjects.length
    ? course.examSubjects
    : mapCourseToExamSubjectIds(course?.name || '', subjectCatalog || BUILTIN_EXAM_SUBJECTS);
  const examSubjects = catalogSubjects.length
    ? catalogSubjects
    : (Array.isArray(cleanExisting?.examSubjects) ? cleanExisting.examSubjects : []);

  return {
    ...cleanExisting,
    id,
    courseId,
    title: course?.name || cleanExisting?.title || '',
    name: course?.name || cleanExisting?.name || '',
    examSubjects,
    coverImage: course?.thumbnail || cleanExisting?.coverImage || '',
    desc: cleanExisting?.desc || course?.shortDescription || course?.description || '',
    chapters: Array.isArray(cleanExisting?.chapters) ? cleanExisting.chapters : [],
    createdAt: cleanExisting?.createdAt || new Date().toISOString().split('T')[0],
  };
}

function mergeCatalogCoursesIntoVideos(currentList, catalogCourses, subjectCatalog) {
  const baseList = Array.isArray(currentList) ? currentList.map((item) => stripTransientVideoFields(item)) : [];
  const working = [...baseList];
  let addedCount = 0;
  let updatedCount = 0;

  (catalogCourses || []).forEach((course) => {
    const existing = findTeacherCourseContent(working, course, catalogCourses);
    const merged = buildVideoItemFromCatalogCourse(course, existing, subjectCatalog);
    if (existing) {
      const idx = working.indexOf(existing);
      if (idx >= 0) working[idx] = merged;
      updatedCount += 1;
    } else {
      working.push(merged);
      addedCount += 1;
    }
  });

  return { nextList: working, addedCount, updatedCount };
}

function countVideoCourseStats(item) {
  const chapters = Array.isArray(item?.chapters) ? item.chapters : [];
  const chapterLessons = chapters.reduce(
    (sum, chapter) => sum + (Array.isArray(chapter?.lessons) ? chapter.lessons.length : 0),
    0,
  );
  const fallbackLessons = Array.isArray(item?.lessons)
    ? item.lessons.length
    : (Array.isArray(item?.videos) ? item.videos.length : 0);
  return {
    chaptersCount: chapters.length,
    lessonsCount: chapterLessons || fallbackLessons,
  };
}

export default function AdminTrainingTab({ section }) {
  // GV + training UI state live on AdminTabProvider (useAdminDashboardState / useAdminTeachers).
  // Do not read teachers/safeTeachersList from AdminTrainingContext - it does not provide them.
  const {
    toast, showGlobalModal, erGvSearch, setErGvSearch, erGvForm,
    ctxUpdateTeacher, fetchTeachers, safeTeachersList,
    courseBuilderMode, setCourseBuilderMode, trainingData, updateTrainingItem, trainingTab: storedTrainingTab, setTrainingTab,
    trainingForm, setTrainingForm, questions, setErGvForm, BLANK_ER_GV, trainingFileUploading,
    handleTrainingDocUpload, addTrainingItem, setDeleteConfirm,
    examSubjectsCatalog,
  } = useAdminTab();
  const { tr } = useLanguage();

  const { examAdminGroupLabel, replaceTrainingCategory } = useData();

  const trainingTab = section === 'resources'
    ? ['files', 'softwareLinks'].includes(storedTrainingTab) ? storedTrainingTab : 'files'
    : section === 'exam-room'
      ? storedTrainingTab === 'exam-results-gv' ? 'exam-results-gv' : 'questions'
      : section || storedTrainingTab;
  const teachersForExamResults = safeTeachersList || [];
  const [gvReviewModal, setGvReviewModal] = useState(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [courseCatalog, setCourseCatalog] = useState([]);
  const [courseCatalogLoading, setCourseCatalogLoading] = useState(false);
  const [courseCatalogError, setCourseCatalogError] = useState('');
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false);
  const [syncingCatalog, setSyncingCatalog] = useState(false);

  const fetchCourseCatalog = useCallback(async () => {
    setCourseCatalogLoading(true);
    try {
      const response = await apiFetch('/courses');
      const json = await response.json();
      if (!response.ok || !json?.success) {
        throw new Error(json?.message || 'Không tải được danh mục khóa học');
      }
      const rows = Array.isArray(json.data) ? json.data : [];
      setCourseCatalog(rows);
      setCourseCatalogError('');
      return rows;
    } catch (error) {
      setCourseCatalogError(error.message || 'Không tải được danh mục khóa học');
      return null;
    } finally {
      setCourseCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!['videos', 'files', 'guides'].includes(trainingTab)) return undefined;
    let cancelled = false;
    (async () => {
      if (cancelled) return;
      await fetchCourseCatalog();
    })();
    return () => { cancelled = true; };
  }, [trainingTab, fetchCourseCatalog]);

  const teacherVideoItems = Array.isArray(trainingData?.videos) ? trainingData.videos : [];
  const catalogById = new Map(
    courseCatalog.map((course) => [String(course._id || course.id || ''), course]),
  );
  const annotatedTeacherVideoItems = teacherVideoItems.map((item) => {
    const linkedId = String(item.courseId || item.course_id || '');
    const fallbackId = String(item.id || item._id || '');
    const linkedCatalogCourse = (linkedId && catalogById.get(linkedId))
      || (!linkedId && fallbackId && catalogById.get(fallbackId))
      || null;
    return {
      ...item,
      linkedCatalogCourse,
    };
  });
  const catalogMatchMap = new Map(
    courseCatalog.map((course) => [
      String(course._id || course.id || ''),
      findTeacherCourseContent(teacherVideoItems, course, courseCatalog) || null,
    ]),
  );
  const unaddedCatalogCourses = courseCatalog.filter(
    (course) => !catalogMatchMap.get(String(course._id || course.id || '')),
  );
  const trainingItems = trainingTab === 'videos'
    ? annotatedTeacherVideoItems
    : (trainingData?.[trainingTab] || []);
  const trainingSubjectSource = examSubjectsCatalog || BUILTIN_EXAM_SUBJECTS;
  const courseSubjectIds = new Set(
    courseCatalog.flatMap((course) => (
      Array.isArray(course.examSubjects) ? course.examSubjects.map(String) : []
    )),
  );
  const guideSubjectCatalog = Object.fromEntries(
    getExamSubjectOptions(trainingSubjectSource)
      .filter((subject) => courseSubjectIds.has(String(subject.id)))
      .map((subject) => [subject.id, trainingSubjectSource[subject.id]]),
  );
  const selectedGuideSubjects = (trainingForm?.examSubjects || [])
    .filter((id) => courseSubjectIds.has(String(id)));

  const saveTeacherCourseContent = async (updatedCourse) => {
    const clean = stripTransientVideoFields(updatedCourse);
    const itemId = String(clean.id || clean._id || '');
    const courseId = String(clean.courseId || clean.course_id || '');
    const course = courseId
      ? courseCatalog.find((item) => String(item._id || item.id) === courseId)
      : null;
    await updateTrainingItem('videos', itemId, {
      ...clean,
      id: itemId,
      courseId,
      ...(course ? {
        title: course.name,
        name: course.name,
        examSubjects: Array.isArray(course.examSubjects) && course.examSubjects.length
          ? course.examSubjects
          : clean.examSubjects,
        coverImage: course.thumbnail || clean.coverImage || '',
      } : {}),
    });
  };

  const handleSyncAllCatalogCourses = async () => {
    setSyncingCatalog(true);
    try {
      const latestCatalog = await fetchCourseCatalog();
      if (!latestCatalog) {
        toast.error('Không tải được danh mục khóa học Admin.');
        return;
      }
      if (latestCatalog.length === 0) {
        toast.info('Danh mục khóa học Admin hiện chưa có khóa nào.');
        return;
      }
      const summary = mergeCatalogCoursesIntoVideos(teacherVideoItems, latestCatalog, trainingSubjectSource);
      await replaceTrainingCategory('videos', (currentList) => (
        mergeCatalogCoursesIntoVideos(currentList, latestCatalog, trainingSubjectSource).nextList
      ));
      toast.success(
        `Đã đồng bộ ${latestCatalog.length} khóa học từ Admin (thêm mới ${summary.addedCount}, cập nhật ${summary.updatedCount}).`,
      );
    } catch (err) {
      toast.error(err?.message || 'Đồng bộ khóa học thất bại');
    } finally {
      setSyncingCatalog(false);
    }
  };

  const handleAddSingleCatalogCourse = async (course) => {
    try {
      const existing = findTeacherCourseContent(teacherVideoItems, course, courseCatalog);
      const payload = buildVideoItemFromCatalogCourse(course, existing, trainingSubjectSource);
      if (existing) {
        const existingId = String(existing.id || existing._id || payload.id);
        await updateTrainingItem('videos', existingId, { ...payload, id: existingId });
        toast.success(`Đã cập nhật khóa "${course.name}" từ danh mục Admin.`);
      } else {
        await addTrainingItem('videos', payload);
        toast.success(`Đã thêm khóa "${course.name}" vào Video đào tạo.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Không thêm được khóa học');
    }
  };

  const handleAddMissingCatalogCourses = async () => {
    if (unaddedCatalogCourses.length === 0) return;
    setSyncingCatalog(true);
    try {
      const missingCount = unaddedCatalogCourses.length;
      await replaceTrainingCategory('videos', (currentList) => (
        mergeCatalogCoursesIntoVideos(currentList, unaddedCatalogCourses, trainingSubjectSource).nextList
      ));
      toast.success(`Đã thêm ${missingCount} khóa học còn thiếu từ danh mục Admin.`);
    } catch (err) {
      toast.error(err?.message || 'Không thêm được các khóa còn thiếu');
    } finally {
      setSyncingCatalog(false);
    }
  };

  useEffect(() => {
    if (!section) return;
    setTrainingForm(null);
    setCatalogPickerOpen(false);
    if (section !== 'videos') setCourseBuilderMode(null);
  }, [section, setCourseBuilderMode, setTrainingForm]);

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!String(file.type || '').startsWith('image/')) {
      toast.error('Chỉ chọn file ảnh (JPG, PNG, WEBP…)');
      return;
    }
    setCoverUploading(true);
    try {
      const data = await api.settings.uploadTrainingFile(file);
      if (!data.success) throw new Error(data.message || 'Upload thất bại');
      setTrainingForm((prev) => ({ ...prev, coverImage: data.fileUrl }));
      toast.success('Đã tải ảnh bìa');
    } catch (err) {
      toast.error(err.message || 'Không tải được ảnh bìa');
    } finally {
      setCoverUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {!section && (
        <div className="cms-toolbar">
          <h2 className="text-lg sm:text-xl font-bold text-gray-800 flex items-center gap-2 min-w-0">
            <BookOpen size={20} className="text-slate-700" /> Quản lý Đào tạo Giảng viên
          </h2>
        </div>
      )}

      {courseBuilderMode && trainingTab === 'videos' ? (
        <AdminCourseBuilder course={courseBuilderMode} onBack={() => setCourseBuilderMode(null)}
          onPatch={async (updatedCourse) => {
            await saveTeacherCourseContent({
              ...updatedCourse,
              id: courseBuilderMode.id || courseBuilderMode._id,
              courseId: courseBuilderMode.courseId || '',
            });
          }}
          onSave={async (updatedCourse) => {
            await saveTeacherCourseContent({
              ...updatedCourse,
              id: courseBuilderMode.id || courseBuilderMode._id,
              courseId: courseBuilderMode.courseId || '',
            });
            setCourseBuilderMode(null);
          }}
        />
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {!section && (
              <div className="cms-hscroll-tabs rounded-2xl p-1.5 shadow-sm border border-gray-100 bg-white">
                <div className="cms-hscroll-tabs__track">
                  {[
                    { key: 'videos', icon: Video, label: 'Quản lý Khóa học', count: trainingData?.videos?.length || 0 },
                    { key: 'guides', icon: FileText, label: 'Quy trình', count: trainingData?.guides?.length || 0 },
                    { key: 'files', icon: Download, label: 'Tài liệu', count: trainingData?.files?.length || 0 },
                    { key: 'softwareLinks', icon: Link2, label: 'Link phần mềm', count: trainingData?.softwareLinks?.length || 0 },
                    { key: 'questions', icon: ClipboardList, label: 'Ngân hàng câu hỏi', count: questions?.length || 0 },
                    { key: 'exam-results-gv', icon: Trophy, label: 'Kết quả thi', count: teachersForExamResults.filter(t => t.testDate || t.testScore > 0 || t.status === 'Locked').length },
                  ].map(t => (
                    <button
                      key={t.key}
                      type="button"
                      title={`${t.label} (${t.count})`}
                      aria-label={`${t.label} (${t.count})`}
                      onClick={() => { setTrainingTab(t.key); setTrainingForm(null); }}
                      className={`cms-hscroll-tab ${trainingTab === t.key
                          ? t.key === 'exam-results-gv' ? 'bg-amber-600 text-white shadow-sm' : 'bg-red-600 text-white shadow-sm'
                          : 'text-gray-500 hover:bg-gray-100'
                        }`}
                    >
                      <t.icon size={16} className="shrink-0" aria-hidden="true" />
                      <span className="cms-hscroll-tab__label">{t.label}</span>
                      <span className="cms-hscroll-tab__count">({t.count})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {section === 'resources' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-100 bg-white p-2 shadow-sm">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'files', icon: Download, label: 'Tài liệu', count: trainingData?.files?.length || 0 },
                    { key: 'softwareLinks', icon: Link2, label: 'Link phần mềm', count: trainingData?.softwareLinks?.length || 0 },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => { setTrainingTab(tab.key); setTrainingForm(null); }}
                      className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${trainingTab === tab.key ? 'bg-red-50 border border-red-200 text-red-700 shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      <tab.icon size={15} aria-hidden="true" />
                      <span>{tr(tab.label)}</span>
                      <span className="text-xs opacity-80">({tab.count})</span>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setTrainingForm(trainingTab === 'softwareLinks' ? { title: '', linkUrl: '', description: '', installGuide: '' } : { examSubjects: [], courseId: '' })}
                  className="inline-flex min-h-10 justify-center bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-sm transition items-center gap-1.5">
                  <Plus size={15} /> {tr(trainingTab === 'softwareLinks' ? 'Thêm link phần mềm' : 'Thêm tài liệu')}
                </button>
              </div>
            )}
            {section === 'guides' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-800">Quy trình đào tạo giảng viên</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Tạo và quản lý hướng dẫn, quy trình chuẩn cho đội ngũ giảng viên.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTrainingForm({ examSubjects: [], courseId: '' })}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-red-700"
                >
                  <Plus size={15} /> Thêm quy trình
                </button>
              </div>
            )}
            {section === 'exam-room' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-100 bg-white p-2 shadow-sm">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'questions', icon: ClipboardList, label: 'Ngân hàng câu hỏi', count: questions?.length || 0 },
                    { key: 'exam-results-gv', icon: Trophy, label: 'Kết quả thi', count: teachersForExamResults.filter(t => t.testDate || t.testScore > 0 || t.status === 'Locked').length },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => { setTrainingTab(tab.key); setTrainingForm(null); }}
                      className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${trainingTab === tab.key ? 'bg-red-50 border border-red-200 text-red-700 shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      <tab.icon size={15} aria-hidden="true" />
                      <span>{tr(tab.label)}</span>
                      <span className="text-xs opacity-80">({tab.count})</span>
                    </button>
                  ))}
                </div>
                {trainingTab === 'exam-results-gv' && (
                  <button type="button" onClick={() => setErGvForm({ ...BLANK_ER_GV })}
                    className="inline-flex min-h-10 justify-center bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-sm transition items-center gap-1.5">
                    <Plus size={15} /> Thêm kết quả thi
                  </button>
                )}
              </div>
            )}

            {!section && trainingTab !== 'questions' && trainingTab !== 'exam-results-gv' && trainingTab !== 'videos' && (
              <button type="button" onClick={() => setTrainingForm(trainingTab === 'softwareLinks' ? { title: '', linkUrl: '', description: '', installGuide: '' } : { examSubjects: [], courseId: '' })}
                className="inline-flex w-full sm:w-auto self-stretch sm:self-center lg:self-start min-h-11 justify-center bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 rounded-2xl text-sm font-bold shadow-sm transition items-center gap-2">
                <Plus size={15} /> {tr(trainingTab === 'guides' ? 'Thêm quy trình' : trainingTab === 'softwareLinks' ? 'Thêm link phần mềm' : 'Thêm tài liệu')}
              </button>
            )}
            {!section && trainingTab === 'exam-results-gv' && (
              <button type="button" onClick={() => setErGvForm({ ...BLANK_ER_GV })}
                className="inline-flex w-full sm:w-auto self-stretch sm:self-center lg:self-start min-h-11 justify-center bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-2xl text-sm font-bold shadow-md transition items-center gap-2">
                <Plus size={15} /> Thêm kết quả thi
              </button>
            )}
            {trainingTab === 'videos' && (
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-gray-100 bg-white px-4 py-3 shadow-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-800">{tr('Video đào tạo giảng viên')}</h3>
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 border border-slate-200">
                      {teacherVideoItems.length} {tr('khóa học')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {courseCatalogLoading
                      ? tr('Đang tải danh mục khóa học Admin…')
                      : `${tr('Danh mục Admin hiện có')} ${courseCatalog.length} ${courseCatalog.length === 1 ? tr('khóa học') : tr('khóa')}${unaddedCatalogCourses.length > 0 ? ` · ${unaddedCatalogCourses.length} ${tr('chưa thêm')}` : ''}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={syncingCatalog || courseCatalogLoading}
                    onClick={handleSyncAllCatalogCourses}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-sky-700 hover:bg-sky-100 transition disabled:opacity-60"
                  >
                    <RefreshCw size={15} className={syncingCatalog ? 'animate-spin' : ''} />
                    <span>{tr('Đồng bộ khóa Admin')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogPickerOpen((prev) => !prev);
                      setTrainingForm(null);
                    }}
                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-bold transition ${
                      catalogPickerOpen
                        ? 'border-slate-200 bg-slate-100 text-slate-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <BookOpen size={15} />
                    <span>{tr('Chọn khóa Admin')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogPickerOpen(false);
                      setTrainingForm({
                        title: '',
                        desc: '',
                        coverImage: '',
                        examSubjects: [],
                        courseId: '',
                        chapters: [],
                      });
                    }}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-600 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-sm transition"
                  >
                    <Plus size={15} />
                    <span>{tr('Tạo khóa video mới')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {trainingTab === 'videos' && catalogPickerOpen && (
            <div className="bg-white rounded-2xl shadow-sm border border-sky-200 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-slate-800 flex items-center gap-2">
                    <BookOpen size={16} className="text-sky-600" /> {tr('Chọn từng khóa học từ danh mục Admin')}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr('Thêm từng khóa Admin có sẵn vào danh sách đào tạo giảng viên hoặc cập nhật thông tin khóa đã liên kết.')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {unaddedCatalogCourses.length > 0 && (
                    <button
                      type="button"
                      disabled={syncingCatalog}
                      onClick={handleAddMissingCatalogCourses}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-600 text-white px-3 py-1.5 text-xs font-bold transition disabled:opacity-60"
                    >
                      <Plus size={14} /> {tr('Thêm tất cả chưa có')} ({unaddedCatalogCourses.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCatalogPickerOpen(false)}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                    aria-label={tr('Đóng danh sách khóa Admin')}
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              {courseCatalogLoading ? (
                <div className="py-6 text-center text-xs text-slate-500">{tr('Đang tải danh mục khóa học Admin…')}</div>
              ) : courseCatalogError ? (
                <div className="py-4 text-center text-xs text-red-600">{courseCatalogError}</div>
              ) : courseCatalog.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  {tr('Danh mục khóa học Admin hiện chưa có khóa nào. Anh vẫn có thể bấm "Tạo khóa video mới" để tự tạo riêng.')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                  {courseCatalog.map((course) => {
                    const cid = String(course._id || course.id || '');
                    const matched = catalogMatchMap.get(cid);
                    const subjectCount = Array.isArray(course.examSubjects) ? course.examSubjects.length : 0;
                    return (
                      <div
                        key={cid}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                            {course.thumbnail ? (
                              <img src={resolveMediaUrl(course.thumbnail)} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <BookOpen size={17} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-800 truncate">{course.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {subjectCount > 0 ? `${subjectCount} ${tr('môn học')}` : tr('Chưa gắn môn')}
                              {course.status && course.status !== 'published' ? ` · ${course.status}` : ''}
                            </p>
                          </div>
                        </div>
                        {matched ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-700">
                              <CheckCircle2 size={12} /> {tr('Đã có')}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAddSingleCatalogCourse(course)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                            >
                              {tr('Cập nhật')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddSingleCatalogCourse(course)}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-600 text-white px-3 py-1.5 text-xs font-bold shrink-0 transition"
                          >
                            <Plus size={13} /> {tr('Thêm')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Add/Edit Form */}
          {trainingForm && (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-700 flex items-center gap-2 min-w-0">
                  <Edit3 size={16} /> {tr(trainingForm.id ? 'Chỉnh sửa' : 'Thêm mới')}
                </h3>
                <button type="button" onClick={() => setTrainingForm(null)} className="shrink-0 inline-flex items-center justify-center min-w-11 min-h-11 rounded-2xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition"><X size={18} /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {trainingTab === 'softwareLinks' && (
                  <>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Tên phần mềm')}</label>
                      <input value={trainingForm.title || ''} onChange={e => setTrainingForm({ ...trainingForm, title: e.target.value })}
                        className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none" placeholder={tr('VD: Microsoft Office 365')} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Link tải / mở')}</label>
                      <input value={trainingForm.linkUrl || ''} onChange={e => setTrainingForm({ ...trainingForm, linkUrl: e.target.value })}
                        className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none" placeholder="HTTPS://..." />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Mô tả')}</label>
                      <textarea value={trainingForm.description || ''} onChange={e => setTrainingForm({ ...trainingForm, description: e.target.value })}
                        rows={3} className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none resize-y" placeholder={tr('Mô tả ngắn...')} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Hướng dẫn cài đặt')}</label>
                      <RichTextEditor
                        value={trainingForm.installGuide || ''}
                        onChange={(val) => setTrainingForm((prev) => ({ ...prev, installGuide: val }))}
                        placeholder={tr('Các bước cài đặt (định dạng chữ, danh sách, chèn hình...)')}
                      />
                    </div>
                  </>
                )}
                {trainingTab === 'videos' && (
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-gray-500 block mb-1">{tr('Liên kết khóa học Admin (tùy chọn)')}</label>
                    <CmsSelect
                      value={trainingForm.courseId || ''}
                      onChange={(e) => {
                        const selectedCourseId = e.target.value;
                        if (!selectedCourseId) {
                          setTrainingForm((prev) => ({ ...prev, courseId: '' }));
                          return;
                        }
                        const course = courseCatalog.find((item) => String(item._id || item.id) === selectedCourseId);
                        if (!course) return;
                        const mappedSubjects = Array.isArray(course.examSubjects) && course.examSubjects.length
                          ? course.examSubjects
                          : mapCourseToExamSubjectIds(course.name || '', trainingSubjectSource);
                        setTrainingForm((prev) => ({
                          ...prev,
                          courseId: selectedCourseId,
                          title: course.name || prev.title || '',
                          desc: (!prev.desc || prev.courseId) ? (course.shortDescription || course.description || prev.desc || '') : prev.desc,
                          coverImage: (!prev.coverImage || prev.courseId) ? (course.thumbnail || prev.coverImage || '') : prev.coverImage,
                          examSubjects: mappedSubjects.length ? mappedSubjects : (prev.examSubjects || []),
                        }));
                      }}
                      className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none bg-white"
                    >
                      <option value="">{tr('— Tự tạo khóa học video riêng (không liên kết) —')}</option>
                      {courseCatalog.map((course) => (
                        <option key={course._id || course.id} value={String(course._id || course.id)}>
                          {course.name}{course.status && course.status !== 'published' ? ` (${course.status})` : ''}
                        </option>
                      ))}
                    </CmsSelect>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {tr('Chọn khóa Admin có sẵn để điền nhanh thông tin & môn học, hoặc để trống để tự tạo khóa video riêng.')}
                    </p>
                  </div>
                )}
                {trainingTab !== 'softwareLinks' && trainingTab !== 'files' && (
                  <div>
                    <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Tiêu đề')}</label>
                    <input value={trainingForm.title || ''} onChange={e => setTrainingForm({ ...trainingForm, title: e.target.value })}
                      className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none" placeholder={tr('Nhập tiêu đề...')} />
                  </div>
                )}
                {trainingTab === 'videos' && (
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Mô tả Khóa học (Tóm tắt)')}</label>
                    <input value={trainingForm.desc || ''} onChange={e => setTrainingForm({ ...trainingForm, desc: e.target.value })}
                      className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none" placeholder={tr('Nhập mô tả tóm tắt...')} />
                  </div>
                )}
                {trainingTab === 'videos' && (
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Ảnh bìa khóa học')}</label>
                    <p className="text-[11px] text-slate-500 mb-2">{tr('Khuyến nghị')} <strong>1280×720px</strong> (16:9). {tr('Tối thiểu')} 640×360. JPG/PNG/WEBP, {tr('tối đa')} ~5MB {tr('cho ảnh rõ')}.</p>
                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-start">
                      <div className="w-full sm:w-48 aspect-video rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                        {trainingForm.coverImage ? (
                          <img src={resolveMediaUrl(trainingForm.coverImage)} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs text-slate-400 font-semibold">{tr('Chưa có ảnh')}</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 items-center">
                        <label className={`inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border-2 border-dashed border-slate-200 bg-slate-100/50 text-slate-700 text-xs font-black  tracking-wide cursor-pointer hover:bg-slate-100 transition-colors ${coverUploading ? 'opacity-60 pointer-events-none' : ''}`}>
                          {coverUploading ? <Loader2 className="animate-spin" size={16} /> : <ImagePlus size={16} />}
                          {tr(coverUploading ? 'Đang tải...' : (trainingForm.coverImage ? 'Đổi ảnh' : 'Chọn ảnh'))}
                          <input type="file" className="hidden" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleCoverUpload} />
                        </label>
                        {trainingForm.coverImage ? (
                          <button
                            type="button"
                            onClick={() => setTrainingForm((prev) => ({ ...prev, coverImage: '' }))}
                            className="min-h-11 px-3 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-100"
                          >
                            {tr('Xóa ảnh')}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                )}
                {trainingTab === 'guides' && (
                  <div>
                    <label className="text-xs font-bold text-gray-500  block mb-1">Biểu tượng</label>
                    <input value={trainingForm.icon || ''} onChange={e => setTrainingForm({ ...trainingForm, icon: e.target.value })}
                      className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none" placeholder="Tên tài liệu" />
                  </div>
                )}
                {trainingTab === 'files' && (
                  <>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Khóa học trong danh mục admin *')}</label>
                      <CmsSelect
                        value={trainingForm.courseId || ''}
                        onChange={(event) => {
                          const courseId = event.target.value;
                          const course = courseCatalog.find((item) => String(item._id || item.id) === courseId);
                          setTrainingForm((current) => ({
                            ...current,
                            courseId,
                            courseName: course?.name || '',
                            examSubjects: Array.isArray(course?.examSubjects) ? course.examSubjects : [],
                          }));
                        }}
                        className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none bg-white"
                      >
                        <option value="">{tr('- Chọn khóa học đã tạo -')}</option>
                        {courseCatalog.map((course) => (
                          <option key={course._id || course.id} value={course._id || course.id}>
                            {course.name}{course.status && course.status !== 'published' ? ` (${course.status})` : ''}
                          </option>
                        ))}
                      </CmsSelect>
                      {courseCatalogLoading && <p className="mt-1 text-xs text-slate-500">{tr('Đang tải danh mục khóa học…')}</p>}
                      {courseCatalogError && <p className="mt-1 text-xs font-medium text-red-600">{courseCatalogError}</p>}
                      {!courseCatalogLoading && !courseCatalogError && courseCatalog.length === 0 && (
                        <p className="mt-1 text-xs text-amber-600">{tr('Chưa có khóa trong danh mục admin. Hãy tạo khóa học trước.')}</p>
                      )}
                      {!courseCatalogLoading && !courseCatalogError && courseCatalog.length > 0 && (
                        <p className="mt-1 text-xs text-slate-500">{tr('Môn học sẽ tự đồng bộ theo khóa đã chọn.')}</p>
                      )}
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Tiêu đề')}</label>
                      <input value={trainingForm.title || ''} onChange={e => setTrainingForm({ ...trainingForm, title: e.target.value })}
                        className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none" placeholder={tr('Nhập tiêu đề...')} />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Tải tệp')}</label>
                      <div className="flex flex-wrap items-center gap-2 min-h-[46px]">
                        <label className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-100/50 text-slate-700 text-xs font-black  tracking-wide cursor-pointer hover:bg-slate-100 transition-colors shrink-0 ${trainingFileUploading ? 'opacity-60 pointer-events-none' : ''}`}>
                          {trainingFileUploading ? <Loader2 className="animate-spin" size={18} /> : <Upload size={18} />}
                          {trainingFileUploading ? tr('Đang tải...') : tr('Tải tệp')}
                          <input type="file" className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar" onChange={(e) => handleTrainingDocUpload(e, 'teacher')} />
                        </label>
                        {trainingForm.fileUrl && String(trainingForm.fileType || '').toUpperCase() !== 'LINK' && (
                          <a
                            href={buildMediaDownloadUrl(trainingForm.fileUrl, trainingForm.fileOriginalName)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 max-w-[min(100%,14rem)] px-3 py-2 rounded-xl bg-slate-100/80 border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100/80 transition-colors truncate"
                            title={trainingUploadDisplayName(trainingForm.fileUrl, trainingForm.fileOriginalName)}
                          >
                            <FileText size={16} className="shrink-0 text-slate-700" />
                            <span className="truncate">{trainingUploadDisplayName(trainingForm.fileUrl, trainingForm.fileOriginalName)}</span>
                          </a>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Hoặc link (Drive / URL)')}</label>
                      <div className="flex items-center gap-2">
                        <Link2 size={16} className="text-slate-400 shrink-0" />
                        <input
                          value={
                            String(trainingForm.fileType || '').toUpperCase() === 'LINK'
                              || /^https?:\/\//i.test(String(trainingForm.fileUrl || ''))
                              ? (trainingForm.fileUrl || '')
                              : (trainingForm.linkUrl || '')
                          }
                          onChange={(e) => {
                            const link = e.target.value.trim();
                            setTrainingForm({
                              ...trainingForm,
                              linkUrl: link,
                              ...(link
                                ? { fileUrl: link, fileType: 'LINK', fileSize: '', fileOriginalName: '' }
                                : (String(trainingForm.fileType || '').toUpperCase() === 'LINK'
                                  ? { fileUrl: '', fileType: 'PDF' }
                                  : {})),
                            });
                          }}
                          className="w-full border-2 border-gray-200 rounded-xl p-3 text-sm focus:border-slate-900 outline-none"
                          placeholder="HTTPS://drive.google.com/..."
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{tr('Nếu điền link, học viên/GV sẽ thấy nút "Mở link" thay vì tải file.')}</p>
                    </div>
                  </>
                )}
              </div>
              {trainingTab !== 'softwareLinks' && trainingTab !== 'files' && (
                <ExamSubjectCheckboxGrid
                  catalog={trainingTab === 'guides' ? guideSubjectCatalog : examSubjectsCatalog}
                  value={trainingTab === 'guides' ? selectedGuideSubjects : trainingForm.examSubjects || []}
                  accent="purple"
                  groupLabels={{ admin: examAdminGroupLabel }}
                  onChange={(ids) => setTrainingForm((prev) => ({
                    ...prev,
                    examSubjects: trainingTab === 'guides'
                      ? ids.filter((id) => courseSubjectIds.has(String(id)))
                      : ids,
                  }))}
                />
              )}
              {trainingTab === 'guides' && courseCatalogLoading && (
                <p className="text-xs text-slate-500">Đang tải môn học từ khóa học admin…</p>
              )}
              {trainingTab === 'guides' && courseCatalogError && (
                <p className="text-xs text-slate-700">{courseCatalogError}</p>
              )}
              {trainingTab === 'guides' && !courseCatalogLoading && !courseCatalogError && courseCatalog.length === 0 && (
                <p className="text-xs text-amber-600">Chưa có khóa học trong danh mục admin để lấy môn.</p>
              )}
              {trainingTab === 'guides' && !courseCatalogLoading && !courseCatalogError && courseCatalog.length > 0 && courseSubjectIds.size === 0 && (
                <p className="text-xs text-amber-600">Các khóa học hiện có chưa được gắn môn học.</p>
              )}
              {/* Mô tả - Rich Text Editor (ẩn với khóa học) */}
              {trainingTab !== 'videos' && trainingTab !== 'softwareLinks' && (
                <div>
                  <label className="text-xs font-bold text-gray-500  block mb-1">{tr('Nội dung mô tả (có định dạng)')}</label>
                  <RichTextEditor
                    value={trainingForm.desc || ''}
                    onChange={(val) => setTrainingForm(prev => ({ ...prev, desc: val }))}
                    placeholder={tr('Nhập nội dung mô tả chi tiết...')}
                  />
                </div>
              )}
              <button onClick={() => {
                if (trainingTab === 'softwareLinks') {
                  if (!String(trainingForm.title || '').trim()) {
                    toast.error('Nhập tên phần mềm');
                    return;
                  }
                  if (!String(trainingForm.linkUrl || '').trim()) {
                    toast.error('Nhập link tải / mở');
                    return;
                  }
                  const payload = {
                    title: String(trainingForm.title || '').trim(),
                    linkUrl: String(trainingForm.linkUrl || '').trim(),
                    description: String(trainingForm.description || '').trim(),
                    installGuide: String(trainingForm.installGuide || '').trim(),
                  };
                  if (trainingForm.id) {
                    updateTrainingItem('softwareLinks', trainingForm.id, payload);
                  } else {
                    addTrainingItem('softwareLinks', { ...payload, createdAt: new Date().toISOString().split('T')[0] });
                  }
                  setTrainingForm(null);
                  return;
                }
                if (!trainingForm.title?.trim()) {
                  showGlobalModal({ title: 'Thiếu thông tin', content: 'Vui lòng nhập tiêu đề bài học!', type: 'warning' });
                  return;
                }
                if (
                  trainingTab !== 'files'
                  && !(trainingTab === 'guides' ? selectedGuideSubjects : trainingForm.examSubjects || []).length
                ) {
                  showGlobalModal({ title: 'Thiếu thông tin', content: 'Vui lòng chọn ít nhất một môn học!', type: 'warning' });
                  return;
                }
                const trainingPayload = trainingTab === 'files'
                  ? (() => {
                    const selectedCourse = courseCatalog.find(
                      (course) => String(course._id || course.id) === String(trainingForm.courseId || ''),
                    );
                    if (!selectedCourse) {
                      toast.error('Hãy chọn khóa học trong danh mục admin trước khi lưu tài liệu.');
                      return null;
                    }
                    const link = String(trainingForm.linkUrl || '').trim()
                      || (/^https?:\/\//i.test(String(trainingForm.fileUrl || '')) ? String(trainingForm.fileUrl).trim() : '');
                    const courseData = {
                      courseId: String(selectedCourse._id || selectedCourse.id),
                      courseName: selectedCourse.name,
                      examSubjects: Array.isArray(selectedCourse.examSubjects) ? selectedCourse.examSubjects : [],
                    };
                    if (link || String(trainingForm.fileType || '').toUpperCase() === 'LINK') {
                      const url = link || String(trainingForm.fileUrl || '').trim();
                      return {
                        ...trainingForm,
                        ...courseData,
                        fileUrl: url,
                        url,
                        fileType: 'LINK',
                        fileSize: '',
                        fileOriginalName: '',
                        linkUrl: undefined,
                      };
                    }
                    return { ...trainingForm, ...courseData, fileType: trainingForm.fileType || 'PDF' };
                  })()
                  : trainingTab === 'guides'
                    ? { ...trainingForm, examSubjects: selectedGuideSubjects }
                    : trainingTab === 'videos'
                      ? stripTransientVideoFields(trainingForm)
                      : trainingForm;
                if (trainingTab === 'files' && !trainingPayload) return;
                if (trainingTab === 'videos') {
                  const cleanCourseId = String(trainingPayload.courseId || '').trim();
                  const editingId = String(trainingForm.id || trainingForm._id || '');
                  if (cleanCourseId) {
                    const duplicate = teacherVideoItems.find((item) => {
                      const itemId = String(item.id || item._id || '');
                      if (editingId && itemId === editingId) return false;
                      const itemCourseId = String(item.courseId || item.course_id || '');
                      return itemCourseId === cleanCourseId || (!itemCourseId && itemId === cleanCourseId);
                    });
                    if (duplicate) {
                      toast.warning(`Khóa học Admin này đã tồn tại trong danh sách ("${duplicate.title}").`);
                      return;
                    }
                  }
                  const videoPayload = {
                    ...trainingPayload,
                    courseId: cleanCourseId,
                    chapters: Array.isArray(trainingPayload.chapters) ? trainingPayload.chapters : [],
                  };
                  if (trainingForm.id) {
                    updateTrainingItem('videos', trainingForm.id, videoPayload);
                  } else {
                    addTrainingItem('videos', { ...videoPayload, createdAt: new Date().toISOString().split('T')[0] });
                  }
                  setTrainingForm(null);
                  return;
                }
                if (trainingForm.id) {
                  updateTrainingItem(trainingTab, trainingForm.id, trainingPayload);
                } else {
                  addTrainingItem(trainingTab, { ...trainingPayload, createdAt: new Date().toISOString().split('T')[0] });
                }
                setTrainingForm(null);
              }} className="w-full sm:w-auto min-h-11 justify-center bg-red-600 hover:bg-red-600 text-white px-6 py-3 rounded-2xl font-bold text-[15px] shadow-md transition flex items-center gap-2">
                <Save size={15} /> {tr(trainingForm.id ? 'Cập nhật' : 'Thêm mới')}
              </button>
            </div>
          )}

          {/* ===== TEACHER EXAM RESULTS TAB ===== */}
          {trainingTab === 'exam-results-gv' && (() => {
            // Dùng danh sách GV thật (safeTeachersList) thay vì examResults riêng
            const gvResults = teachersForExamResults.filter(t => t.testDate || t.testScore > 0 || t.status === 'Locked');
            const filteredGv = gvResults.filter(t =>
              !erGvSearch || (t.name || '').toLowerCase().includes(erGvSearch.toLowerCase())
            );
            return (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="relative w-full sm:w-56">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input value={erGvSearch} onChange={e => setErGvSearch(e.target.value)}
                      className="w-full pl-8 pr-4 py-2.5 min-h-11 border-2 border-gray-200 rounded-2xl text-[15px] focus:border-amber-400 outline-none"
                      placeholder="Tìm theo tên giảng viên..." />
                  </div>
                  <span className="text-xs text-gray-400 font-bold sm:ml-auto">{filteredGv.length} bản ghi</span>
                </div>
                {filteredGv.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-14 text-center text-gray-400">
                    <Trophy size={36} className="mx-auto mb-3 text-gray-200" />
                    <p className="text-sm font-bold">Chưa có kết quả thi nào</p>
                  </div>
                ) : (
                  <>
                    {/* Mobile: card grid - không bị cắt cột */}
                    <div className="sm:hidden grid grid-cols-1 gap-3">
                      {filteredGv.map(t => {
                        const mcScore = Number(t.testScore) || 0;
                        const isPassedMC = mcScore >= 80;
                        const examDate = resolveTeacherExamDate(t);
                        const statusLabel = t.status === 'active' ? 'CHÍNH THỨC' : t.status === 'Locked' ? 'BỊ KHÓA' : 'ĐANG CHỜ';
                        const statusCls = t.status === 'active'
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : t.status === 'Locked'
                            ? 'bg-red-50 text-red-600 border-red-200'
                            : 'bg-amber-50 text-amber-600 border-amber-200';
                        return (
                          <div key={t.id || t._id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 space-y-3 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 text-xs font-black shrink-0">
                                {(t.name || '?')[0]}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-sm text-gray-800 truncate">{t.name}</p>
                                <p className="text-xs text-gray-400 font-bold truncate">{t.phone}</p>
                              </div>
                              <span className={`shrink-0 inline-flex px-2 py-1 rounded-lg text-[10px] font-black border ${statusCls}`}>{statusLabel}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-center">
                              <div className="rounded-xl bg-slate-50 px-1.5 py-2 min-w-0">
                                <p className="text-[9px] font-black text-slate-400  tracking-wide mb-0.5">TN</p>
                                <p className={`text-sm font-black ${isPassedMC ? 'text-sky-700' : 'text-red-500'}`}>{mcScore}</p>
                                <p className="text-[9px] font-bold text-gray-400 ">{isPassedMC ? 'Đạt' : 'Trượt'}</p>
                              </div>
                              <div className="rounded-xl bg-slate-50 px-1.5 py-2 min-w-0 flex flex-col items-center justify-center">
                                <p className="text-[9px] font-black text-slate-400  tracking-wide mb-0.5">Tự luận</p>
                                {t.practicalFile ? (
                                  <button
                                    type="button"
                                    onClick={() => setGvReviewModal(t)}
                                    className="text-[10px] font-bold text-slate-700 underline truncate max-w-full"
                                    title={practicalFileDisplayName(t.practicalFile)}
                                  >
                                    Xem file
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-gray-300 font-bold italic">Chưa nộp</span>
                                )}
                              </div>
                              <div className="rounded-xl bg-slate-50 px-1.5 py-2 min-w-0">
                                <p className="text-[9px] font-black text-slate-400  tracking-wide mb-0.5">Ngày thi</p>
                                <p className="text-[10px] font-bold text-gray-600 leading-tight">
                                  {examDate
                                    ? examDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' })
                                    : 'N/A'}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 justify-end">
                              {String(t.status || '').toLowerCase() === 'pending' && t.practicalFile ? (
                                <>
                                  <button type="button" onClick={() => ctxUpdateTeacher(t.id || t._id, { practicalStatus: 'passed', status: 'active' })} className="px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-[10px] font-black border border-emerald-200">Chấm đạt</button>
                                  <button type="button" onClick={() => ctxUpdateTeacher(t.id || t._id, { practicalStatus: 'failed', status: 'Locked', lockReason: 'Bài thi Tự luận/Thực hành chưa đạt yêu cầu' })} className="px-2.5 py-1.5 rounded-xl bg-red-50 text-red-600 text-[10px] font-black border border-red-200">Chấm trượt</button>
                                </>
                              ) : String(t.status || '').toLowerCase() === 'active' ? (
                                <span className="text-xs text-sky-700 font-black">Xong</span>
                              ) : String(t.status || '').toLowerCase() === 'locked' ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const id = t.id || t._id;
                                    try {
                                      await ctxUpdateTeacher(id, {
                                        status: 'pending',
                                        lockReason: null,
                                        practicalStatus: 'none',
                                        practicalFile: null,
                                        testScore: 0,
                                        testStatus: null,
                                        testDate: null,
                                      });
                                      toast.success('Đã mở khóa - giảng viên có thể vào thi lại.');
                                    } catch (e) {
                                      toast.error(e?.message || 'Không cập nhật được. Cần quyền Super Admin hoặc quyền Đào tạo trên tài khoản nhân viên.');
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-white text-gray-800 text-[10px] font-black border-2 border-gray-800"
                                >
                                  Cho thi lại
                                </button>
                              ) : (
                                <span className="text-[10px] text-gray-400 font-bold border px-2 py-1 border-gray-100 rounded-lg">Đang thi...</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop/tablet: table */}
                    <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                      <div className="cms-table-wrap">
                        <table className="w-full text-left border-collapse min-w-[720px]">
                          <thead>
                            <tr className="bg-blue-50 border-b border-blue-100">
                              <th className="px-3 py-3 text-[11px] font-black text-blue-700  tracking-wide">Giảng viên</th>
                              <th className="px-3 py-3 text-[11px] font-black text-blue-700  tracking-wide text-center">Trắc nghiệm</th>
                              <th className="px-3 py-3 text-[11px] font-black text-blue-700  tracking-wide text-center">Bài tự luận (tệp)</th>
                              <th className="px-3 py-3 text-[11px] font-black text-blue-700  tracking-wide text-center">Trạng thái</th>
                              <th className="px-3 py-3 text-[11px] font-black text-blue-700  tracking-wide">Ngày thi</th>
                              <th className="px-3 py-3 text-[11px] font-black text-blue-700  tracking-wide text-right">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {filteredGv.map(t => {
                              const mcScore = Number(t.testScore) || 0;
                              const isPassedMC = mcScore >= 80;
                              return (
                                <tr key={t.id || t._id} className="hover:bg-blue-50/20 transition-colors">
                                  <td className="px-3 py-3">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 text-xs font-black shrink-0">
                                        {(t.name || '?')[0]}
                                      </div>
                                      <div className="min-w-0">
                                        <span className="font-bold text-sm text-gray-800 block truncate">{t.name}</span>
                                        <span className="text-xs text-gray-400 font-bold">{t.phone}</span>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 text-center">
                                    <div className="flex flex-col items-center">
                                      <span className={`text-lg font-black ${isPassedMC ? 'text-sky-700' : 'text-red-500'}`}>{mcScore}/100</span>
                                      <span className="text-xs cms-min-text-xs text-gray-400 font-bold ">{isPassedMC ? 'Đạt' : 'Trượt'}</span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 text-center">
                                    {t.practicalFile ? (
                                      <button
                                        type="button"
                                        onClick={() => setGvReviewModal(t)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-bold transition-all border border-slate-200 max-w-[200px] truncate"
                                        title={practicalFileDisplayName(t.practicalFile)}
                                      >
                                        <Download size={12} className="shrink-0" />
                                        <span className="truncate">{practicalFileDisplayName(t.practicalFile)}</span>
                                      </button>
                                    ) : (
                                      <span className="text-gray-300 text-xs font-bold italic">Chưa nộp</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-center">
                                    <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-black ${t.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                        t.status === 'Locked' ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-amber-50 text-amber-600 border border-amber-200'
                                      }`}>
                                      {t.status === 'active' ? 'Chính thức' : t.status === 'Locked' ? 'Bị khóa' : 'Đang chờ'}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3">
                                    <span className="text-xs text-gray-400 font-bold">
                                      {(() => {
                                        const d = resolveTeacherExamDate(t);
                                        return d
                                          ? d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                                          : 'N/A';
                                      })()}
                                    </span>
                                    {isTeacherExamDateApproximate(t) && (
                                      <span className="block text-xs cms-min-text-xs text-amber-600 font-bold mt-0.5">Ước lượng từ cập nhật hồ sơ</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-right">
                                    <div className="flex justify-end gap-1 flex-wrap">
                                      {String(t.status || '').toLowerCase() === 'pending' && t.practicalFile ? (
                                        <>
                                          <button onClick={() => ctxUpdateTeacher(t.id || t._id, { practicalStatus: 'passed', status: 'active' })} className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-black tracking-wide border border-emerald-200">Chấm đạt</button>
                                          <button onClick={() => ctxUpdateTeacher(t.id || t._id, { practicalStatus: 'failed', status: 'Locked', lockReason: 'Bài thi Tự luận/Thực hành chưa đạt yêu cầu' })} className="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-black tracking-wide border border-red-200">Chấm trượt</button>
                                        </>
                                      ) : String(t.status || '').toLowerCase() === 'active' ? (
                                        <span className="text-xs text-sky-700 font-black">Xong</span>
                                      ) : String(t.status || '').toLowerCase() === 'locked' ? (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const id = t.id || t._id;
                                            try {
                                              await ctxUpdateTeacher(id, {
                                                status: 'pending',
                                                lockReason: null,
                                                practicalStatus: 'none',
                                                practicalFile: null,
                                                testScore: 0,
                                                testStatus: null,
                                                testDate: null,
                                              });
                                              toast.success('Đã mở khóa - giảng viên có thể vào thi lại.');
                                            } catch (e) {
                                              toast.error(e?.message || 'Không cập nhật được. Cần quyền Super Admin hoặc quyền Đào tạo trên tài khoản nhân viên.');
                                            }
                                          }}
                                          className="relative z-10 px-2 py-1.5 rounded-lg bg-white text-gray-800 hover:bg-gray-50 text-xs font-black border-2 border-gray-800 shadow-sm cursor-pointer"
                                        >
                                          Cho thi lại
                                        </button>
                                      ) : (
                                        <span className="text-xs text-gray-400 font-bold border px-2 py-1 border-gray-100 rounded-lg">Đang thi...</span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* List items (training content) */}
          {trainingTab === 'questions' && (
            <TeacherQuestionBankPanel />
          )}
          {trainingTab !== 'exam-results-gv' && trainingTab !== 'questions' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="divide-y divide-gray-50">
                {['files', 'softwareLinks'].includes(trainingTab) ? (
                  trainingItems.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-black uppercase tracking-wider text-slate-600">
                          <tr>
                            <th className="w-12 px-4 py-3 text-center">STT</th>
                            <th className="w-24 px-4 py-3">Loại</th>
                            {trainingTab === 'files' && <th className="px-4 py-3">Khóa học</th>}
                            <th className="px-4 py-3">Tiêu đề &amp; Mô tả</th>
                            <th className="w-36 px-4 py-3">{trainingTab === 'softwareLinks' ? 'Link tải' : 'Dung lượng'}</th>
                            <th className="w-28 px-4 py-3 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {[...trainingItems]
                            .sort((a, b) => {
                              const ca = String(a.courseName || '').trim();
                              const cb = String(b.courseName || '').trim();
                              if (ca !== cb) return ca.localeCompare(cb, 'vi');
                              return String(a.title || '').localeCompare(String(b.title || ''), 'vi');
                            })
                            .map((item, idx) => (
                              <tr key={item.id} className="align-middle transition hover:bg-slate-50/70">
                                <td className="px-4 py-3 text-center text-xs font-black text-slate-400">
                                  {idx + 1}
                                </td>
                                <td className="px-4 py-3">
                                  {trainingTab === 'files' ? (
                                    <span className={`inline-flex rounded-lg px-2.5 py-1 text-[11px] font-black text-white shadow-xs ${item.fileType === 'PDF' ? 'bg-red-600' : item.fileType === 'PPTX' ? 'bg-orange-500' : 'bg-sky-500'}`}>
                                      {item.fileType || 'File'}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2.5 py-1 text-[11px] font-black text-sky-700">
                                      <Link2 size={12} aria-hidden="true" /> LINK
                                    </span>
                                  )}
                                </td>
                                {trainingTab === 'files' && (
                                  <td className="px-4 py-3">
                                    {item.courseName ? (
                                      <span className="inline-block rounded-md bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700">
                                        {item.courseName}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-400">Chưa gắn khóa</span>
                                    )}
                                    {item.courseId && !courseCatalog.some((course) => String(course._id || course.id) === String(item.courseId)) && (
                                      <p className="mt-1 text-[11px] font-semibold text-amber-700">Khóa đã gỡ khỏi danh mục</p>
                                    )}
                                  </td>
                                )}
                                <td className="px-4 py-3">
                                  <p className="font-bold text-slate-900">{item.title}</p>
                                  {(trainingTab === 'softwareLinks'
                                    ? (item.description || (item.installGuide || '').replace(/<[^>]*>/g, ''))
                                    : (item.desc?.replace(/<[^>]*>/g, '') || '')) && (
                                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                                      {(trainingTab === 'softwareLinks'
                                        ? (item.description || (item.installGuide || '').replace(/<[^>]*>/g, ''))
                                        : (item.desc?.replace(/<[^>]*>/g, '') || '')).slice(0, 90)}
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-500">
                                  {trainingTab === 'softwareLinks' ? (
                                    item.linkUrl ? (
                                      <a
                                        href={resolveMediaUrl(item.linkUrl)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-block max-w-[160px] truncate font-semibold text-sky-700 hover:underline"
                                        title={item.linkUrl}
                                      >
                                        {item.linkUrl}
                                      </a>
                                    ) : (
                                      <span className="text-slate-400">-</span>
                                    )
                                  ) : (
                                    <span>{item.fileSize || '-'}</span>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setTrainingForm({ ...item })}
                                      className="cms-btn cms-btn-outline cms-btn-icon text-sky-600"
                                      aria-label="Chỉnh sửa"
                                      title="Chỉnh sửa"
                                    >
                                      <Edit3 size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirm({ category: trainingTab, id: item.id, title: item.title })}
                                      className="cms-btn cms-btn-outline cms-btn-icon text-red-600"
                                      aria-label="Xóa"
                                      title="Xóa"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : (
                trainingItems.map(item => (
                  <div key={item.id} className="px-4 sm:px-6 lg:px-8 py-4 lg:py-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between hover:bg-gray-50/50 transition">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1 w-full">
                      {trainingTab === 'videos' && (
                        <button type="button" aria-label={`${tr('Mở giáo trình')} ${item.title}`} className="w-12 h-12 rounded-xl bg-slate-900 flex items-center justify-center flex-shrink-0 cursor-pointer hover:scale-105 transition" onClick={() => setCourseBuilderMode(item)}>
                          <BookOpen size={20} className="text-white" />
                        </button>
                      )}
                      {trainingTab === 'guides' && (
                        <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-2xl flex-shrink-0">
                          {item.icon || 'Tài liệu'}
                        </div>
                      )}
                      {trainingTab === 'files' && (
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xs font-black text-slate-700 flex-shrink-0 shadow-sm ${item.fileType === 'PDF' ? 'bg-slate-100' : item.fileType === 'PPTX' ? 'bg-orange-500' : 'bg-sky-500'
                          }`}>
                          {item.fileType || 'File'}
                        </div>
                      )}
                      {trainingTab === 'softwareLinks' && (
                        <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center flex-shrink-0">
                          <Link2 size={20} aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-[15px] sm:text-base text-gray-800 line-clamp-2">{item.title}</p>
                          {trainingTab === 'videos' && (
                            item.linkedCatalogCourse ? (
                              <span className="inline-flex items-center rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-bold text-sky-700">
                                {tr('Đồng bộ từ khóa Admin')}
                              </span>
                            ) : item.courseId ? (
                              !courseCatalogLoading && !courseCatalogError ? (
                                <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                                  {tr('Khóa Admin đã gỡ khỏi danh mục')}
                                </span>
                              ) : null
                            ) : (
                              <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                {tr('Khóa video tự tạo')}
                              </span>
                            )
                          )}
                        </div>
                        {trainingTab === 'videos' && (() => {
                          const { chaptersCount, lessonsCount } = countVideoCourseStats(item);
                          return (
                            <p className="text-xs text-slate-500 mt-0.5">
                              {chaptersCount > 0 || lessonsCount > 0
                                ? `${chaptersCount} ${tr('chương')} · ${lessonsCount} video`
                                : tr('Chưa có bài giảng')}
                            </p>
                          );
                        })()}
                        {trainingTab === 'files' && item.courseName && (
                          <p className="text-xs font-semibold text-sky-700 mt-0.5">Khóa học: {item.courseName}</p>
                        )}
                        {trainingTab === 'files' && item.courseId && !courseCatalog.some((course) => String(course._id || course.id) === String(item.courseId)) && (
                          <p className="text-xs font-semibold text-amber-700 mt-0.5">Khóa học đã gỡ khỏi danh mục; tài liệu cũ vẫn được giữ lại.</p>
                        )}
                        {trainingTab === 'softwareLinks' && item.linkUrl && (
                          <p className="text-xs sm:text-[13px] text-sky-700 font-semibold mt-0.5 truncate">{item.linkUrl}</p>
                        )}
                        <p className="text-xs sm:text-[13px] text-gray-400 line-clamp-2">
                          {trainingTab === 'softwareLinks'
                            ? (item.description || (item.installGuide || '').replace(/<[^>]*>/g, '') || '').slice(0, 80)
                            : (item.desc?.replace(/<[^>]*>/g, '') || '').slice(0, 80)}
                        </p>
                        {item.duration && <p className="text-xs text-slate-700 mt-0.5">⏱ {item.duration}</p>}
                        {item.fileSize && <p className="text-xs text-gray-400 mt-0.5">{item.fileSize}</p>}
                      </div>
                    </div>
                    <div className="cms-card-actions w-full sm:w-auto sm:ml-3 self-stretch sm:self-auto">
                      {trainingTab === 'videos' && (
                        <button type="button" onClick={() => setCourseBuilderMode(item)} className="cms-btn cms-btn-outline cms-btn-sm text-sky-700 border-sky-100 bg-sky-50 hover:bg-sky-100">
                          <Layers size={13} /> {tr('Giáo trình')}
                        </button>
                      )}
                      <button type="button" onClick={() => setTrainingForm(trainingTab === 'videos' ? stripTransientVideoFields(item) : { ...item })}
                        className="cms-btn cms-btn-outline cms-btn-icon text-sky-600" aria-label={tr('Chỉnh sửa')} title={tr('Chỉnh sửa')}><Edit3 size={16} /></button>
                      <button type="button" onClick={() => setDeleteConfirm({ category: trainingTab, id: item.id, title: item.title })}
                        className="cms-btn cms-btn-outline cms-btn-icon text-red-600" aria-label={tr('Xóa')} title={tr('Xóa')}><Trash2 size={16} /></button>
                    </div>
                  </div>
                ))
                )}
                {trainingTab === 'videos' && courseCatalogError && (
                  <div className="px-4 py-3 text-center text-xs text-amber-700 bg-amber-50 border-t border-amber-100">
                    Không tải được danh mục khóa học Admin ({courseCatalogError}). Khóa video tự tạo vẫn quản lý bình thường.
                  </div>
                )}
                {trainingTab === 'videos' && trainingItems.length === 0 && (
                  <div className="p-10 sm:p-12 text-center text-gray-500">
                    <BookOpen size={40} className="mx-auto mb-3 text-gray-300" />
                    <p className="text-sm font-bold text-slate-700">{tr('Chưa có khóa học video đào tạo nào')}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {tr('Bấm "Đồng bộ khóa Admin" để lấy tất cả khóa hiện có từ danh mục Admin hoặc tự tạo khóa video mới.')}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        disabled={syncingCatalog || courseCatalogLoading}
                        onClick={handleSyncAllCatalogCourses}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-sky-700 hover:bg-sky-100 transition disabled:opacity-60"
                      >
                        <RefreshCw size={14} className={syncingCatalog ? 'animate-spin' : ''} /> {tr('Đồng bộ khóa học Admin')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogPickerOpen(false);
                          setTrainingForm({
                            title: '',
                            desc: '',
                            coverImage: '',
                            examSubjects: [],
                            courseId: '',
                            chapters: [],
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-600 text-white px-4 py-2 text-xs font-bold transition"
                      >
                        <Plus size={14} /> {tr('Tạo khóa video mới')}
                      </button>
                    </div>
                  </div>
                )}
                {trainingTab !== 'videos' && trainingTab !== 'questions' && (trainingItems || []).length === 0 && (
                  <div className="p-12 text-center text-gray-400">
                    <BookOpen size={40} className="mx-auto mb-3 text-gray-300" />
                    <p className="text-sm">Chưa có nội dung nào</p>
                    <p className="text-xs text-gray-300 mt-1">Bấm "Thêm" để tạo nội dung đào tạo cho giảng viên</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ===== MODAL KẾT QUẢ THI GIẢNG VIÊN ===== */}
      {erGvForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] w-full max-w-2xl overflow-hidden shadow-2xl animate-in zoom-in duration-300">
            <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between gap-3 text-slate-900">
              <h3 className="font-bold text-lg sm:text-xl flex items-center gap-2 sm:gap-3 min-w-0">
                <GraduationCap size={22} className="shrink-0 text-slate-600" /> {erGvForm.id ? 'Chỉnh sửa kết quả' : 'Thêm kết quả thi Giảng viên'}
              </h3>
              <button aria-label="Đóng" type="button" onClick={() => setErGvForm(null)} className="shrink-0 inline-flex items-center justify-center min-w-10 min-h-10 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 rounded-full transition"><X size={20} /></button>
            </div>
            <div className="p-4 sm:p-8 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-gray-500  block mb-1">Giảng viên</label>
                  <CmsSelect value={erGvForm.teacherId || ''}
                    onChange={e => { const t = teachersForExamResults.find(x => String(x.id) === e.target.value || String(x._id) === e.target.value); setErGvForm({ ...erGvForm, teacherId: e.target.value, teacherName: t?.name || '' }); }}
                    className="w-full border-2 border-gray-200 rounded-xl p-3 focus:border-blue-500 outline-none text-sm font-bold">
                    <option value="">-- Chọn giảng viên --</option>
                    {teachersForExamResults.map(t => (<option key={t.id || t._id} value={t.id || t._id}>{t.name}</option>))}
                  </CmsSelect>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-500  block mb-1">Bài / Môn thi</label>
                  <CmsSelect value={erGvForm.subject || ''} onChange={e => setErGvForm({ ...erGvForm, subject: e.target.value })}
                    className="w-full border-2 border-gray-200 rounded-xl p-3 focus:border-blue-500 outline-none text-sm font-bold">
                    <option value="BÀI TEST GIẢNG VIÊN">Bài test giảng viên</option>
                    <option value="THỰC HÀNH GIẢNG DẠY">Thực hành giảng dạy</option>
                    <option value="Khác">Khác</option>
                  </CmsSelect>
                </div>
              </div>
              <div className="bg-blue-50 rounded-2xl p-4 space-y-3 border border-blue-100">
                <p className="text-xs font-black text-blue-700  tracking-widest">Phần trắc nghiệm</p>
                <div className="grid grid-cols-2 gap-4">
                  <div><label className="text-xs font-bold text-gray-500  block mb-1">Điểm Trắc nghiệm (0-100)</label><input type="number" min="0" max="100" value={erGvForm.testScore || ''} onChange={e => setErGvForm({ ...erGvForm, testScore: e.target.value })} className="w-full border-2 border-blue-200 rounded-xl p-3 focus:border-blue-500 outline-none text-sm font-bold text-blue-800" placeholder="Chấm theo thang điểm 100" /></div>
                  <div><label className="text-xs font-bold text-gray-500  block mb-1">Ngày thi</label><input type="datetime-local" value={erGvForm.testDate ? new Date(erGvForm.testDate).toISOString().slice(0, 16) : ''} onChange={e => setErGvForm({ ...erGvForm, testDate: new Date(e.target.value).toISOString() })} className="w-full border-2 border-gray-200 rounded-xl p-3 focus:border-blue-500 outline-none text-sm" /></div>
                </div>
              </div>
              <div className="bg-slate-100 rounded-2xl p-4 space-y-3 border border-slate-200">
                <p className="text-xs font-black text-slate-700  tracking-widest">Bài tự luận & ghi chú</p>
                <div><label className="text-xs font-bold text-gray-500  block mb-1">Đánh giá chung (Ghi chú)</label><textarea value={erGvForm.testNotes || ''} onChange={e => setErGvForm({ ...erGvForm, testNotes: e.target.value })} rows={2} className="w-full border-2 border-slate-200 rounded-xl p-3 focus:border-slate-900 outline-none text-sm resize-none" placeholder="Đánh giá kết quả của giảng viên..." /></div>
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center bg-gray-50 rounded-2xl p-4 border border-gray-100">
                <p className="text-[15px] font-black text-gray-700 flex-1">Kết quả: Xét duyệt Giảng dạy?</p>
                <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                  <button onClick={() => setErGvForm({ ...erGvForm, status: 'active' })}
                    className={`flex-1 px-5 py-3 rounded-2xl text-[12px] font-black transition-all duration-300 border-2 ${erGvForm.status === 'active'
                        ? 'bg-red-50 border border-red-200 border-transparent text-red-700 shadow-md scale-[1.02]'
                        : 'bg-white border-gray-200 text-gray-400 hover:border-slate-200 hover:text-slate-700 hover:bg-slate-100/50 hover:scale-[1.02]'
                      }`}>Đạt (cấp quyền)</button>
                  <button onClick={() => setErGvForm({ ...erGvForm, status: 'Locked' })}
                    className={`flex-1 px-5 py-3 rounded-2xl text-[12px] font-black transition-all duration-300 border-2 ${erGvForm.status === 'Locked'
                        ? 'bg-red-600 border-transparent text-white shadow-md scale-[1.02]'
                        : 'bg-white border-gray-200 text-gray-400 hover:border-red-200 hover:text-red-500 hover:bg-red-50/50 hover:scale-[1.02]'
                      }`}>Chưa đạt (khóa lại)</button>
                </div>
              </div>
            </div>
            <div className="px-4 sm:px-8 pb-4 sm:pb-8 flex flex-col sm:flex-row gap-3">
              <button type="button" onClick={() => setErGvForm(null)} className="flex-1 min-h-11 py-3 border-2 border-gray-200 rounded-2xl font-semibold text-gray-600">Huỷ</button>
              <button type="button" onClick={async () => {
                if (!erGvForm.teacherId) { toast.error('Vui lòng chọn giảng viên!'); return; }
                try {
                  await ctxUpdateTeacher(erGvForm.teacherId, {
                    testScore: Number(erGvForm.testScore) || 0,
                    testStatus: erGvForm.status === 'active' ? 'passed' : 'failed',
                    testDate: erGvForm.testDate || new Date().toISOString(),
                    testNotes: erGvForm.testNotes || '',
                    status: erGvForm.status || 'Locked'
                  });
                  toast.success('Đã cập nhật kết quả và trạng thái Giảng viên!');
                  setErGvForm(null);
                  fetchTeachers();
                } catch (err) {
                  toast.error('Lỗi cập nhật: ' + (err.message || 'Không xác định'));
                }
              }} className="flex-1 min-h-11 py-3 bg-red-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2">
                <Save size={16} /> Lưu & Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xem / tải bài thực hành */}
      {gvReviewModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-4 rounded-t-2xl shrink-0">
              <h3 className="text-slate-900 font-bold text-lg sm:text-xl flex items-center gap-2">
                <FileSpreadsheet size={20} className="text-slate-600" /> Kiểm Tra Bài Thực Hành
              </h3>
            </div>
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
              <div className="bg-gray-50 rounded-xl p-4 space-y-1">
                <p className="text-sm"><strong>Giảng viên:</strong> {gvReviewModal.name}</p>
                <p className="text-sm break-all"><strong>Tệp:</strong> {practicalFileDisplayName(gvReviewModal.practicalFile)}</p>
                <p className="text-sm"><strong>Điểm trắc nghiệm:</strong> {gvReviewModal.testScore ?? 0}/100</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={practicalFileDownloadUrl(gvReviewModal.practicalFile)}
                  className="flex-1 flex items-center justify-center gap-2 py-3 bg-gray-800 text-white rounded-xl font-bold hover:bg-black transition-all text-sm"
                >
                  <Download size={16} /> Tải file về
                </a>
                <a
                  href={practicalFileViewUrl(gvReviewModal.practicalFile)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 py-3 border-2 border-blue-200 text-blue-700 rounded-xl font-bold hover:bg-blue-50 transition-all text-sm"
                >
                  <FileText size={16} /> Mở xem trực tiếp
                </a>
              </div>
            </div>
            <div className="px-4 sm:px-6 pb-4 sm:pb-6 flex flex-col sm:flex-row gap-3 shrink-0">
              <button type="button" onClick={() => setGvReviewModal(null)} className="flex-1 min-h-11 py-3 border-2 border-gray-200 rounded-2xl font-semibold text-gray-600 hover:bg-gray-50">
                Đóng
              </button>
              {String(gvReviewModal.status || '').toLowerCase() === 'pending' && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await ctxUpdateTeacher(gvReviewModal.id || gvReviewModal._id, { practicalStatus: 'passed', status: 'active' });
                      toast.success('Đã chấm đạt bài thực hành.');
                      setGvReviewModal(null);
                      fetchTeachers();
                    } catch (e) {
                      toast.error(e?.message || 'Không cập nhật được.');
                    }
                  }}
                  className="flex-1 min-h-11 py-3 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-600 flex items-center justify-center gap-2 text-[15px]"
                >
                  <CheckCircle2 size={16} /> Chấm đạt
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
