'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rules = require('../../services/lessonPracticeRules');

const ROOT = path.resolve(__dirname, '..', '..');

function readSource(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('sort question type is recognized as an objective retryable question type', () => {
  assert.equal(rules.isQuestionType('sort'), true);
  assert.equal(rules.needsExactCorrect('sort'), true);
});

test('validateItemPayload validates sort groups, uniqueness, and bounds', () => {
  const valid = {
    type: 'sort',
    prompt: 'Phân loại các nút lệnh theo nhóm thẻ Ribbon phù hợp:',
    groups: [
      { name: 'Home', items: ['Paste', 'Font Size', 'Bold'] },
      { name: 'Insert', items: ['Table', 'Pictures'] },
      { name: 'Layout', items: ['Margins', 'Orientation'] },
    ],
  };
  assert.equal(rules.validateItemPayload(valid), '');

  assert.equal(
    rules.validateItemPayload({ ...valid, prompt: '   ' }),
    'Câu phân loại cần nội dung',
  );
  assert.equal(
    rules.validateItemPayload({ ...valid, groups: [{ name: 'Home', items: ['Bold'] }] }),
    'Cần từ 2 đến 4 nhóm phân loại',
  );
  assert.equal(
    rules.validateItemPayload({
      ...valid,
      groups: [
        { name: 'A', items: ['1'] },
        { name: 'B', items: ['2'] },
        { name: 'C', items: ['3'] },
        { name: 'D', items: ['4'] },
        { name: 'E', items: ['5'] },
      ],
    }),
    'Cần từ 2 đến 4 nhóm phân loại',
  );
  assert.equal(
    rules.validateItemPayload({
      ...valid,
      groups: [{ name: '', items: ['Bold'] }, { name: 'Insert', items: ['Table'] }],
    }),
    'Mỗi nhóm cần có tên',
  );
  assert.equal(
    rules.validateItemPayload({
      ...valid,
      groups: [{ name: 'Home', items: ['Bold'] }, { name: ' home ', items: ['Table'] }],
    }),
    'Tên các nhóm không được trùng nhau',
  );
  assert.equal(
    rules.validateItemPayload({
      ...valid,
      groups: [{ name: 'Home', items: [] }, { name: 'Insert', items: ['Table'] }],
    }),
    'Mỗi nhóm cần ít nhất 1 thẻ',
  );
  assert.equal(
    rules.validateItemPayload({
      ...valid,
      groups: [{ name: 'Home', items: ['Bold'] }, { name: 'Insert', items: [' bold '] }],
    }),
    'Các thẻ phân loại không được trùng nhau',
  );

  const tooMany = Array.from({ length: 17 }, (_, i) => `Thẻ ${i + 1}`);
  assert.equal(
    rules.validateItemPayload({
      ...valid,
      groups: [
        { name: 'A', items: tooMany.slice(0, 9) },
        { name: 'B', items: tooMany.slice(9) },
      ],
    }),
    'Tối đa 16 thẻ phân loại',
  );
});

test('normalizeItem, publicItem, gradeObjective, and withConfirmedAnswer handle sort without leaking answers', () => {
  const normalized = rules.normalizeItem({
    type: 'sort',
    prompt: 'Phân loại các thẻ',
    groups: [
      { name: ' Home ', items: [' Paste ', 'Font Size', 'Bold', ''] },
      { name: 'Insert', items: ['Table', 'Pictures'] },
      { name: 'Layout', items: ['Margins', 'Orientation'] },
    ],
  });

  assert.equal(normalized.groups.length, 3);
  assert.deepEqual(normalized.groups[0], { name: 'Home', items: ['Paste', 'Font Size', 'Bold'] });

  const itemDoc = { _id: 'sort-item-1', ...normalized };
  const pub = rules.publicItem(itemDoc);
  assert.deepEqual(pub.groups, ['Home', 'Insert', 'Layout']);
  assert.equal(pub.items.length, 7);
  assert.equal('correctGroups' in pub, false);
  assert.deepEqual([...pub.items].sort(), ['Bold', 'Font Size', 'Margins', 'Orientation', 'Paste', 'Pictures', 'Table'].sort());

  assert.throws(
    () => rules.gradeObjective(itemDoc, { placements: { Paste: 'Home' } }),
    (err) => err.status === 400 && /Hãy phân loại đủ/.test(err.message),
  );
  assert.throws(
    () => rules.gradeObjective(itemDoc, {
      placements: {
        Paste: 'Unknown',
        'Font Size': 'Home',
        Bold: 'Home',
        Table: 'Insert',
        Pictures: 'Insert',
        Margins: 'Layout',
        Orientation: 'Layout',
      },
    }),
    (err) => err.status === 400,
  );

  const wrongGrade = rules.gradeObjective(itemDoc, {
    placements: {
      Paste: 'Insert',
      'Font Size': 'Home',
      Bold: 'Home',
      Table: 'Insert',
      Pictures: 'Insert',
      Margins: 'Layout',
      Orientation: 'Layout',
    },
  });
  assert.equal(wrongGrade.correct, false);

  const rightGrade = rules.gradeObjective(itemDoc, {
    entries: [
      { item: 'paste', group: 'home' },
      { item: 'Font Size', group: 'Home' },
      { item: 'Bold', group: 'Home' },
      { item: 'Table', group: 'Insert' },
      { item: 'Pictures', group: 'Insert' },
      { item: 'Margins', group: 'Layout' },
      { item: 'Orientation', group: 'Layout' },
    ],
  });
  assert.equal(rightGrade.correct, true);
  assert.equal(rightGrade.answer.placements.Paste, 'Home');

  const confirmed = rules.withConfirmedAnswer(itemDoc, rightGrade);
  assert.equal(confirmed.confirmed, true);
  assert.equal(confirmed.correct, true);
  assert.deepEqual(confirmed.correctGroups, normalized.groups);
  assert.deepEqual(confirmed.groups, ['Home', 'Insert', 'Layout']);
});

test('admin, student UIs, and drag cards wire interactive Ghép cặp and Phân loại safely', () => {
  const modelSrc = readSource('models/LessonItem.js');
  assert.ok(modelSrc.includes("'sort'"), 'LessonItem schema must include sort enum');
  assert.ok(modelSrc.includes('groups:'), 'LessonItem schema must define groups');

  const adminSrc = readSource('client/src/components/admin/tabs/AdminLessonPracticeTab.jsx');
  assert.ok(adminSrc.includes("{ id: 'match', label: 'Ghép cặp' }"));
  assert.ok(adminSrc.includes("{ id: 'sort', label: 'Phân loại' }"));
  assert.ok(adminSrc.includes("draft.type === 'sort'"));
  assert.ok(adminSrc.includes('serializeSortGroups'));
  assert.ok(adminSrc.includes('hydrateSortGroups'));

  const catalogSrc = readSource('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  assert.ok(catalogSrc.includes("'sort'"));
  assert.ok(catalogSrc.includes('LessonPracticeMatchInput'));
  assert.ok(catalogSrc.includes('LessonPracticeSortInput'));
  assert.equal(catalogSrc.includes('CmsSelect'), false, 'LessonPracticeCatalogPage should use interactive drag match instead of CmsSelect');

  const playerSrc = readSource('client/src/components/student/lessonPractice/LessonPracticePlayerPage.jsx');
  assert.ok(playerSrc.includes("'sort'"));
  assert.ok(playerSrc.includes('LessonPracticeMatchInput'));
  assert.ok(playerSrc.includes('LessonPracticeSortInput'));
  assert.equal(playerSrc.includes('CmsSelect'), false, 'LessonPracticePlayerPage should use interactive drag match instead of CmsSelect');

  const matchCardSrc = readSource('client/src/components/student/dailyPractice/MatchingQuestionCard.jsx');
  const sortCardSrc = readSource('client/src/components/student/dailyPractice/CategorySortQuestion.jsx');
  assert.ok(matchCardSrc.includes('document.fullscreenElement || document.body'));
  assert.ok(sortCardSrc.includes('document.fullscreenElement || document.body'));
  assert.ok(matchCardSrc.includes('initialAssign'));
  assert.ok(sortCardSrc.includes('initialPlaced'));
});
