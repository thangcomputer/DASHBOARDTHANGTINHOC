import { apiFetch, uploadWithAuth } from './api';
import { LEARNING_GOAL_CHANGED_EVENT } from '../utils/learningGoal';

function emitLearningGoalChanged() {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(LEARNING_GOAL_CHANGED_EVENT));
  } catch { /* ignore */ }
}

async function parse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const err = new Error(data.message || `Lỗi ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const lessonPracticeApi = {
  admin: {
    subjects: async () => parse(await apiFetch('/lesson-practice/subjects')),
    courses: async () => parse(await apiFetch('/lesson-practice/courses')),
    createSubject: async (body) => parse(await apiFetch('/lesson-practice/subjects', { method: 'POST', body: JSON.stringify(body) })),
    updateSubject: async (id, body) => parse(await apiFetch(`/lesson-practice/subjects/${id}`, { method: 'PATCH', body: JSON.stringify(body) })),
    deleteSubject: async (id) => parse(await apiFetch(`/lesson-practice/subjects/${id}`, { method: 'DELETE' })),
    seedDefaults: async () => parse(await apiFetch('/lesson-practice/subjects/seed-defaults', { method: 'POST', body: '{}' })),
    units: async (subjectId) => parse(await apiFetch(`/lesson-practice/subjects/${subjectId}/units`)),
    reorderUnits: async (subjectId, unitIds) => parse(await apiFetch(`/lesson-practice/subjects/${subjectId}/units/reorder`, { method: 'PATCH', body: JSON.stringify({ unitIds }) })),
    createUnit: async (subjectId, body) => parse(await apiFetch(`/lesson-practice/subjects/${subjectId}/units`, { method: 'POST', body: JSON.stringify(body) })),
    updateUnit: async (id, body) => parse(await apiFetch(`/lesson-practice/units/${id}`, { method: 'PATCH', body: JSON.stringify(body) })),
    deleteUnit: async (id) => parse(await apiFetch(`/lesson-practice/units/${id}`, { method: 'DELETE' })),
    items: async (unitId) => parse(await apiFetch(`/lesson-practice/units/${unitId}/items`)),
    createItem: async (unitId, body) => parse(await apiFetch(`/lesson-practice/units/${unitId}/items`, { method: 'POST', body: JSON.stringify(body) })),
    updateItem: async (id, body) => parse(await apiFetch(`/lesson-practice/items/${id}`, { method: 'PATCH', body: JSON.stringify(body) })),
    deleteItem: async (id) => parse(await apiFetch(`/lesson-practice/items/${id}`, { method: 'DELETE' })),
    progress: async (subjectId) => parse(await apiFetch(`/lesson-practice/progress${subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ''}`)),
    exportBackup: async (courseId = '') => parse(await apiFetch(
      `/lesson-practice/backup/export${courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''}`,
    )),
    importBackup: async (file, courseId = '') => {
      const fd = new FormData();
      fd.append('file', file);
      if (courseId) fd.append('courseId', courseId);
      return uploadWithAuth('/lesson-practice/backup/import', fd);
    },
  },
  student: {
    subjects: async () => parse(await apiFetch('/lesson-practice/my/subjects')),
    checkoutCourse: async (courseId) => parse(await apiFetch(`/lesson-practice/my/courses/${encodeURIComponent(courseId)}/checkout`, { method: 'POST', body: '{}' })),
    getCoursePurchaseSession: async (sessionId) => parse(await apiFetch(`/lesson-practice/my/course-purchase-sessions/${encodeURIComponent(sessionId)}`)),
    simulateCoursePurchase: async (sessionId) => parse(await apiFetch(`/lesson-practice/my/course-purchase-sessions/${encodeURIComponent(sessionId)}/simulate-paid`, { method: 'POST', body: '{}' })),
    units: async (subjectId, courseId = '') => parse(await apiFetch(
      `/lesson-practice/my/subjects/${subjectId}/units${courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''}`,
    )),
    unit: async (unitId) => parse(await apiFetch(`/lesson-practice/my/units/${unitId}`)),
    markSection: async (unitId, section, itemId, extra = {}) => {
      const watchRatio = extra?.watchRatio ?? (section === 'video' ? 1 : undefined);
      const body = { itemId, ...extra, ...(watchRatio !== undefined ? { watchRatio } : {}) };
      const res = await parse(await apiFetch(`/lesson-practice/my/units/${unitId}/sections/${section}`, {
        method: 'POST',
        body: JSON.stringify(body),
      }));
      if (section === 'video') emitLearningGoalChanged();
      return res;
    },
    confirm: async (itemId, body) => {
      const res = await parse(await apiFetch(`/lesson-practice/my/items/${itemId}/confirm`, {
        method: 'POST',
        body: JSON.stringify(body),
      }));
      if (res?.data && !res.data.retry) emitLearningGoalChanged();
      return res;
    },
    resetPractice: async (unitId, practiceGroupId = '') => parse(await apiFetch(`/lesson-practice/my/units/${unitId}/reset-practice`, {
      method: 'POST',
      body: JSON.stringify({ practiceGroupId }),
    })),
    learningGoal: async () => parse(await apiFetch('/lesson-practice/my/learning-goal')),
    setLearningGoal: async (period, hoursPerDay) => parse(await apiFetch('/lesson-practice/my/learning-goal', {
      method: 'PUT',
      body: JSON.stringify({ period, hoursPerDay }),
    })),
    studyHeartbeat: async () => parse(await apiFetch('/lesson-practice/my/study-heartbeat', { method: 'POST', body: '{}' })),
    learningLeaderboard: async () => parse(await apiFetch('/lesson-practice/my/learning-leaderboard')),
    resumePoint: async () => parse(await apiFetch('/lesson-practice/my/resume-point')),
    saveResumePoint: async ({ unitId, sectionId, courseId }) => parse(await apiFetch('/lesson-practice/my/resume-point', {
      method: 'PUT',
      body: JSON.stringify({ unitId, sectionId, courseId }),
    })),
  },
  upload: async (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return uploadWithAuth('/lesson-practice/upload', fd);
  },
  uploadFile: async (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return uploadWithAuth('/lesson-practice/upload-file', fd);
  },
};

export default lessonPracticeApi;
