'use strict';

/**
 * Dry-Run Data Reconciliation Audit Script (Phase 3 / P2).
 *
 * MẶC ĐỊNH CHỈ ĐỌC (--dry-run).
 * Từ chối ghi DB trừ khi có đồng thời CẢ HAI cờ: --apply và --confirm-backup.
 * Tuyệt đối không tự xóa chứng từ Transaction/Ledger nghi chi khống — chỉ gắn cờ cảnh báo để Admin đối soát thủ công.
 */

const { vnDateKey } = require('../utils/vnTimezone');

function parseCliFlags(argv = process.argv.slice(2)) {
  const args = new Set(Array.isArray(argv) ? argv : []);
  const wantApply = args.has('--apply');
  const confirmBackup = args.has('--confirm-backup');
  if (wantApply && !confirmBackup) {
    const err = new Error('Refused --apply without explicit --confirm-backup safety flag.');
    err.code = 'BACKUP_CONFIRMATION_REQUIRED';
    throw err;
  }
  return {
    dryRun: !(wantApply && confirmBackup),
    apply: wantApply && confirmBackup,
    confirmBackup,
    json: args.has('--json'),
  };
}

async function buildReconciliationReport(models = {}) {
  const LedgerEntry = models.LedgerEntry || require('../models/LedgerEntry');
  const Schedule = models.Schedule || require('../models/Schedule');
  const TeacherAssignmentSegment = models.TeacherAssignmentSegment || require('../models/TeacherAssignmentSegment');
  const Invoice = models.Invoice || require('../models/Invoice');
  const Transaction = models.Transaction || require('../models/Transaction');
  const Student = models.Student || require('../models/Student');
  const Teacher = models.Teacher || require('../models/Teacher');

  const [
    unflaggedSimulatedLedger,
    schedulesMissingVnDateKey,
    completedMissingRateSnapshot,
    openSegments,
    invoicesMissingBranch,
    transactionsMissingBranch,
    paidStudents,
    postedTuitionLedger,
    issuedInvoices,
    confirmedTransactions,
    completedSchedules,
    teachers,
  ] = await Promise.all([
    LedgerEntry.find({
      isSimulated: { $ne: true },
      $or: [{ postedBy: 'dev_simulate' }, { source: 'dev_simulate' }, { source: /simulate/i }],
    }).select('_id source amount postedBy').lean(),
    Schedule.find({
      $or: [{ vnDateKey: { $exists: false } }, { vnDateKey: '' }, { vnDateKey: null }],
    }).select('_id date status').lean(),
    Schedule.find({
      status: 'completed',
      $or: [{ salaryRateSnapshot: null }, { salaryRateSnapshot: { $exists: false } }],
    }).select('_id teacherId date').lean(),
    TeacherAssignmentSegment.find({ endedAt: null }).select('_id studentId enrollmentId teacherId startedAt').lean(),
    Invoice.find({ $or: [{ branchId: null }, { branchId: { $exists: false } }] }).select('_id hocVien hocPhi').lean(),
    Transaction.find({ $or: [{ branchId: null }, { branchId: { $exists: false } }] }).select('_id teacherId amount status').lean(),
    Student.find({
      $or: [{ paid: true }, { 'enrollments.paid': true }],
    }).select('_id name paid paidAmount enrollments branchId').lean(),
    LedgerEntry.find({
      type: 'payment',
      status: 'posted',
      studentId: { $ne: null },
    }).select('_id studentId enrollmentId amount').lean(),
    Invoice.find({ status: 'issued', docType: { $ne: 'credit' } }).select('_id hocVien enrollmentId hocPhi').lean(),
    Transaction.find({ status: 'confirmed' }).select('_id teacherId teacherName amount paymentSessionIds sessionsCount').lean(),
    Schedule.find({ status: 'completed' }).select('_id teacherId').lean(),
    Teacher.find({}).select('_id baseSalaryPerSession').lean(),
  ]);

  // Check duplicate open segments per (studentId, enrollmentId)
  const segBuckets = new Map();
  for (const seg of openSegments || []) {
    const key = `${String(seg.studentId || '')}:${String(seg.enrollmentId || 'primary')}`;
    const list = segBuckets.get(key) || [];
    list.push(seg);
    segBuckets.set(key, list);
  }
  const duplicateOpenSegments = [];
  for (const [key, list] of segBuckets.entries()) {
    if (list.length > 1) {
      duplicateOpenSegments.push({ key, count: list.length, ids: list.map((s) => String(s._id)) });
    }
  }

  // Check paid Student enrollments missing matching LedgerEntry or Invoice
  const ledgerByStu = new Set((postedTuitionLedger || []).map((e) => String(e.studentId)));
  const invByStu = new Set((issuedInvoices || []).map((i) => String(i.hocVien)));
  const paidEnrollmentsMissingDocs = [];
  for (const stu of paidStudents || []) {
    const sid = String(stu._id);
    const hasPaidEnr = Array.isArray(stu.enrollments) && stu.enrollments.length
      ? stu.enrollments.some((e) => e && e.paid === true && e.status !== 'cancelled' && e.status !== 'refunded' && (Number(e.price) || 0) > 0)
      : (stu.paid === true && (Number(stu.paidAmount) || 0) > 0);
    if (!hasPaidEnr) continue;
    const missingLedger = !ledgerByStu.has(sid);
    const missingInvoice = !invByStu.has(sid);
    if (missingLedger || missingInvoice) {
      paidEnrollmentsMissingDocs.push({
        studentId: sid,
        studentName: stu.name || '',
        missingLedger,
        missingInvoice,
      });
    }
  }

  // Flag confirmed transactions with empty paymentSessionIds AND 0 completed schedules for teacher (manual review only)
  const completedCountByTeacher = new Map();
  for (const sch of completedSchedules || []) {
    const tid = String(sch.teacherId || '');
    if (!tid) continue;
    completedCountByTeacher.set(tid, (completedCountByTeacher.get(tid) || 0) + 1);
  }
  const phantomCandidateTransactions = [];
  for (const tx of confirmedTransactions || []) {
    const hasSessionIds = Array.isArray(tx.paymentSessionIds) && tx.paymentSessionIds.length > 0;
    const tid = String(tx.teacherId || '');
    const teacherCompletedCount = completedCountByTeacher.get(tid) || 0;
    if (!hasSessionIds && teacherCompletedCount === 0 && (Number(tx.amount) || 0) > 0) {
      phantomCandidateTransactions.push({
        transactionId: String(tx._id),
        teacherId: tid,
        teacherName: tx.teacherName || '',
        amount: Number(tx.amount) || 0,
        manualReviewOnly: true,
      });
    }
  }

  const teacherRateMap = new Map(
    (teachers || []).map((t) => [String(t._id), Number(t.baseSalaryPerSession) || 0]),
  );

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      unflaggedSimulatedLedger: (unflaggedSimulatedLedger || []).length,
      schedulesMissingVnDateKey: (schedulesMissingVnDateKey || []).length,
      completedMissingRateSnapshot: (completedMissingRateSnapshot || []).length,
      duplicateOpenSegments: duplicateOpenSegments.length,
      invoicesMissingBranch: (invoicesMissingBranch || []).length,
      transactionsMissingBranch: (transactionsMissingBranch || []).length,
      paidEnrollmentsMissingDocs: paidEnrollmentsMissingDocs.length,
      phantomCandidateTransactions: phantomCandidateTransactions.length,
    },
    details: {
      unflaggedSimulatedLedgerIds: (unflaggedSimulatedLedger || []).map((e) => String(e._id)),
      schedulesMissingVnDateKeyIds: (schedulesMissingVnDateKey || []).map((s) => ({
        id: String(s._id),
        suggestedVnDateKey: s.date ? vnDateKey(new Date(s.date)) : '',
      })),
      completedMissingRateSnapshotIds: (completedMissingRateSnapshot || []).map((s) => ({
        id: String(s._id),
        suggestedRate: teacherRateMap.get(String(s.teacherId || '')) || 0,
      })),
      duplicateOpenSegments,
      invoicesMissingBranchIds: (invoicesMissingBranch || []).map((i) => String(i._id)),
      transactionsMissingBranchIds: (transactionsMissingBranch || []).map((t) => String(t._id)),
      paidEnrollmentsMissingDocs,
      phantomCandidateTransactions,
    },
  };
}

