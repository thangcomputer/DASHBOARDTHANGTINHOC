import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  createClassExportWorkbook,
  createClassTemplateWorkbook,
  parseClassWorkbook,
} from '../../client/src/utils/dailyPracticeClassWorkbook.js';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');
const rules = require('../../services/dailyPracticeRules.js');
const { normalizeStageBannerColor } = require('../../shared/dailyPractice/stageBannerTheme.cjs');

test('class workbook round-trips topics, lessons, activities, and all question answer shapes', () => {
  const workbook = createClassExportWorkbook(XLSX, {
    className: 'Lớp 4',
    topics: [{ id: 'topic-1', name: 'Tin học', lessonUnitIds: ['lesson-video-1'] }],
    unitsByTopic: {
      'topic-1': [{
        id: 'unit-1',
        title: 'Bài 1',
        pathNodes: [{
          key: 'practice-1',
          label: 'Thực hành',
          icon: 'dumbbell',
          levelConfigs: { easy: { content: { body: 'Làm quen' } } },
          stepVideos: { learn: [{ id: 'video-1', title: 'Video', url: 'https://example.com/video' }] },
          exercises: [{ id: 'exercise-1', prompt: 'Tạo bảng tính', expectedAnswers: ['Bảng tính'] }],
        }],
      }],
    },
    questionsByTopic: {
      'topic-1': [{
        id: 'question-1',
        topicId: 'topic-1',
        unitId: 'unit-1',
        nodeKey: 'practice-1',
        type: 'ribbon_sim',
        difficulty: 'medium',
        status: 'published',
        prompt: 'Chọn lệnh lưu',
        app: 'word',
        tabs: [{ id: 'home', label: 'Trang đầu', commands: [{ id: 'save', label: 'Lưu' }] }],
        correctTabId: 'home',
        correctCommandId: 'save',
        xpReward: 8,
      }],
    },
  });

  const parsed = parseClassWorkbook(XLSX, workbook);
  assert.equal(parsed.className, 'Lớp 4');
  assert.deepEqual(parsed.autoFixes, []);
  assert.equal(parsed.topics[0].topicName, 'Tin học');
  assert.deepEqual(parsed.topics[0].lessonUnitIds, ['lesson-video-1']);
  assert.equal(parsed.lessons[0].lessonKey, 'unit-1');
  assert.equal(parsed.activities[0].activityKey, 'practice-1');
  assert.equal(parsed.activities[0].exercises[0].id, 'exercise-1');
  assert.equal(parsed.questions[0].lessonRef, parsed.lessons[0].rowRef);
  assert.equal(parsed.questions[0].answer.correctCommandId, 'save');
  assert.equal(parsed.questions[0].status, 'published');
});

