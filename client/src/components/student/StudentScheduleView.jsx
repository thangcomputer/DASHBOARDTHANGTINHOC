import React from 'react';
import { isFreePortalSelfRegistrationStudent } from '../../utils/enrollments';
import StudentWeeklyScheduleGrid from './StudentWeeklyScheduleGrid';
import StudentDiaryLog from './StudentDiaryLog';

export const ScheduleView = ({
  schedules = [],
  student,
  enrollments = [],
  activeCourseName,
  onSelectCourse,
  setNoteModalSched,
}) => {
  const isFree = isFreePortalSelfRegistrationStudent(student)
    || student?.freePortal === true
    || (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'));

  return (
    <div className="student-flat-zone space-y-4 sm:space-y-5 lg:space-y-6 w-full min-w-0">
      {/* ── Thẻ Lịch học theo tuần ── */}
      <StudentWeeklyScheduleGrid
        schedules={schedules}
        student={student}
        isFree={isFree}
        enrollments={enrollments}
        activeCourseName={activeCourseName}
        onSelectCourse={onSelectCourse}
        onOpenSession={setNoteModalSched}
      />

      {/* ── Thẻ Nhật ký học tập ── */}
      <StudentDiaryLog
        schedules={schedules}
        student={student}
        isFree={isFree}
        onOpenSession={setNoteModalSched}
      />
    </div>
  );
};

export default ScheduleView;
