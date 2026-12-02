/**
 * analyticsRoutes.js - Báo cáo Doanh thu & Thống kê đa chi nhánh
 * P0: KPI + timeSeries + byBranch doanh thu = Ledger (net = payment − refund).
 * Enrollment chỉ dùng cho metrics đăng ký (ops), không thay Ledger cho financial revenue.
 */
const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const Schedule = require('../models/Schedule');
const Branch = require('../models/Branch');
const { authMiddleware, branchFilter } = require('../middleware/auth');
const { canAccessBranch, resolveStrictBranchFilter } = require('../middleware/branchAccessHelper');
const { policyShadowAnalytics } = require('../middleware/policyShadowAnalytics');
const { analyticsCutoverGate } = require('../middleware/analyticsCutoverGate');
const logger = require('../config/logger');
const {
  sumStudentPaidTuition,
} = require('../services/revenueAggregate');
const {
  sumFinancialRevenue,
  aggregateNetRevenueTimeSeries,
  sumFinancialRevenueByBranch,
} = require('../services/ledgerService');
const {
  getAnalyticsPeriodRange,
  vnDateKey,
  vnMonthKey,
  enumerateVnBucketKeys,
} = require('../utils/vnTimezone');

/**
 * Phase 7.27 - Controlled cutover for LIVE /api/analytics ONLY.
 *
 * Flow: auth → branchFilter (DATA SCOPE) → policyShadowAnalytics → analyticsCutoverGate → handler
 * Legacy MANAGE_FINANCE|VIEW_BRANCH_REVENUE gate retained inside analyticsCutoverGate.
 * Aggregation remains handler-owned. modules/analytics twin is unmounted - not migrated.
 */
const guard = (action) => [
  authMiddleware,
  branchFilter,
  policyShadowAnalytics(action),
  analyticsCutoverGate(action),
];

/** Enrollment/ops period helper - same calendar semantics as revenue. */
function getPeriodRange(period) {
  const { start, end } = getAnalyticsPeriodRange(period);
  return { start, end };
}

/** Enrollment/ops series only - VN calendar keys (not financial SoT). */
function generateTimeSeries(docs, startDate, endDate, field = 'paidAt', valueField = 'amount') {
  const days = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
  const bucketSize = days > 60 ? 'month' : 'day';

  const buckets = {};
  const keys = enumerateVnBucketKeys(startDate, endDate, bucketSize === 'month' ? 'month' : 'day');
  keys.forEach((k) => { buckets[k] = 0; });

  docs.forEach((doc) => {
    const d = new Date(doc[field] || doc.createdAt || doc.paidAt);
    if (Number.isNaN(d.getTime())) return;
    const key = bucketSize === 'month' ? vnMonthKey(d) : vnDateKey(d);
    if (buckets[key] !== undefined) buckets[key] += (Number(doc[valueField]) || 0);
  });

  return Object.entries(buckets).map(([label, value]) => ({ label, value }));
}

function buildBaseFilter(req, queryBranch) {
  if (req.user?.adminRole === 'SUPPORT') {
    return { denied: true, forbidden: true, filter: { _id: { $in: [] } }, branchId: null };
  }
  const { denied, filter: strictFilter } = resolveStrictBranchFilter(req);
  if (denied) {
    return { denied: true, forbidden: false, filter: { _id: { $in: [] } }, branchId: null };
  }
  const baseFilter = { ...strictFilter };
  if (queryBranch && queryBranch !== 'all') {
    if (!canAccessBranch(req, queryBranch)) {
      return { denied: true, forbidden: true, filter: { _id: { $in: [] } }, branchId: null };
    }
    if (!baseFilter.branchId) {
      baseFilter.branchId = queryBranch;
    }
  }
  const resolvedBranchId = baseFilter.branchId && typeof baseFilter.branchId !== 'object'
    ? String(baseFilter.branchId)
    : null;
  return { denied: false, forbidden: false, filter: baseFilter, branchId: resolvedBranchId };
}

