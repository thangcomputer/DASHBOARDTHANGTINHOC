'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sanitizeClassPayload } = require('../../services/giaSuTinHoc24hClassService');
const GiaSuTinHoc24hClass = require('../../models/GiaSuTinHoc24hClass');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('GiaSuTinHoc24h class thumbnail is persisted as a trimmed, bounded image URL', () => {
  const normalized = sanitizeClassPayload({ thumbnail: '  /uploads/images/catalog/course.jpg  ' });
  assert.equal(normalized.thumbnail, '/uploads/images/catalog/course.jpg');
  assert.equal(sanitizeClassPayload({ thumbnail: '' }).thumbnail, '');
  assert.equal(sanitizeClassPayload({}).thumbnail, undefined);
  assert.equal(sanitizeClassPayload({ thumbnail: 'x'.repeat(600) }).thumbnail.length, 500);

  const thumbnailPath = GiaSuTinHoc24hClass.schema.path('thumbnail');
  assert.equal(thumbnailPath.instance, 'String');
  assert.equal(thumbnailPath.options.maxlength, 500);
});

test('admin uploads course thumbnails and both learner course selectors render the saved image', () => {
  const adminForm = read('client/src/components/admin/giaSuTinHoc24hClasses/GiaSuTinHoc24hClassFormModal.jsx');
  assert.match(adminForm, /uploadCatalogImage\(file\)/);
  assert.match(adminForm, /thumbnail:\s*form\.thumbnail\.trim\(\)/);

  const catalog = read('client/src/components/student/courses/StudentCoursesCatalogPage.jsx');
  const onboarding = read('client/src/components/student/courses/CourseOnboardingModal.jsx');
  const courseContext = read('client/src/context/ActiveCourseContext.jsx');
  const studentOverview = read('client/src/components/student/StudentOverviewTab.jsx');
  assert.match(catalog, /resolveCatalogImage\(cls\.thumbnail/);
  assert.match(onboarding, /resolveMediaUrl\(cls\.thumbnail\)/);
  assert.match(courseContext, /thumbnail:\s*cls\.thumbnail/);
  assert.match(studentOverview, /resolveMediaUrl\(course\.thumbnail\)/);
});
