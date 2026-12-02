/**
 * Thưởng sao GV (tách khỏi lương cứng / buổi):
 * - Trong 1 tháng: ≥ MIN_STUDENTS học viên distinct đánh giá ≥ MIN_STARS★
 * - Điểm TB (avgStars) vẫn tính cộng dồn toàn thời gian - chỉ để hiển thị uy tín, không chặn thưởng
 * → thưởng theo customStarBonusAmount của GV (fallback BONUS_PER_MONTH) / tháng.
 */

const mongoose = require('mongoose');
const Evaluation = require('../models/Evaluation');
const { getVnParts, vnMonthKey } = require('../utils/vnTimezone');

const MIN_STUDENTS = 5;
const MIN_STARS = 5;
const BONUS_PER_MONTH = 200000;
const MAX_LOOKBACK_MONTHS = 24;

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (mongoose.Types.ObjectId.isValid(id)) return new mongoose.Types.ObjectId(String(id));
  return null;
}

/** Số tiền thưởng/tháng: ưu tiên customStarBonusAmount trên hồ sơ GV. */
function resolveBonusAmount(teacher) {
  const custom = Number(teacher?.customStarBonusAmount);
  if (Number.isFinite(custom) && custom >= 0) return custom;
  return BONUS_PER_MONTH;
}

function vnMonthRangeUtc(year, month) {
  return {
    start: new Date(Date.UTC(year, month - 1, 1, -7, 0, 0, 0)),
    end: new Date(Date.UTC(year, month, 1, -7, 0, 0, 0)),
  };
}

function monthKey(d) {
  return vnMonthKey(d);
}

function parseMonthKey(ym) {
  const [ys, ms] = String(ym).split('-');
  const y = Number(ys);
  const m = Number(ms);
  if (!y || !m || m < 1 || m > 12) return null;
  const { start, end } = vnMonthRangeUtc(y, m);
  return { year: y, month: m, start, end };
}

function listMonthKeysInclusive(fromDate, toDate) {
  const startParts = getVnParts(fromDate);
  const endParts = getVnParts(toDate);
  const keys = [];
  let y = startParts.year;
  let m = startParts.month;
  while (y < endParts.year || (y === endParts.year && m <= endParts.month)) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return keys;
}

function extractStars(criteria) {
  if (!criteria || typeof criteria !== 'object') return null;
  const n = Number(criteria.stars);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(5, Math.max(0, n));
}

async function getCumulativeRating(teacherId) {
  const oid = toObjectId(teacherId);
  if (!oid) return { avgStars: 0, ratingCount: 0 };

  const evals = await Evaluation.find({
    targetTeacherId: oid,
    type: 'teacher_rating',
  }).select('criteria').lean();

  let sum = 0;
  let count = 0;
  for (const e of evals) {
    const s = extractStars(e.criteria);
    if (s == null) continue;
    sum += s;
    count += 1;
  }
  const avgStars = count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
  return { avgStars, ratingCount: count };
}

/**
 * Số HV distinct đã đánh giá ≥ MIN_STARS★ trong tháng (theo createdAt).
 */
async function countFiveStarStudentsInMonth(teacherId, year, month) {
  const oid = toObjectId(teacherId);
  if (!oid) return 0;
  const { start, end } = vnMonthRangeUtc(year, month);

  const rows = await Evaluation.aggregate([
    {
      $match: {
        targetTeacherId: oid,
        type: 'teacher_rating',
        studentId: { $ne: null },
        createdAt: { $gte: start, $lt: end },
      },
    },
    {
      $addFields: {
        _stars: {
          $convert: {
            input: '$criteria.stars',
            to: 'double',
            onError: null,
            onNull: null,
          },
        },
      },
    },
    { $match: { _stars: { $gte: MIN_STARS } } },
    { $group: { _id: '$studentId' } },
    { $count: 'n' },
  ]);
  return rows[0]?.n || 0;
}

