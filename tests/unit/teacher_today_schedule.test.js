'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');

test('shared schedule helper normalizes time, dedupes duplicates, and uses VN timezone', async () => {
  const {
    normalizeTimeHHmm,
    getVietnamTodayKey,
    normalizeScheduleDateKey,
    dedupeTeacherSchedules,
    selectTeacherTodaySchedules,
  } = await import('../../shared/schedule/dedupeTodaySchedules.mjs');

  assert.equal(normalizeTimeHHmm('7:00'), '07:00');
  assert.equal(normalizeTimeHHmm('9:30 - 11:00'), '09:30');
  assert.equal(normalizeTimeHHmm('24:00'), '');
  assert.equal(normalizeTimeHHmm('invalid'), '');

  // 2026-12-02T18:30:00Z is 2026-12-03 01:30 in Asia/Ho_Chi_Minh
  const vnMidnightPlus = new Date('2026-12-02T18:30:00.000Z');
  assert.equal(getVietnamTodayKey(vnMidnightPlus), '2026-12-03');
  assert.equal(normalizeScheduleDateKey('2026-12-02T18:30:00.000Z'), '2026-12-03');
  assert.equal(normalizeScheduleDateKey('2026-12-03'), '2026-12-03');

  const deduped = dedupeTeacherSchedules([
    { _id: 'sch-1', date: '2026-12-03', startTime: '7:00', studentId: 'stu-1', studentName: 'HV An', status: 'scheduled' },
    { _id: 'sch-1', date: '2026-12-03', startTime: '07:00', studentId: 'stu-1', studentName: 'HV An', status: 'completed' },
    { id: 'temp_123', date: '2026-12-03', startTime: '09:00', studentId: 'stu-2', studentName: 'HV Bình', status: 'scheduled' },
    { _id: 'sch-2', date: '2026-12-03', startTime: '9:00', studentId: 'stu-2', studentName: 'HV Bình', status: 'scheduled', studentConfirmStatus: 'pending' },
    { _id: 'sch-3', date: '2026-12-03', startTime: '19:00', studentId: 'stu-1', studentName: 'HV An', status: 'scheduled' },
  ]);

  assert.equal(deduped.length, 3, 'collapses duplicate ID and temp/real slot while preserving second session for same student');
  assert.equal(deduped.find((s) => s.studentId === 'stu-1' && normalizeTimeHHmm(s.startTime) === '07:00')?.status, 'completed');
  assert.equal(deduped.find((s) => s.studentId === 'stu-2')?._id, 'sch-2');

  const todayList = selectTeacherTodaySchedules([
    { _id: 's-late', date: '2026-12-03', startTime: '14:00', studentId: 'stu-b', studentName: 'HV B', status: 'scheduled' },
    { _id: 's-early', date: '2026-12-03', startTime: '9:00', studentId: 'stu-a', studentName: 'HV A', status: 'scheduled' },
    { _id: 's-dup', date: '2026-12-02T17:30:00.000Z', startTime: '09:00', studentId: 'stu-a', studentName: 'HV A', status: 'completed' },
    { _id: 's-cancel', date: '2026-12-03', startTime: '10:00', studentId: 'stu-c', studentName: 'HV C', status: 'cancelled' },
    { _id: 's-yesterday', date: '2026-12-02T16:30:00.000Z', startTime: '10:00', studentId: 'stu-d', studentName: 'HV D', status: 'scheduled' },
  ], vnMidnightPlus);

  assert.deepEqual(
    todayList.map((s) => ({ id: s._id || s.id, start: normalizeTimeHHmm(s.startTime), status: s.status })),
    [
      { id: 's-dup', start: '09:00', status: 'completed' },
      { id: 's-late', start: '14:00', status: 'scheduled' },
    ],
  );
});

test('Web and Mobile teacher today schedules source directly from selectTeacherTodaySchedules', () => {
  const webOverview = read('client/src/components/teacher/TeacherOverviewTab.jsx');
  assert.ok(webOverview.includes('selectTeacherTodaySchedules'));
  assert.ok(webOverview.includes('dedupeTeacherSchedules'));
  assert.ok(!webOverview.includes('getNextScheduleForStudent'));

  const mobileHome = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.ok(mobileHome.includes('selectTeacherTodaySchedules'));
  assert.ok(mobileHome.includes('dedupeTeacherSchedules'));
  assert.ok(mobileHome.includes('ATTENDANCE_AWAITING_CONFIRM'));
});