async function applySafeBackfills(report, models = {}) {
  const LedgerEntry = models.LedgerEntry || require('../models/LedgerEntry');
  const Schedule = models.Schedule || require('../models/Schedule');
  const TeacherAssignmentSegment = models.TeacherAssignmentSegment || require('../models/TeacherAssignmentSegment');

  let updatedSimulatedLedger = 0;
  if (report.details.unflaggedSimulatedLedgerIds.length > 0) {
    const res = await LedgerEntry.updateMany(
      { _id: { $in: report.details.unflaggedSimulatedLedgerIds }, isSimulated: { $ne: true } },
      { $set: { isSimulated: true } },
    );
    updatedSimulatedLedger = res?.modifiedCount || 0;
  }

  let updatedVnDateKeys = 0;
  for (const item of report.details.schedulesMissingVnDateKeyIds) {
    if (!item.suggestedVnDateKey) continue;
    const r = await Schedule.updateOne(
      { _id: item.id, $or: [{ vnDateKey: '' }, { vnDateKey: null }, { vnDateKey: { $exists: false } }] },
      { $set: { vnDateKey: item.suggestedVnDateKey } },
    );
    updatedVnDateKeys += r?.modifiedCount || 0;
  }

  let updatedRateSnapshots = 0;
  for (const item of report.details.completedMissingRateSnapshotIds) {
    const r = await Schedule.updateOne(
      { _id: item.id, status: 'completed', salaryRateSnapshot: null },
      { $set: { salaryRateSnapshot: item.suggestedRate } },
    );
    updatedRateSnapshots += r?.modifiedCount || 0;
  }

  let closedDuplicateSegments = 0;
  for (const dup of report.details.duplicateOpenSegments) {
    // Keep newest segment (last in array), close older duplicates safely
    const toClose = dup.ids.slice(0, -1);
    if (toClose.length > 0) {
      const r = await TeacherAssignmentSegment.updateMany(
        { _id: { $in: toClose }, endedAt: null },
        { $set: { endedAt: new Date() } },
      );
      closedDuplicateSegments += r?.modifiedCount || 0;
    }
  }

  return {
    updatedSimulatedLedger,
    updatedVnDateKeys,
    updatedRateSnapshots,
    closedDuplicateSegments,
    phantomCandidateTransactionsFlaggedOnly: report.details.phantomCandidateTransactions.length,
  };
}

async function main() {
  const flags = parseCliFlags(process.argv.slice(2));
  const mongoose = require('mongoose');
  const uri = process.env.MONGODB_URI || '';
  if (!uri) {
    throw new Error('Missing MONGODB_URI environment variable.');
  }
  await mongoose.connect(uri);
  try {
    const report = await buildReconciliationReport();
    let applied = null;
    if (flags.apply) {
      applied = await applySafeBackfills(report);
    }
    const output = { mode: flags.dryRun ? 'dry-run' : 'apply', summary: report.summary, applied, details: report.details };
    console.log(JSON.stringify(output, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[reconcile_audit_p2_dryrun]', err.message);
    process.exit(1);
  });
}

module.exports = {
  parseCliFlags,
  buildReconciliationReport,
  applySafeBackfills,
};
