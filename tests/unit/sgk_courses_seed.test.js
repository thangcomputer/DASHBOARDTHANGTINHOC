'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SGK_COURSES, buildStudentCourse } = require('../../services/sgkCourseSeedService');

test('SGK course seed covers grades 4-12 with empty video placeholders', () => {
  assert.equal(SGK_COURSES.length, 11);

  const grades = new Set(SGK_COURSES.map((course) => course.grade));
  for (let grade = 4; grade <= 12; grade += 1) {
    assert.equal(grades.has(grade), true, `Thiếu khóa học lớp ${grade}`);
  }

  assert.equal(SGK_COURSES.filter((course) => course.grade === 11).length, 2);
  assert.equal(SGK_COURSES.filter((course) => course.grade === 12).length, 2);

  let lessonCount = 0;
  for (const course of SGK_COURSES) {
    const studentCourse = buildStudentCourse(course);
    assert.ok(studentCourse.chapters.length >= 4);
    assert.equal(studentCourse.id, course.slug);
    assert.equal(studentCourse.courseId, course.slug);

    for (const chapter of studentCourse.chapters) {
      assert.ok(chapter.lessons.length >= 3);
      for (const lesson of chapter.lessons) {
        lessonCount += 1;
        assert.equal(lesson.videoUrl, '');
        assert.equal(lesson.isActive, true);
      }
    }
  }

  assert.ok(lessonCount >= 100);
});