test('class workbook smart import normalizes AI/human variants into valid backend shapes', () => {
  const workbook = createClassTemplateWorkbook(XLSX, 'Tin học Lớp 4');
  XLSX.utils.sheet_add_aoa(workbook.Sheets.ChuDe, [
    ['T1', 'Máy tính và em', 'Mô tả', 'computer', '#D96B55', 1, 'Có', 'Không', '', '{}'],
    ['T2', 'Mạng máy tính', 'Mô tả 2', 'folder-search', '#3B82F6', 2, true, false, '', '[]'],
  ], { origin: -1 });
  XLSX.utils.sheet_add_aoa(workbook.Sheets.BaiHoc, [
    ['T1', 'Máy tính và em', 'L1', 'Phần cứng', 'Mô tả', 1, true, '', '#d96b55', '', 'Tuần tự', '', '{}', '[]'],
    ['T2', 'Mạng máy tính', 'L1', 'Internet', 'Mô tả 2', 1, true, '', 'xanh dương', '', 'Mở', '', '[]', '[]'],
  ], { origin: -1 });
  XLSX.utils.sheet_add_aoa(workbook.Sheets.HoatDong, [
    [
      'T1', 'Máy tính và em', 'L1', 'Phần cứng', 'HĐ 1: Khám phá!', 'Khám phá', 'book-open', 1, true, 'sequential',
      JSON.stringify({
        mucTieu: 'Phân loại phần cứng và phần mềm.',
        kienThuc: ['Phân loại phần cứng và phần mềm.'],
        huongDan: ['Quan sát thiết bị', 'Ghi kết quả'],
        thucHanh: 'Kể tên 3 thiết bị phần cứng.',
        luuY: 'Giữ gìn máy tính.',
      }),
      '[]',
      JSON.stringify({
        type: 'practice',
        instruction: 'Phân loại các thiết bị sau.',
        expectedOutcome: 'Học sinh phân loại đúng và giải thích được.',
        submission: 'Trả lời ngắn trên lớp.',
      }),
    ],
    [
      'T2', 'Mạng máy tính', 'L1', 'Internet', 'hd-mang', 'Thực hành mạng', 'laptop', 1, true, 'sequential',
      '[]',
      '{}',
      '{}',
    ],
  ], { origin: -1 });
  XLSX.utils.sheet_add_aoa(workbook.Sheets.CauHoi, [
    ['T1', 'Máy tính và em', 'Q1', 'L1', 'HĐ 1: Khám phá!', false, 'MCQ', 'Dễ', 'Nháp', 'Thiết bị nào là phần cứng?', '', '', '', JSON.stringify({ choices: ['Chuột', 'Paint'], correctAnswer: 'A' })],
    ['T1', 'Máy tính và em', 'Q2', 'L1', 'HĐ 1: Khám phá!', false, 'TRUE_FALSE', 'Trung bình', 'Đã xuất bản', 'Máy tính cần phần mềm để hoạt động.', '', '', '', JSON.stringify({ answer: 'Đúng' })],
    ['T1', 'Máy tính và em', 'Q3', 'L1', 'HĐ 1: Khám phá!', false, 'ORDERING', 'Khó', 'Nháp', 'Sắp xếp các bước bật máy.', '', '', '', JSON.stringify({ steps: ['Cắm điện', 'Bấm nút nguồn', 'Chờ Windows'] })],
    ['T2', 'Mạng máy tính', 'Q4', 'L1', 'hd-mang', false, 'Ghép cặp', 'Vừa', 'Nháp', 'Ghép cặp thiết bị.', '', '', '', JSON.stringify({ pairs: [['Wi-Fi', 'Không dây'], { term: 'LAN', definition: 'Mạng cục bộ' }] })],
    ['T2', 'Mạng máy tính', 'Q5', 'L1', 'hd-mang', false, 'Điền khuyết', 'Cơ bản', 'Nháp', 'Điền từ thích hợp.', '', '', '', JSON.stringify({ sentence: 'Nhấn {{Ctrl}} + {{S}} để lưu.' })],
    ['T2', 'Mạng máy tính', 'Q6', 'L1', 'hd-mang', false, 'Phân loại', 'Nâng cao', 'Nháp', 'Phân loại thiết bị.', '', '', '', JSON.stringify({ categories: [{ label: 'Nhập', items: ['Chuột'] }, { title: 'Xuất', items: ['Màn hình'] }] })],
  ], { origin: -1 });

  const parsed = parseClassWorkbook(XLSX, workbook);
  assert.ok(parsed.autoFixes.length > 0);

  // Topics normalized to canonical colors & icons
  assert.equal(parsed.topics[0].color, 'red');
  assert.equal(parsed.topics[0].icon, 'monitor');
  assert.deepEqual(parsed.topics[0].lessonUnitIds, []);
  assert.equal(parsed.topics[1].color, 'blue');
  assert.equal(parsed.topics[1].icon, 'file-text');
  for (const topic of parsed.topics) {
    assert.ok(rules.TOPIC_COLORS.includes(topic.color));
    assert.ok(rules.TOPIC_ICONS.includes(topic.icon));
  }

  // Two topics with the same lessonKey L1 must have distinct rowRefs
  assert.notEqual(parsed.lessons[0].rowRef, parsed.lessons[1].rowRef);
  assert.equal(parsed.lessons[0].bannerColor, '#D96B55');
  assert.equal(parsed.lessons[1].bannerColor, '#3B82F6');
  assert.equal(normalizeStageBannerColor(parsed.lessons[0].bannerColor), '#D96B55');
  assert.equal(normalizeStageBannerColor(parsed.lessons[1].bannerColor), '#3B82F6');
  assert.equal(parsed.lessons[0].lockMode, 'sequential');
  assert.equal(parsed.lessons[1].lockMode, 'unlocked');
  assert.deepEqual(parsed.lessons[0].videos, []);
  assert.deepEqual(parsed.lessons[0].stepVideos, {});

  // Activity slugging, icon, flat levelConfigs, and object exercises
  assert.match(parsed.activities[0].activityKey, /^[a-z0-9][a-z0-9-_]*$/i);
  assert.equal(parsed.activities[0].icon, 'book');
  assert.equal(parsed.activities[1].icon, 'clipboard');
  assert.match(parsed.activities[0].levelConfigs.easy.content.body, /Mục tiêu:/);
  assert.match(parsed.activities[0].levelConfigs.easy.content.body, /Hướng dẫn thực hiện:/);
  assert.match(parsed.activities[0].levelConfigs.easy.content.body, /Thực hành:/);
  assert.equal((parsed.activities[0].levelConfigs.easy.content.body.match(/Phân loại phần cứng và phần mềm\./g) || []).length, 1);
  assert.equal(parsed.activities[0].exercises.length, 1);
  assert.match(parsed.activities[0].exercises[0].prompt, /Phân loại các thiết bị sau\./);
  assert.match(parsed.activities[0].exercises[0].prompt, /Hình thức thực hiện: Trả lời ngắn trên lớp\./);
  assert.equal(parsed.activities[0].exercises[0].gradingMode, 'ai');
  assert.equal(parsed.activities[0].exercises[0].aiCriteria, 'Học sinh phân loại đúng và giải thích được.');
  assert.deepEqual(parsed.activities[1].levelConfigs, {});
  assert.deepEqual(parsed.activities[1].stepVideos, {});
  assert.deepEqual(parsed.activities[1].exercises, []);

  // Question nodeKey follows slug alias, lessonRef isolates T1 vs T2
  assert.equal(parsed.questions[0].nodeKey, parsed.activities[0].activityKey);
  assert.equal(parsed.questions[0].lessonRef, parsed.lessons[0].rowRef);
  assert.equal(parsed.questions[3].lessonRef, parsed.lessons[1].rowRef);
  assert.equal(parsed.questions[0].status, 'draft');
  assert.equal(parsed.questions[1].status, 'published');

  // Every normalized question passes backend rules.validateQuestion
  for (const q of parsed.questions) {
    const doc = rules.validateQuestion({
      type: q.type,
      difficulty: q.difficulty,
      prompt: q.prompt,
      hint: q.hint,
      explanation: q.explanation,
      imageUrl: q.imageUrl,
      ...q.answer,
    });
    assert.equal(doc.type, q.type);
    assert.equal(doc.difficulty, q.difficulty);
  }
});