async function resolveLookbackStart(teacherId, teacher) {
  const oid = toObjectId(teacherId);
  const fallback = new Date();
  fallback.setMonth(fallback.getMonth() - Math.min(MAX_LOOKBACK_MONTHS - 1, 11));

  let start = teacher?.startDate ? new Date(teacher.startDate) : null;
  if (!start || Number.isNaN(start.getTime())) {
    const first = oid
      ? await Evaluation.findOne({ targetTeacherId: oid, type: 'teacher_rating' })
        .sort({ createdAt: 1 })
        .select('createdAt')
        .lean()
      : null;
    start = first?.createdAt ? new Date(first.createdAt) : fallback;
  }

  const vnNow = getVnParts(new Date());
  const minTotalMonths = (vnNow.year * 12 + (vnNow.month - 1)) - (MAX_LOOKBACK_MONTHS - 1);
  const minYear = Math.floor(minTotalMonths / 12);
  const minMonth = (minTotalMonths % 12) + 1;
  const minStart = new Date(Date.UTC(minYear, minMonth - 1, 1, -7, 0, 0, 0));
  if (start < minStart) start = minStart;
  return start;
}

/**
 * @returns {Promise<{
 *   avgStars: number,
 *   ratingCount: number,
 *   minStudents: number,
 *   minStars: number,
 *   bonusPerMonth: number,
 *   unpaidMonths: Array<{ month: string, studentsCount: number, avgStars: number, amount: number, eligible: boolean }>,
 *   unpaidBonusTotal: number,
 *   ruleLabel: string,
 * }>}
 */
async function computeStarBonusSummary(teacher) {
  const teacherId = teacher?._id || teacher?.id;
  const paidSet = new Set(
    (Array.isArray(teacher?.starBonusPaidMonths) ? teacher.starBonusPaidMonths : [])
      .map(String)
  );

  const { avgStars, ratingCount } = await getCumulativeRating(teacherId);
  const bonusPerMonth = resolveBonusAmount(teacher);

  const from = await resolveLookbackStart(teacherId, teacher);
  const now = new Date();
  const monthKeys = listMonthKeysInclusive(from, now);

  const unpaidMonths = [];
  for (const ym of monthKeys) {
    if (paidSet.has(ym)) continue;
    const parsed = parseMonthKey(ym);
    if (!parsed) continue;
    const studentsCount = await countFiveStarStudentsInMonth(teacherId, parsed.year, parsed.month);
    const eligible = studentsCount >= MIN_STUDENTS;
    if (!eligible) continue;
    unpaidMonths.push({
      month: ym,
      studentsCount,
      avgStars,
      amount: bonusPerMonth,
      eligible: true,
    });
  }

  const unpaidBonusTotal = unpaidMonths.reduce((s, m) => s + m.amount, 0);

  return {
    avgStars,
    ratingCount,
    minStudents: MIN_STUDENTS,
    minStars: MIN_STARS,
    bonusPerMonth,
    unpaidMonths,
    unpaidBonusTotal,
    ruleLabel: `≥${MIN_STUDENTS} HV đạt ${MIN_STARS}★ trong tháng › thưởng ${bonusPerMonth.toLocaleString('vi-VN')}đ/tháng`,
  };
}

/**
 * Chọn các tháng thưởng sẽ chi trong lần thanh toán này.
 * @param {object} teacher
 * @param {string[]|null} requestedMonths - null = tất cả tháng đủ điều kiện chưa chi
 */
async function resolveBonusForPayout(teacher, requestedMonths = null) {
  const summary = await computeStarBonusSummary(teacher);
  let months = summary.unpaidMonths;
  if (Array.isArray(requestedMonths) && requestedMonths.length > 0) {
    const want = new Set(requestedMonths.map(String));
    months = months.filter((m) => want.has(m.month));
  }
  return {
    ...summary,
    payoutMonths: months.map((m) => m.month),
    payoutBonusAmount: months.reduce((s, m) => s + m.amount, 0),
  };
}

module.exports = {
  MIN_STUDENTS,
  MIN_STARS,
  BONUS_PER_MONTH,
  computeStarBonusSummary,
  resolveBonusForPayout,
  getCumulativeRating,
  countFiveStarStudentsInMonth,
  monthKey,
  resolveBonusAmount,
};
