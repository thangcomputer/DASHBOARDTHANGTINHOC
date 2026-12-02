import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getCompletedRegisteredSubjects,
  computeKnowledgeAssessmentResult,
} from '../../shared/dailyPractice/completedSubjects.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('Unregistered or trial-only learner has 0 eligible subjects even if a 1-unit trial was finished', () => {
  const pathTopics = [
    {
      topic: { id: 't1', name: 'Windows cơ bản' },
      canTestOut: false,
      locked: false,
      completedUnits: 1,
      totalUnits: 1,
      units: [{ id: 'u1', title: 'Chặng 1', state: 'completed' }],
    },
    {
      topic: { id: 't2', name: 'Word văn phòng' },
      canTestOut: false,
      locked: false,
      completedUnits: 1,
      totalUnits: 3,
      units: [{ id: 'u2', title: 'Chặng 1', state: 'completed' }],
    },
  ];
  const previewClasses = [
    { _id: 'c1', accessLevel: 'preview', dailyPracticeTopicIds: [{ _id: 't1' }, { _id: 't2' }] },
  ];

  const eligible = getCompletedRegisteredSubjects(pathTopics, previewClasses);
  assert.deepEqual(eligible, []);
});

test('Registered learner with incomplete subjects still has 0 eligible subjects', () => {
  const pathTopics = [
    {
      topic: { id: 't1', name: 'Windows cơ bản' },
      canTestOut: true,
      locked: false,
      completedUnits: 1,
      totalUnits: 2,
      units: [
        { id: 'u1', title: 'Chặng 1', state: 'completed' },
        { id: 'u2', title: 'Chặng 2', state: 'active' },
      ],
    },
  ];
  const enrolledClasses = [
    { _id: 'c1', accessLevel: 'full', dailyPracticeTopicIds: [{ _id: 't1' }] },
  ];

  assert.deepEqual(getCompletedRegisteredSubjects(pathTopics, enrolledClasses), []);
});

test('Registered learner who completed 1 of 2 subjects sees ONLY the completed subject', () => {
  const pathTopics = [
    {
      topic: { id: 't1', name: 'Windows cơ bản' },
      canTestOut: true,
      locked: false,
      completedUnits: 2,
      totalUnits: 2,
      units: [
        { id: 'u1', title: 'Chặng 1', state: 'completed' },
        { id: 'u2', title: 'Chặng 2', state: 'completed' },
      ],
    },
    {
      topic: { id: 't2', name: 'Excel thực hành' },
      canTestOut: true,
      locked: false,
      completedUnits: 1,
      totalUnits: 3,
      units: [
        { id: 'u3', title: 'Chặng 1', state: 'completed' },
        { id: 'u4', title: 'Chặng 2', state: 'active' },
        { id: 'u5', title: 'Chặng 3', state: 'locked' },
      ],
    },
  ];

  const eligible = getCompletedRegisteredSubjects(pathTopics);
  assert.equal(eligible.length, 1);
  assert.equal(eligible[0].id, 't1');
  assert.equal(eligible[0].name, 'Windows cơ bản');
  assert.equal(eligible[0].completedUnits, 2);
  assert.equal(eligible[0].totalUnits, 2);
});

test('computeKnowledgeAssessmentResult computes mastery %, competency level, and wrong topics', () => {
  const questions = [
    { id: 'q1', topicId: 't1', topicName: 'Windows cơ bản', skill: 'Chặng 1', question: 'Câu 1?', answer: 1 },
    { id: 'q2', topicId: 't1', topicName: 'Windows cơ bản', skill: 'Chặng 1', question: 'Câu 2?', answer: 0 },
    { id: 'q3', topicId: 't1', topicName: 'Windows cơ bản', skill: 'Chặng 2', question: 'Câu 3?', answer: 2 },
    { id: 'q4', topicId: 't1', topicName: 'Windows cơ bản', skill: 'Chặng 2', question: 'Câu 4?', answer: 1 },
  ];
  const answers = { q1: 1, q2: 0, q3: 2, q4: 0 };
  const result = computeKnowledgeAssessmentResult(questions, answers, [{ id: 't1', name: 'Windows cơ bản' }]);

  assert.equal(result.score, 3);
  assert.equal(result.total, 4);
  assert.equal(result.percent, 75);
  assert.equal(result.recommendedLevel, 'Vững kiến thức (Nắm chắc trọng tâm)');
  assert.equal(result.subjectLabel, 'Windows cơ bản');
  assert.equal(result.wrongTopics.length, 1);
  assert.match(result.wrongTopics[0], /Chặng 2/);
  assert.equal(result.bySkill.length, 2);
});

test('Web and Mobile UI strictly hide assessment card when no completed registered subject exists', () => {
  const webPage = fs.readFileSync(
    path.join(rootDir, 'client', 'src', 'components', 'student', 'dailyPractice', 'DailyPracticePage.jsx'),
    'utf8',
  );
  assert.match(webPage, /freePortal && completedSubjects\.length > 0/, 'Web must hide assessment card when completedSubjects is empty');
  assert.match(webPage, /Đánh giá kiến thức/, 'Web card must show Đánh giá kiến thức copy');

  const mobileSideCards = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile', 'src', 'components', 'dailyPractice', 'DailyPracticeSideCards.tsx'),
    'utf8',
  );
  assert.match(mobileSideCards, /if \(completedSubjectsCount <= 0\) return null;/, 'Mobile side card must return null when 0 completed subjects');

  const mobileScreen = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile', 'src', 'screens', 'DailyPracticeScreen.tsx'),
    'utf8',
  );
  assert.match(mobileScreen, /completedSubjects\.length > 0 \?/, 'Mobile screen must gate PlacementEntryCard behind completedSubjects.length > 0');
});