test('class workbook import rejects invalid JSON, broken exercises, bad MCQ, unknown type, and missing referenced lessons', () => {
  const workbook = createClassTemplateWorkbook(XLSX, 'Lớp 4');
  XLSX.utils.sheet_add_aoa(workbook.Sheets.ChuDe, [
    ['topic-1', 'Tin học', '', '', '', 0, true, false, '', '{invalid'],
  ], { origin: -1 });
  assert.throws(
    () => parseClassWorkbook(XLSX, workbook),
    /JSON không hợp lệ/,
  );

  const invalidReferenceWorkbook = createClassTemplateWorkbook(XLSX, 'Lớp 4');
  XLSX.utils.sheet_add_aoa(invalidReferenceWorkbook.Sheets.ChuDe, [
    ['topic-1', 'Tin học'],
  ], { origin: -1 });
  XLSX.utils.sheet_add_aoa(invalidReferenceWorkbook.Sheets.CauHoi, [
    ['topic-1', 'Tin học', 'q1', 'missing-lesson', '', false, 'mcq', 'easy', 'draft', 'Câu hỏi', '', '', '', '{"options":["A","B"],"correctIndex":0}'],
  ], { origin: -1 });
  assert.throws(
    () => parseClassWorkbook(XLSX, invalidReferenceWorkbook),
    /không tìm thấy Mã bài/,
  );

  const badExerciseWb = createClassTemplateWorkbook(XLSX, 'Lớp 4');
  XLSX.utils.sheet_add_aoa(badExerciseWb.Sheets.ChuDe, [['T1', 'Tin học']], { origin: -1 });
  XLSX.utils.sheet_add_aoa(badExerciseWb.Sheets.BaiHoc, [['T1', 'Tin học', 'L1', 'Bài 1']], { origin: -1 });
  XLSX.utils.sheet_add_aoa(badExerciseWb.Sheets.HoatDong, [
    ['T1', 'Tin học', 'L1', 'Bài 1', 'hd-1', 'Hoạt động 1', 'book', 1, true, 'sequential', '', '', '{"type":"practice"}'],
  ], { origin: -1 });
  assert.throws(
    () => parseClassWorkbook(XLSX, badExerciseWb),
    /thiếu đề bài/,
  );

  const badMcqWb = createClassTemplateWorkbook(XLSX, 'Lớp 4');
  XLSX.utils.sheet_add_aoa(badMcqWb.Sheets.ChuDe, [['T1', 'Tin học']], { origin: -1 });
  XLSX.utils.sheet_add_aoa(badMcqWb.Sheets.CauHoi, [
    ['T1', 'Tin học', 'q1', '', '', false, 'MCQ', 'Dễ', 'Nháp', 'Câu hỏi', '', '', '', '{"options":["Chỉ 1 đáp án"],"correctIndex":0}'],
  ], { origin: -1 });
  assert.throws(
    () => parseClassWorkbook(XLSX, badMcqWb),
    /Đáp án JSON không đủ hoặc không hợp lệ/,
  );

  const badTypeWb = createClassTemplateWorkbook(XLSX, 'Lớp 4');
  XLSX.utils.sheet_add_aoa(badTypeWb.Sheets.ChuDe, [['T1', 'Tin học']], { origin: -1 });
  XLSX.utils.sheet_add_aoa(badTypeWb.Sheets.CauHoi, [
    ['T1', 'Tin học', 'q1', '', '', false, 'essay_magic', 'Dễ', 'Nháp', 'Câu hỏi', '', '', '', '{}'],
  ], { origin: -1 });
  assert.throws(
    () => parseClassWorkbook(XLSX, badTypeWb),
    /không được hỗ trợ/,
  );
});

test('class workbook template declares the format version and all curriculum sheets', () => {
  const workbook = createClassTemplateWorkbook(XLSX, 'Lớp 5');
  assert.deepEqual(workbook.SheetNames, ['HuongDan', 'ChuDe', 'BaiHoc', 'HoatDong', 'CauHoi']);
  assert.equal(workbook.Sheets.HuongDan.B2.v, 'dewskill-class-curriculum-v1');
});