// GET /api/analytics/revenue?period=1m&branchId=all
router.get('/revenue', guard('revenue'), async (req, res) => {
  try {
    const { period = '1m', branchId: queryBranch } = req.query;
    const { start, end, prevStart, prevEnd, timezone } = getAnalyticsPeriodRange(period);
    const scope = buildBaseFilter(req, queryBranch);
    if (scope.forbidden) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem thống kê doanh thu chi nhánh này' });
    }
    if (scope.denied) {
      return res.json({
        success: true,
        data: {
          period,
          dateRange: { from: start, to: end },
          prevDateRange: { from: prevStart, to: prevEnd },
          timezone,
          source: 'ledger',
          revenueDefinition: 'net',
          totalRevenue: 0,
          grossRevenue: 0,
          refunds: 0,
          prevRevenue: 0,
          growthPct: null,
          allTimeRevenue: 0,
          newStudentsCount: 0,
          paidStudentsCount: 0,
          paymentCount: 0,
          refundCount: 0,
          byBranch: [],
          timeSeries: [],
          timeSeriesSum: 0,
        },
      });
    }
    const ecosystem = req.query.ecosystem || 'center';
    const includeSimulated = req.query.includeSimulated === 'true';
    const includeDewskill = req.query.includeDewskill === 'true' || ecosystem === 'dewskill' || ecosystem === 'all';
    const baseFilter = includeDewskill
      ? { ...scope.filter }
      : { ...scope.filter, appSource: { $ne: 'dewskill' }, registrationType: { $ne: 'dewskill_free' } };
    const branchId = scope.branchId;

    const [current, previous, allTime, timeSeries, byBranchRaw, newStudents] = await Promise.all([
      sumFinancialRevenue({ branchId, from: start, to: end, ecosystem, includeSimulated }),
      sumFinancialRevenue({ branchId, from: prevStart, to: prevEnd, ecosystem, includeSimulated }),
      sumFinancialRevenue({ branchId, ecosystem, includeSimulated }),
      aggregateNetRevenueTimeSeries({ branchId, from: start, to: end, ecosystem, includeSimulated }),
      sumFinancialRevenueByBranch({ branchId, from: start, to: end, ecosystem, includeSimulated }),
      Student.countDocuments({
        ...baseFilter,
        createdAt: { $gte: start, $lte: end },
      }),
    ]);

    const totalRevenue = current.net || 0;
    const prevRevenue = previous.net || 0;
    const growthPct = prevRevenue > 0
      ? Math.round(((totalRevenue - prevRevenue) / prevRevenue) * 100)
      : (totalRevenue > 0 ? 100 : null);

    const branchIds = byBranchRaw
      .map((b) => b.branchId)
      .filter((id) => id && id !== 'unknown');
    let branchMeta = {};
    if (branchIds.length) {
      const branches = await Branch.find({ _id: { $in: branchIds } }).select('code name').lean();
      branchMeta = Object.fromEntries(
        branches.map((b) => [String(b._id), { code: b.code || '', name: b.name || '' }])
      );
    }
    const byBranch = byBranchRaw.map((b) => {
      const meta = branchMeta[b.branchId] || {};
      const isUnknown = b.branchId === 'unknown';
      return {
        ...b,
        branchCode: meta.code || (isUnknown ? 'Không xác định' : b.branchId),
        branchName: meta.name || (isUnknown ? 'Không xác định' : meta.code || ''),
        pct: totalRevenue > 0 ? Math.round((b.total / totalRevenue) * 100) : 0,
      };
    });

    const seriesSum = timeSeries.reduce((s, p) => s + (Number(p.value) || 0), 0);

    return res.json({
      success: true,
      data: {
        period,
        dateRange: { from: start, to: end },
        prevDateRange: { from: prevStart, to: prevEnd },
        timezone,
        source: 'ledger',
        revenueDefinition: 'net',
        totalRevenue,
        grossRevenue: current.payments || 0,
        refunds: current.refunds || 0,
        prevRevenue,
        growthPct,
        allTimeRevenue: allTime.net || 0,
        newStudentsCount: newStudents,
        paidStudentsCount: current.paymentCount || 0,
        paymentCount: current.paymentCount || 0,
        refundCount: current.refundCount || 0,
        byBranch,
        timeSeries,
        timeSeriesSum: seriesSum,
      },
    });
  } catch (err) {
    logger.error('[ANALYTICS] revenue error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/analytics/enrollment?period=1m&branchId=all
router.get('/enrollment', guard('enrollment'), async (req, res) => {
  try {
    const { period = '1m', branchId: queryBranch } = req.query;
    const { start, end } = getPeriodRange(period);
    const scope = buildBaseFilter(req, queryBranch);
    if (scope.forbidden) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem thống kê tuyển sinh chi nhánh này' });
    }
    if (scope.denied) {
      return res.json({
        success: true,
        data: {
          period,
          dateRange: { from: start, to: end },
          source: 'enrollment_ops',
          total: 0,
          paid: 0,
          totalFee: 0,
          byBranch: [],
          byCourse: [],
          timeSeries: [],
        },
      });
    }
    const includeDewskill = req.query.includeDewskill === 'true';
    const baseFilter = includeDewskill
      ? { ...scope.filter }
      : { ...scope.filter, appSource: { $ne: 'dewskill' }, registrationType: { $ne: 'dewskill_free' } };

    const students = await Student.find({
      ...baseFilter,
      createdAt: { $gte: start, $lte: end },
    }).select('name course branchId branchCode paid price paidAmount enrollments createdAt paidAt').lean();

    const total = students.length;
    const paid = students.filter((s) => {
      if (Array.isArray(s.enrollments) && s.enrollments.length) {
        return s.enrollments.some((e) => e.paid === true);
      }
      return !!s.paid;
    }).length;
    const totalFee = students.reduce((sum, st) => sum + sumStudentPaidTuition(st), 0);

    const branchMap = {};
    students.forEach((st) => {
      const key = st.branchId ? st.branchId.toString() : 'unknown';
      if (!branchMap[key]) {
        branchMap[key] = {
          branchId: key,
          branchCode: st.branchCode || '',
          count: 0,
          paid: 0,
          revenue: 0,
        };
      }
      branchMap[key].count += 1;
      const rev = sumStudentPaidTuition(st);
      if (rev > 0) {
        branchMap[key].paid += 1;
        branchMap[key].revenue += rev;
      }
    });

    const enrollBranchIds = Object.keys(branchMap).filter((id) => id && id !== 'unknown');
    let enrollBranchMeta = {};
    if (enrollBranchIds.length) {
      const branches = await Branch.find({ _id: { $in: enrollBranchIds } }).select('code name').lean();
      enrollBranchMeta = Object.fromEntries(
        branches.map((b) => [String(b._id), { code: b.code || '', name: b.name || '' }])
      );
    }
    const byBranch = Object.values(branchMap)
      .map((b) => {
        const meta = enrollBranchMeta[b.branchId] || {};
        const isUnknown = b.branchId === 'unknown';
        return {
          ...b,
          branchCode: meta.code || b.branchCode || (isUnknown ? 'Không xác định' : ''),
          branchName: meta.name || (isUnknown ? 'Không xác định' : meta.code || b.branchCode || ''),
        };
      })
      .sort((a, b) => b.count - a.count);

    const courseMap = {};
    students.forEach((st) => {
      const enrollments = Array.isArray(st.enrollments) && st.enrollments.length
        ? st.enrollments
        : [{ courseName: st.course, paid: st.paid, price: st.price }];
      enrollments.forEach((enr) => {
        const key = enr.courseName || enr.name || st.course || 'Chưa xếp khóa';
        if (!courseMap[key]) courseMap[key] = { course: key, count: 0, revenue: 0 };
        courseMap[key].count += 1;
        if (enr.paid) courseMap[key].revenue += Number(enr.price) || 0;
      });
    });

    const seriesDocs = students.map((st) => ({
      createdAt: st.createdAt,
      amount: sumStudentPaidTuition(st),
    }));
    const timeSeries = generateTimeSeries(seriesDocs, start, end, 'createdAt', 'amount');

    return res.json({
      success: true,
      data: {
        period,
        dateRange: { from: start, to: end },
        source: 'enrollment_ops',
        note: 'totalFee/byCourse.revenue từ enrollment.paid (ops). Doanh thu SoT: GET /analytics/revenue',
        total,
        paid,
        totalFee,
        byBranch,
        byCourse: Object.values(courseMap).sort((a, b) => b.count - a.count),
        timeSeries,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/analytics/branches - Tổng quan từng chi nhánh (all-time)
router.get('/branches', guard('branches'), async (req, res) => {
  try {
    if (req.user?.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền xem doanh thu chi nhánh' });
    }
    const { denied, branchIds } = resolveStrictBranchFilter(req);
    if (denied) {
      return res.json({ success: true, data: [], period: 'all-time', source: 'ledger' });
    }
    const branchQuery = { isActive: { $ne: false } };
    if (Array.isArray(branchIds)) {
      branchQuery._id = { $in: branchIds };
    } else if (req.tenantScope?.branchIds) {
      branchQuery._id = { $in: req.tenantScope.branchIds };
    }
    const allBranches = await Branch.find(branchQuery).lean();
    const branches = allBranches.filter((br) => canAccessBranch(req, br._id));

    const ecosystem = req.query.ecosystem || 'center';
    const includeSimulated = req.query.includeSimulated === 'true';
    const centerStudentScope = { appSource: { $ne: 'dewskill' }, registrationType: { $ne: 'dewskill_free' } };

    const result = await Promise.all(branches.map(async (br) => {
      const [studentCount, paidCount, revenueRes, scheduleCount] = await Promise.all([
        Student.countDocuments({ branchId: br._id, ...centerStudentScope }),
        Student.countDocuments({ branchId: br._id, paid: true, ...centerStudentScope }),
        sumFinancialRevenue({ branchId: br._id, ecosystem, includeSimulated }),
        Schedule.countDocuments({ branchId: br._id }),
      ]);
      return {
        _id: br._id,
        name: br.name,
        code: br.code,
        address: br.address,
        studentCount,
        paidCount,
        revenue: revenueRes.net || 0,
        scheduleCount,
      };
    }));

    const grandTotal = result.reduce((s, b) => s + b.revenue, 0);
    result.forEach((b) => {
      b.pct = grandTotal > 0 ? Math.round((b.revenue / grandTotal) * 100) : 0;
    });

    return res.json({
      success: true,
      data: result.sort((a, b) => b.revenue - a.revenue),
      period: 'all-time',
      source: 'ledger',
      note: 'All-time branch overview. Period-filtered branch revenue: GET /analytics/revenue → byBranch',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
