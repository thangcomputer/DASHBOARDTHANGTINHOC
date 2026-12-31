/**
 * Trộn lại vị trí đáp án cho câu trắc nghiệm luyện tập đã có trong database
 * (câu mẫu cũ đều có đáp án đúng ở ô A).
 *
 *   node scripts/shuffle_daily_practice_answers.js                         Chạy thử, chỉ đọc
 *   node scripts/shuffle_daily_practice_answers.js --apply --db=<tên db>   Ghi thật (tự lưu bản sao trước)
 *   node scripts/shuffle_daily_practice_answers.js --restore=<file> --db=<tên db>   Trả lại như cũ
 *
 * Thêm --all-sources để gồm cả câu tự soạn / AI soạn (mặc định chỉ câu mẫu).
 * Chỉ đụng nhóm (chủ đề + chặng) mà mọi câu có đáp án đúng ở cùng một ô, nên chạy lại không trộn tiếp.
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const DailyPracticeQuestion = require('../models/DailyPracticeQuestion');
const DailyPracticeSession = require('../models/DailyPracticeSession');
const { spreadCorrectOption } = require('../services/dailyPracticeRules');

/** Lượt đang làm trong khoảng này còn hiện thứ tự cũ trên máy học viên. */
const ACTIVE_SESSION_MS = 6 * 60 * 60 * 1000;

const POSITIONAL_OPTION = /(tất cả|cả|không|các).*(đáp án|phương án|ý trên|câu trên|ở trên|đều đúng|đều sai)|(all|none|both) of the above/iu;
const LETTER_OPTION = /(^|[^\p{L}\p{N}])[A-F]\s*(và|hoặc|,|&|and|or)\s*[A-F](?![\p{L}\p{N}])/u;
const LETTER_REFERENCE = /([Đđ]áp án|[Pp]hương án|[Ll]ựa chọn|[Cc]âu|[Ôô]|[Oo]ption|[Aa]nswer)(\s+(đúng|sai))?(\s+là)?\s*:?\s*[A-F](?![\p{L}\p{N}]|\s*[+:/\\])/u;

/** Câu mà đổi chỗ phương án sẽ làm sai nghĩa ("Tất cả đáp án trên", "Đáp án B sai vì..."). */
function dependsOnPosition(q) {
  if (q.options.some((option) => POSITIONAL_OPTION.test(option) || LETTER_OPTION.test(option))) return true;
  return [q.prompt, q.hint, q.explanation].some((text) => LETTER_REFERENCE.test(String(text || '')));
}

function isUsable(q) {
  return Array.isArray(q.options) && q.options.length >= 2
    && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length;
}

