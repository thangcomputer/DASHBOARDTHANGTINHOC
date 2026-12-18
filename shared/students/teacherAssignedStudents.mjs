const CANCELLED_STATUSES = new Set([
  'cancelled',
  'canceled',
  'refunded',
  'thôi học',
  'đã hủy',
  'hủy',
  'đã hoàn phí',
]);

const PAUSED_STATUSES = new Set([
  'paused',
  'pending_payment',
  'tạm dừng',
  'chờ đóng phí',
]);

const COMPLETED_STATUSES = new Set([
  'completed',
  'hoàn thành',
  'hoan thanh',
]);

/** Extract string ID from raw teacherId field (string or populated object). */
export function extractTeacherId(value) {
  if (!value) return '';
  if (typeof value === 'object') return String(value._id || value.id || '').trim();
  return String(value).trim();
}

/** Detect placeholder root course labels that do not represent a real course. */
export function isPlaceholderCourseName(name) {
  const normalized = String(name || '').trim().toLowerCase();
  return !normalized || normalized === '(đã hủy)' || normalized === 'chưa xếp lớp';
}

/** Normalize enrollment status from raw status and session counts. */
export function normalizeEnrollmentStatus(rawStatus, completedSessions, totalSessions) {
  const status = String(rawStatus || '').trim().toLowerCase();
  if (CANCELLED_STATUSES.has(status)) return 'cancelled';
  if (PAUSED_STATUSES.has(status)) return 'paused';
  if (COMPLETED_STATUSES.has(status)) return 'completed';
  const total = Number(totalSessions) || 0;
  const completed = Number(completedSessions) || 0;
  if (total > 0 && completed >= total) return 'completed';
  return 'active';
}

function enrollmentStatusRank(status) {
  if (status === 'active') return 0;
  if (status === 'paused') return 1;
  if (status === 'completed') return 2;
  return 3;
}

/**
 * Filter a raw student's structured enrollments/courses to only those assigned to `teacherId`.
 * Deduplicates by explicit enrollment ID and orders active/primary enrollments first.
 */
export function filterTeacherRawEnrollments(rawStudent, teacherId) {
  const rawList = Array.isArray(rawStudent?.enrollments) && rawStudent.enrollments.length > 0
    ? rawStudent.enrollments
    : (Array.isArray(rawStudent?.courses) && rawStudent.courses.length > 0 ? rawStudent.courses : []);

  const hasStructuredEnrollments = rawList.length > 0;
  const tid = String(teacherId || '').trim();
  if (!hasStructuredEnrollments || !tid) {
    return { hasStructuredEnrollments, enrollments: [] };
  }

  const seenIds = new Set();
  const matched = [];
  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    if (extractTeacherId(entry.teacherId) !== tid) continue;
    const status = normalizeEnrollmentStatus(
      entry.status,
      entry.completedSessions,
      entry.totalSessions,
    );
    const courseLabel = entry.courseName || entry.course || entry.name;
    if (status !== 'cancelled' && isPlaceholderCourseName(courseLabel)) continue;

    const explicitId = String(entry._id || entry.id || entry.enrollmentId || '').trim();
    if (explicitId) {
      if (seenIds.has(explicitId)) continue;
      seenIds.add(explicitId);
    }
    matched.push(entry);
  }

  matched.sort((a, b) => {
    const rankDiff = enrollmentStatusRank(
      normalizeEnrollmentStatus(a.status, a.completedSessions, a.totalSessions),
    ) - enrollmentStatusRank(
      normalizeEnrollmentStatus(b.status, b.completedSessions, b.totalSessions),
    );
    if (rankDiff !== 0) return rankDiff;
    return Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary));
  });

  return { hasStructuredEnrollments, enrollments: matched };
}

/**
 * Expand teacher-scoped DemoStudent records into active overview assignment rows.
 * Only active, non-completed, non-placeholder enrollments are included and deduplicated.
 * @param {Array<Record<string, any>>} students
 * @returns {Array<{
 *   key: string;
 *   studentId: string;
 *   enrollmentId?: string;
 *   name: string;
 *   color: string;
 *   avatar?: string;
 *   course: string;
 *   status: 'Đang học' | 'Cần hỗ trợ';
 *   completedSessions: number;
 *   totalSessions: number;
 *   remainingSessions: number;
 *   progress: number;
 * }>}
 */
