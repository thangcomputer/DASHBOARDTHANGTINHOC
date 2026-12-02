import React, { useEffect, useMemo, useState } from 'react';
import { ScheduleView } from './StudentScheduleView';
import meetClassApi from '../../services/meetClassApi';
import {
  filterSchedulesByCourse,
  getActiveOneToOneEnrollment,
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

  const preferredCourse = getActiveOneToOneEnrollment(enrollments);
  const [scheduleCourseName, setScheduleCourseName] = useState('');

  useEffect(() => {
    const selectedExists = enrollments.some(
      (enrollment) => (enrollment.courseName || enrollment.name) === scheduleCourseName,
    ) || mergedSchedules.some(
      (sch) => (sch.course || sch.courseName) === scheduleCourseName,
    );
    if (!scheduleCourseName || !selectedExists) {
      setScheduleCourseName(
        preferredCourse?.courseName
        || preferredCourse?.name
        || activeCourseName
        || viewStudent?.course
        || mergedSchedules[0]?.courseName
        || '',
      );
    }
  }, [activeCourseName, enrollments, mergedSchedules, preferredCourse, scheduleCourseName, viewStudent?.course]);

  const selectedEnrollment = enrollments.find(
    (enrollment) => (enrollment.courseName || enrollment.name) === scheduleCourseName,
  );
  const scheduleStudent = selectedEnrollment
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
        enrollments={enrollments}
        activeCourseName={scheduleCourseName || activeCourseName || viewStudent?.course}
        onSelectCourse={setScheduleCourseName}
        setNoteModalSched={handleOpenSession}
        displayGrades={displayGrades}
      />
    </div>
  );
}