function planShuffle(questions, busyIds = new Set()) {
  const groups = new Map();
  for (const q of questions) {
    if (!isUsable(q)) continue;
    const key = `${q.topicId}|${q.unitId || ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  const plan = { changes: [], groups: 0, positional: [], busyGroups: 0 };
  let offset = 0;
  for (const group of groups.values()) {
    if (group.length < 2 || new Set(group.map((q) => q.correctIndex)).size > 1) continue;
    const movable = group.filter((q) => !dependsOnPosition(q));
    plan.positional.push(...group.filter((q) => dependsOnPosition(q)));
    if (movable.length < 2) continue;
    // Bỏ qua cả nhóm: nếu trộn một phần, lần chạy sau sẽ không nhận ra các câu còn sót.
    if (group.some((q) => busyIds.has(String(q._id)))) {
      plan.busyGroups += 1;
      continue;
    }
    plan.groups += 1;
    movable.sort((a, b) => String(a._id).localeCompare(String(b._id)));
    // Đếm tiếp qua các nhóm để nhóm chỉ có 2-3 câu vẫn rải đủ A-D; tránh mốc làm cả nhóm lại trùng một ô.
    const spreadFrom = (start) => movable.map((q, index) => spreadCorrectOption(q, start + index));
    let spread = spreadFrom(offset);
    if (new Set(spread.map((q) => q.correctIndex)).size < 2) spread = spreadFrom(0);
    offset += movable.length;
    movable.forEach((q, index) => {
      const next = spread[index];
      if (next.correctIndex === q.correctIndex) return;
      plan.changes.push({
        id: String(q._id),
        prompt: q.prompt,
        before: { options: [...q.options], correctIndex: q.correctIndex },
        after: { options: next.options, correctIndex: next.correctIndex },
      });
    });
  }
  return plan;
}

/** Chỉ ghi khi câu vẫn y như lúc đọc, để không đè lên chỗ giáo viên vừa sửa. */
async function writeChanges(changes, from, to) {
  if (!changes.length) return { changed: 0, skipped: 0 };
  const result = await DailyPracticeQuestion.bulkWrite(changes.map((change) => ({
    updateOne: {
      filter: { _id: change.id, options: change[from].options, correctIndex: change[from].correctIndex },
      update: { $set: { options: change[to].options, correctIndex: change[to].correctIndex } },
    },
  })), { ordered: false });
  return { changed: result.modifiedCount, skipped: changes.length - result.matchedCount };
}

async function loadPlan({ allSources = false } = {}) {
  const filter = { type: 'mcq', ...(allSources ? {} : { source: 'starter' }) };
  const [questions, busy] = await Promise.all([
    DailyPracticeQuestion.find(filter)
      .select('topicId unitId prompt hint explanation options correctIndex').lean(),
    DailyPracticeSession.distinct('questionIds', {
      status: 'in_progress', updatedAt: { $gte: new Date(Date.now() - ACTIVE_SESSION_MS) },
    }),
  ]);
  return { total: questions.length, ...planShuffle(questions, new Set(busy.map(String))) };
}

function countByLetter(changes, side) {
  const counts = {};
  for (const change of changes) {
    const letter = String.fromCharCode(65 + change[side].correctIndex);
    counts[letter] = (counts[letter] || 0) + 1;
  }
  return Object.keys(counts).sort().map((letter) => `${letter}: ${counts[letter]}`).join(', ') || 'không có';
}

function parseArgs(argv) {
  const args = { apply: false, allSources: false, restore: '', db: '' };
  for (const arg of argv) {
    if (arg === '--apply') args.apply = true;
    else if (arg === '--all-sources') args.allSources = true;
    else if (arg.startsWith('--restore=')) args.restore = arg.slice(10);
    else if (arg.startsWith('--db=')) args.db = arg.slice(5);
    else throw new Error(`Không hiểu tham số: ${arg}`);
  }
  if (argv.some((arg) => arg === '--restore=')) throw new Error('Thiếu tên file sau --restore=');
  if (args.apply && args.restore) throw new Error('Chỉ dùng một trong hai: --apply hoặc --restore');
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Thiếu MONGODB_URI trong .env');
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  const dbName = mongoose.connection.name;
  console.log(`Database: ${dbName} (máy chủ ${mongoose.connection.host})`);

  if ((args.apply || args.restore) && args.db !== dbName) {
    throw new Error(`Để ghi vào database này, thêm --db=${dbName}`);
  }

  if (args.restore) {
    const backup = JSON.parse(fs.readFileSync(args.restore, 'utf8'));
    if (backup.db !== dbName) throw new Error(`Bản sao thuộc database "${backup.db}", không phải "${dbName}"`);
    const { changed, skipped } = await writeChanges(backup.changes, 'after', 'before');
    console.log(`Đã trả lại ${changed} câu. Bỏ qua ${skipped} câu đã bị sửa hoặc xóa sau đó.`);
    return;
  }

  const plan = await loadPlan(args);
  console.log(`Đọc ${plan.total} câu trắc nghiệm${args.allSources ? '' : ' mẫu'}; cần trộn ${plan.changes.length} câu trong ${plan.groups} nhóm.`);
  console.log(`Đáp án đúng của các câu sẽ đổi - trước: ${countByLetter(plan.changes, 'before')} | sau: ${countByLetter(plan.changes, 'after')}`);
  if (plan.busyGroups) console.log(`Tạm bỏ qua ${plan.busyGroups} nhóm có học viên đang làm bài; chạy lại lúc vắng.`);
  for (const q of plan.positional) console.log(`Giữ nguyên (phụ thuộc vị trí): ${q.prompt}`);
  for (const change of plan.changes.slice(0, 5)) {
    console.log(`  ${String.fromCharCode(65 + change.before.correctIndex)} -> ${String.fromCharCode(65 + change.after.correctIndex)}  ${change.prompt}`);
  }

  if (!args.apply) {
    console.log('Đây là chạy thử, chưa ghi gì.');
    return;
  }
  if (!plan.changes.length) return;
  const dir = path.join(__dirname, '../backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `daily-practice-answers-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify({ db: dbName, changes: plan.changes }, null, 2), { encoding: 'utf8', flag: 'wx' });
  console.log(`Bản sao: ${file}`);
  const { changed, skipped } = await writeChanges(plan.changes, 'before', 'after');
  console.log(`Đã trộn ${changed} câu. Bỏ qua ${skipped} câu vừa bị sửa.`);
}

if (require.main === module) {
  main()
    .catch((error) => { console.error(`Lỗi: ${error.message}`); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}

module.exports = { planShuffle, dependsOnPosition, parseArgs };
