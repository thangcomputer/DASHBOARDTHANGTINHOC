import React, { useEffect, useMemo, useState } from 'react';
import { ScheduleView } from './StudentScheduleView';
import meetClassApi from '../../services/meetClassApi';
import { useActiveCourse } from '../../context/ActiveCourseContext';
import {
  filterSchedulesByCourse,
  getActiveOneToOneEnrollment,
  isFreePortalCourseName,
  isFreePortalSelfRegistrationStudent,
  isPlaceholderCourseName,
  scopeStudentToEnrollment,
} from '../../utils/enrollments';

function mapMeetClassRowToSchedule(row) {
  const id = String(row?.id || row?._id || '');
  const title = String(row?.title || 'Học Meet').trim() || 'Học Meet';
  const startTime = String(row?.startTime || '').trim();
  const endTime = String(row?.endTime || '').trim();
  const slotLabel = String(row?.slotLabel || '').trim();
  const linkHoc = String(row?.linkHoc || '').trim();
  return {
    id: `meet:${id || `${row?.day || ''}-${startTime}`}`,
    _id: `meet:${id || `${row?.day || ''}-${startTime}`}`,
    title,
    subject: title,
    course: title,
    courseName: title,
    teacherName: slotLabel ? `Lớp Meet · ${slotLabel}` : 'Lớp Google Meet',
    date: row?.day || row?.date || '',
    startTime,
    endTime,
    meetingUrl: linkHoc,
    linkHoc,
    status: row?.status === 'cancelled' ? 'cancelled' : 'scheduled',
    note: String(row?.note || '').trim(),
    isMeetClass: true,
    slotLabel,
  };
}