export function buildTeacherOverviewAssignments(students) {
  const result = [];
  const seenKeys = new Set();
  const seenEnrollmentKeys = new Set();

  for (const student of Array.isArray(students) ? students : []) {
    if (!student || !student.id) continue;
    const baseStatus = student.status === 'Cần hỗ trợ' ? 'Cần hỗ trợ' : 'Đang học';
    const enrollments = Array.isArray(student.enrollments) ? student.enrollments : [];

    if (enrollments.length > 0) {
      enrollments.forEach((enrollment, idx) => {
        if (!enrollment) return;
        const status = normalizeEnrollmentStatus(
          enrollment.status,
          enrollment.completedSessions,
          enrollment.totalSessions,
        );
        if (status !== 'active') return;
        const courseName = String(enrollment.courseName || '').trim();
        if (isPlaceholderCourseName(courseName)) return;

        const enrollmentId = String(enrollment.id || '').trim();
        if (enrollmentId) {
          const eidKey = `${student.id}::${enrollmentId}`;
          if (seenEnrollmentKeys.has(eidKey)) return;
          seenEnrollmentKeys.add(eidKey);
        }

        const key = `${student.id}-${enrollmentId || idx}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);

        const totalSessions = Number(enrollment.totalSessions) > 0 ? Number(enrollment.totalSessions) : 12;
        const completedSessions = Math.max(0, Number(enrollment.completedSessions) || 0);
        const remainingSessions = Math.max(0, totalSessions - completedSessions);
        const progress = totalSessions > 0
          ? Math.max(0, Math.min(100, Math.round((completedSessions / totalSessions) * 100)))
          : 0;

        result.push({
          key,
          studentId: student.id,
          enrollmentId: enrollmentId || undefined,
          name: student.name,
          color: student.color,
          avatar: student.avatar,
          course: courseName,
          status: baseStatus,
          completedSessions,
          totalSessions,
          remainingSessions,
          progress,
        });
      });
      continue;
    }

    const legacyStatus = normalizeEnrollmentStatus(
      student.enrollmentStatus || student.status,
      student.completedSessions,
      student.totalSessions,
    );
    const courseName = String(student.course || '').trim();
    if (legacyStatus !== 'active' || isPlaceholderCourseName(courseName)) continue;

    const key = String(student.id);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const totalSessions = Number(student.totalSessions) > 0 ? Number(student.totalSessions) : 12;
    const completedSessions = Math.max(0, Number(student.completedSessions) || 0);
    const remainingSessions = Math.max(0, totalSessions - completedSessions);
    const progress = totalSessions > 0
      ? Math.max(0, Math.min(100, Math.round((completedSessions / totalSessions) * 100)))
      : 0;

    result.push({
      key,
      studentId: student.id,
      enrollmentId: undefined,
      name: student.name,
      color: student.color,
      avatar: student.avatar,
      course: courseName,
      status: baseStatus,
      completedSessions,
      totalSessions,
      remainingSessions,
      progress,
    });
  }

  return result;
}

function computeEnrollmentRemaining(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.remainingSessions != null && Number.isFinite(Number(entry.remainingSessions))) {
    return Math.max(0, Number(entry.remainingSessions));
  }
  const total = Number(entry.totalSessions);
  if (Number.isFinite(total) && total > 0) {
    const completed = Math.max(0, Number(entry.completedSessions) || 0);
    return Math.max(0, total - completed);
  }
  return null;
}

function collectTeacherAlerts(pool) {
  const items = (Array.isArray(pool) ? pool : [])
    .map((entry) => ({
      course: String(entry?.courseName || entry?.course || entry?.name || '').trim(),
      alert: String(entry?.teacherAlert || '').trim(),
    }))
    .filter((item) => item.alert);
  if (!items.length) return '';
  if (items.length === 1 && (pool.length <= 1 || !items[0].course)) return items[0].alert;
  return items.map((item) => (item.course ? `[${item.course}] ${item.alert}` : item.alert)).join('\n');
}

function getRawEnrollmentList(rawStudent) {
  if (Array.isArray(rawStudent?.enrollments) && rawStudent.enrollments.length > 0) {
    return rawStudent.enrollments;
  }
  if (Array.isArray(rawStudent?.courses) && rawStudent.courses.length > 0) {
    return rawStudent.courses;
  }
  return [];
}

function uniqueCourseLabel(pool, fallback = 'Chưa cập nhật') {
  const names = [];
  const seen = new Set();
  for (const entry of Array.isArray(pool) ? pool : []) {
    const name = String(entry?.courseName || entry?.course || entry?.name || '').trim();
    if (isPlaceholderCourseName(name)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names.length > 0 ? names.join(', ') : fallback;
}

function sumPoolSessions(pool) {
  const items = Array.isArray(pool) ? pool : [];
  if (items.length === 0) {
    return { remainingSessions: null, totalSessions: null, completedSessions: null };
  }
  if (items.length === 1) {
    const entry = items[0];
    const total = Number(entry?.totalSessions);
    const completed = Number(entry?.completedSessions);
    return {
      remainingSessions: computeEnrollmentRemaining(entry),
      totalSessions: Number.isFinite(total) && total > 0 ? total : null,
      completedSessions: Number.isFinite(completed) ? Math.max(0, completed) : null,
    };
  }
  let remainingSum = 0;
  let hasRemaining = false;
  let totalSum = 0;
  let hasTotal = false;
  let completedSum = 0;
  let hasCompleted = false;
  for (const entry of items) {
    const rem = computeEnrollmentRemaining(entry);
    if (rem != null) {
      remainingSum += rem;
      hasRemaining = true;
    }
    const total = Number(entry?.totalSessions);
    if (Number.isFinite(total) && total > 0) {
      totalSum += total;
      hasTotal = true;
    }
    const completed = Number(entry?.completedSessions);
    if (Number.isFinite(completed)) {
      completedSum += Math.max(0, completed);
      hasCompleted = true;
    }
  }
  return {
    remainingSessions: hasRemaining ? remainingSum : null,
    totalSessions: hasTotal ? totalSum : null,
    completedSessions: hasCompleted ? completedSum : null,
  };
}

/**
 * Resolve a student's course, remaining sessions, notes, meeting URL, and scoped enrollments
 * for the Chat Contact Info modal, strictly scoped to the assigned teacher when viewed by a teacher.
 */
export function resolveStudentChatInfo(rawStudent, options = {}) {
  const viewerRole = String(options?.viewerRole || '').trim().toLowerCase();
  const viewerId = String(options?.viewerId || '').trim();
  const isTeacherViewer = viewerRole === 'teacher' && Boolean(viewerId);
  const rootNotes = String(rawStudent?.teacherAlert || '').trim()
    || String(rawStudent?.adminNotes || '').trim()
    || String(rawStudent?.notes || '').trim();
  const rootMeetingUrl = String(
    rawStudent?.joinClassUrl
    || rawStudent?.linkHoc
    || rawStudent?.online_meeting_url
    || '',
  ).trim();
  const rawCourseName = String(rawStudent?.course || rawStudent?.courseName || '').trim();
  const rootCourse = isPlaceholderCourseName(rawCourseName) ? 'Chưa cập nhật' : rawCourseName;
  const rootSessions = computeEnrollmentRemaining(rawStudent);
  const rootTotal = Number(rawStudent?.totalSessions);
  const rootCompleted = Number(rawStudent?.completedSessions);

  if (!rawStudent || typeof rawStudent !== 'object') {
    return {
      course: 'Chưa cập nhật',
      remainingSessions: null,
      totalSessions: null,
      completedSessions: null,
      notes: '',
      meetingUrl: '',
      scopedEnrollments: [],
      hasActiveEnrollment: false,
    };
  }

  if (isTeacherViewer) {
    const { hasStructuredEnrollments, enrollments: matched } = filterTeacherRawEnrollments(rawStudent, viewerId);
    if (hasStructuredEnrollments) {
      const nonCancelled = matched.filter(
        (entry) => normalizeEnrollmentStatus(entry?.status, entry?.completedSessions, entry?.totalSessions) !== 'cancelled',
      );
      const activeMatched = nonCancelled.filter(
        (entry) => normalizeEnrollmentStatus(entry?.status, entry?.completedSessions, entry?.totalSessions) === 'active',
      );
      const displayPool = activeMatched.length > 0 ? activeMatched : nonCancelled;
      if (displayPool.length > 0) {
        const { remainingSessions, totalSessions, completedSessions } = sumPoolSessions(displayPool);
        const enrollmentMeeting = displayPool.find((e) => String(e?.linkHoc || e?.online_meeting_url || '').trim());
        const rawAll = getRawEnrollmentList(rawStudent);
        const allowRootMeetingFallback = displayPool.some((e) => Boolean(e?.isPrimary)) || rawAll.length <= 1;
        return {
          course: uniqueCourseLabel(displayPool, 'Chưa cập nhật'),
          remainingSessions,
          totalSessions,
          completedSessions,
          notes: collectTeacherAlerts(displayPool) || rootNotes,
          meetingUrl: String(enrollmentMeeting?.linkHoc || enrollmentMeeting?.online_meeting_url || '').trim()
            || (allowRootMeetingFallback ? rootMeetingUrl : ''),
          scopedEnrollments: nonCancelled,
          hasActiveEnrollment: activeMatched.length > 0,
        };
      }
      const rootMatchesTeacher = extractTeacherId(rawStudent?.teacherId) === viewerId;
      if (rootMatchesTeacher && !isPlaceholderCourseName(rawCourseName)) {
        return {
          course: rootCourse,
          remainingSessions: rootSessions,
          totalSessions: Number.isFinite(rootTotal) && rootTotal > 0 ? rootTotal : null,
          completedSessions: Number.isFinite(rootCompleted) ? Math.max(0, rootCompleted) : null,
          notes: rootNotes,
          meetingUrl: rootMeetingUrl,
          scopedEnrollments: [],
          hasActiveEnrollment: normalizeEnrollmentStatus(rawStudent?.status, rootCompleted, rootTotal) === 'active',
        };
      }
      return {
        course: 'Chưa phân công',
        remainingSessions: null,
        totalSessions: null,
        completedSessions: null,
        notes: rootNotes,
        meetingUrl: '',
        scopedEnrollments: [],
        hasActiveEnrollment: false,
      };
    }

    const rawTeacherId = extractTeacherId(rawStudent?.teacherId);
    if (!rawTeacherId || rawTeacherId === viewerId) {
      return {
        course: rootCourse,
        remainingSessions: rootSessions,
        totalSessions: Number.isFinite(rootTotal) && rootTotal > 0 ? rootTotal : null,
        completedSessions: Number.isFinite(rootCompleted) ? Math.max(0, rootCompleted) : null,
        notes: rootNotes,
        meetingUrl: rootMeetingUrl,
        scopedEnrollments: [],
        hasActiveEnrollment: normalizeEnrollmentStatus(rawStudent?.status, rootCompleted, rootTotal) === 'active',
      };
    }
    return {
      course: 'Chưa phân công',
      remainingSessions: null,
      totalSessions: null,
      completedSessions: null,
      notes: rootNotes,
      meetingUrl: '',
      scopedEnrollments: [],
      hasActiveEnrollment: false,
    };
  }

  const rawList = getRawEnrollmentList(rawStudent);
  const nonCancelled = rawList
    .filter((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const status = normalizeEnrollmentStatus(entry.status, entry.completedSessions, entry.totalSessions);
      if (status === 'cancelled') return false;
      const label = entry.courseName || entry.course || entry.name;
      return !isPlaceholderCourseName(label);
    })
    .sort((a, b) => {
      const rankDiff = enrollmentStatusRank(
        normalizeEnrollmentStatus(a.status, a.completedSessions, a.totalSessions),
      ) - enrollmentStatusRank(
        normalizeEnrollmentStatus(b.status, b.completedSessions, b.totalSessions),
      );
      if (rankDiff !== 0) return rankDiff;
      return Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary));
    });

  const activePool = nonCancelled.filter(
    (entry) => normalizeEnrollmentStatus(entry.status, entry.completedSessions, entry.totalSessions) === 'active',
  );
  const displayPool = activePool.length > 0 ? activePool : nonCancelled;

  if (displayPool.length > 0) {
    const { remainingSessions, totalSessions, completedSessions } = sumPoolSessions(displayPool);
    const enrollmentMeeting = displayPool.find((e) => String(e?.linkHoc || e?.online_meeting_url || '').trim());
    const allowRootMeetingFallback = displayPool.some((e) => Boolean(e?.isPrimary)) || rawList.length <= 1;
    return {
      course: uniqueCourseLabel(displayPool, rootCourse),
      remainingSessions,
      totalSessions,
      completedSessions,
      notes: collectTeacherAlerts(displayPool) || rootNotes,
      meetingUrl: String(enrollmentMeeting?.linkHoc || enrollmentMeeting?.online_meeting_url || '').trim()
        || (allowRootMeetingFallback ? rootMeetingUrl : ''),
      scopedEnrollments: nonCancelled,
      hasActiveEnrollment: activePool.length > 0,
    };
  }

  return {
    course: rootCourse,
    remainingSessions: rootSessions,
    totalSessions: Number.isFinite(rootTotal) && rootTotal > 0 ? rootTotal : null,
    completedSessions: Number.isFinite(rootCompleted) ? Math.max(0, rootCompleted) : null,
    notes: rootNotes,
    meetingUrl: rootMeetingUrl,
    scopedEnrollments: [],
    hasActiveEnrollment: normalizeEnrollmentStatus(rawStudent?.status, rootCompleted, rootTotal) === 'active',
  };
}

/**
 * Normalize verbose presence strings into compact single-line text for contact modal headers
 * (e.g. "Hoạt động lần cuối lúc 12:29" -> "Lần cuối: 12:29").
 */
export function formatCompactContactStatus(statusText) {
  const raw = String(statusText || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  if (/trực tuyến|online/i.test(raw)) return 'Trực tuyến';
  if (/chưa có dữ liệu|không rõ/i.test(raw)) return '';
  const hhmm = raw.match(/(\d{1,2}:\d{2})/);
  if (/lần cuối|hoạt động|truy cập/i.test(raw) && hhmm) {
    return `Lần cuối: ${hhmm[1]}`;
  }
  return raw;
}