export default function StudentScheduleTab({
  viewStudent,
  mySchedules,
  enrollments = [],
  activeCourseName,
  setNoteModalSched,
  displayGrades,
}) {
  const [meetSchedules, setMeetSchedules] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const loadMeetClasses = () => {
      meetClassApi.mine()
        .then((res) => {
          if (cancelled) return;
          const rows = Array.isArray(res?.data) ? res.data : [];
          setMeetSchedules(rows.map(mapMeetClassRowToSchedule));
        })
        .catch(() => {
          if (!cancelled) setMeetSchedules([]);
        });
    };
    loadMeetClasses();
    const onVis = () => {
      if (document.visibilityState === 'visible') loadMeetClasses();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('free-portal-unlocked', loadMeetClasses);
    window.addEventListener('cms:subscription-updated', loadMeetClasses);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('free-portal-unlocked', loadMeetClasses);
      window.removeEventListener('cms:subscription-updated', loadMeetClasses);
    };
  }, []);

  const mergedSchedules = useMemo(() => {
    const map = new Map();
    (mySchedules || []).forEach((item) => {
      const key = String(item?._id || item?.id || `${item?.date}-${item?.startTime}`);
      if (!map.has(key)) map.set(key, item);
    });
    (meetSchedules || []).forEach((item) => {
      const key = String(item.id);
      if (!map.has(key)) map.set(key, item);
    });
    return Array.from(map.values());
  }, [mySchedules, meetSchedules]);

  const { isGiaSuTinHoc24hStudent, enrolledCourses, activeCourse } = useActiveCourse();
  const isDewStudent = Boolean(isGiaSuTinHoc24hStudent || isFreePortalSelfRegistrationStudent(viewStudent));

  const realEnrollments = useMemo(
    () => (enrollments || []).filter((enrollment) => {
      const label = String(enrollment?.courseName || enrollment?.name || '').trim();
      return Boolean(label) && !isPlaceholderCourseName(label) && !isFreePortalCourseName(label);
    }),
    [enrollments],
  );

  const effectiveEnrollments = useMemo(() => {
    const owned = (enrolledCourses || []).filter((c) => c?.status === 'owned');
    const dewSource = owned.length > 0 ? owned : (enrolledCourses || []);
    const dewEnrollments = isDewStudent
      ? dewSource
        .filter((c) => {
          const title = String(c?.title || '').trim();
          return Boolean(title) && !isPlaceholderCourseName(title) && !isFreePortalCourseName(title);
        })
        .map((c) => ({
          id: c.id,
          enrollmentId: c.id,
          courseId: c.id,
          courseName: c.title,
          name: c.title,
          status: 'active',
          isGiaSuTinHoc24hCourse: true,
        }))
      : [];

    const merged = [];
    const seen = new Set();
    [...realEnrollments, ...dewEnrollments].forEach((item) => {
      const label = String(item?.courseName || item?.name || '').trim();
      const key = label.toLowerCase();
      if (!label || seen.has(key)) return;
      seen.add(key);
      merged.push(item);
    });

    if (!isDewStudent && merged.length === 0) {
      return enrollments || [];
    }
    return merged;
  }, [enrolledCourses, enrollments, isDewStudent, realEnrollments]);

  const preferredCourse = getActiveOneToOneEnrollment(realEnrollments);
  const [scheduleCourseName, setScheduleCourseName] = useState('');

  useEffect(() => {
    const isValidLabel = (label) => {
      const clean = String(label || '').trim();
      return Boolean(clean) && !isFreePortalCourseName(clean) && !isPlaceholderCourseName(clean);
    };
    const selectedExists = Boolean(scheduleCourseName) && (
      effectiveEnrollments.some(
        (enrollment) => (enrollment.courseName || enrollment.name) === scheduleCourseName,
      )
      || mergedSchedules.some(
        (sch) => !sch.isMeetClass
          && isValidLabel(sch.course || sch.courseName)
          && (sch.course || sch.courseName) === scheduleCourseName,
      )
    );
    if (!scheduleCourseName || !selectedExists) {
      const activeTitle = String(activeCourse?.title || '').trim();
      const hasActiveTitle = Boolean(activeTitle) && effectiveEnrollments.some(
        (enrollment) => (enrollment.courseName || enrollment.name) === activeTitle,
      );
      const firstEnrollmentName = effectiveEnrollments[0]?.courseName || effectiveEnrollments[0]?.name || '';
      const validActiveProp = isValidLabel(activeCourseName) ? String(activeCourseName).trim() : '';
      const validViewCourse = isValidLabel(viewStudent?.course) ? String(viewStudent.course).trim() : '';
      const regularScheduleCourse = mergedSchedules.find(
        (sch) => !sch.isMeetClass && isValidLabel(sch.course || sch.courseName),
      );
      setScheduleCourseName(
        preferredCourse?.courseName
        || preferredCourse?.name
        || (hasActiveTitle ? activeTitle : '')
        || firstEnrollmentName
        || validActiveProp
        || validViewCourse
        || regularScheduleCourse?.courseName
        || regularScheduleCourse?.course
        || '',
      );
    }
  }, [activeCourse?.title, activeCourseName, effectiveEnrollments, mergedSchedules, preferredCourse, scheduleCourseName, viewStudent?.course]);

  const selectedEnrollment = effectiveEnrollments.find(
    (enrollment) => (enrollment.courseName || enrollment.name) === scheduleCourseName,
  );
  const scheduleStudent = selectedEnrollment && !selectedEnrollment.isGiaSuTinHoc24hCourse
    ? scopeStudentToEnrollment(viewStudent, selectedEnrollment)
    : viewStudent;
  const schedulesForSelectedCourse = useMemo(() => {
    const regularFiltered = filterSchedulesByCourse(mySchedules, scheduleCourseName);
    const seen = new Set(regularFiltered.map((s) => String(s?._id || s?.id)));
    const meetIncluded = (meetSchedules || []).filter((m) => !seen.has(String(m.id)));
    return [...regularFiltered, ...meetIncluded];
  }, [mySchedules, meetSchedules, scheduleCourseName]);

  const handleOpenSession = (item) => {
    if (item?.isMeetClass) {
      if (item.meetingUrl && item.status !== 'cancelled') {
        window.open(item.meetingUrl, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    setNoteModalSched?.(item);
  };

  return (
    <div className="w-full min-w-0 pt-0 pb-3 sm:pt-0 sm:pb-6 lg:pb-0 animate-in fade-in duration-500">
      <ScheduleView
        schedules={schedulesForSelectedCourse}
        allSchedules={mergedSchedules}
        student={scheduleStudent}
        enrollments={effectiveEnrollments}
        activeCourseName={scheduleCourseName}
        onSelectCourse={setScheduleCourseName}
        setNoteModalSched={handleOpenSession}
        displayGrades={displayGrades}
      />
    </div>
  );
}
