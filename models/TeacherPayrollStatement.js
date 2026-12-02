'use strict';

const mongoose = require('mongoose');

const PAYROLL_STATUSES = [
  'draft',
  'pending_review',
  'approved',
  'partially_paid',
  'paid',
  'disputed',
  'adjusted',
  'locked',
];

const teacherPayrollStatementSchema = new mongoose.Schema(
  {
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teacher',
      required: true,
      index: true,
    },
    teacherName: { type: String, required: true },
    teacherPhone: { type: String, default: '' },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      default: null,
    },
    branchCode: { type: String, default: '' },
    month: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}$/,
    },
    status: {
      type: String,
      enum: PAYROLL_STATUSES,
      default: 'draft',
      index: true,
    },

    sessionsCount: { type: Number, default: 0, min: 0 },
    sessionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Schedule' }],
    sessionDetails: [
      {
        scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule' },
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
        studentName: { type: String, default: '' },
        course: { type: String, default: '' },
        date: { type: Date, default: null },
        startTime: { type: String, default: '' },
        rate: { type: Number, default: 0, min: 0 },
        attendanceStatus: { type: String, default: 'present' },
      },
    ],

    sessionSubtotal: { type: Number, default: 0, min: 0 },
    starBonusAmount: { type: Number, default: 0, min: 0 },
    starBonusMonths: { type: [String], default: [] },
    calculatedAmount: { type: Number, default: 0, min: 0 },
    approvedAmount: { type: Number, default: 0, min: 0 },
    adjustmentAmount: { type: Number, default: 0 },
    netPayableAmount: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    remainingAmount: { type: Number, default: 0, min: 0 },

    adjustments: [
      {
        amount: { type: Number, required: true },
        reason: { type: String, required: true, trim: true },
        actorId: { type: String, default: '' },
        actorName: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    payouts: [
      {
        transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
        amount: { type: Number, required: true, min: 0 },
        paymentMethod: { type: String, default: 'bank_transfer' },
        proofUrl: { type: String, default: '' },
        note: { type: String, default: '' },
        paidById: { type: String, default: '' },
        paidByName: { type: String, default: '' },
        paidAt: { type: Date, default: Date.now },
        idempotencyKey: { type: String, default: '' },
      },
    ],
    statusHistory: [
      {
        from: { type: String, default: '' },
        to: { type: String, required: true },
        actorId: { type: String, default: '' },
        actorName: { type: String, default: '' },
        reason: { type: String, default: '' },
        at: { type: Date, default: Date.now },
      },
    ],

    generatedById: { type: String, default: '' },
    generatedByName: { type: String, default: '' },
    approvedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: '' },
    approvedAt: { type: Date, default: null },
    disputeReason: { type: String, default: '' },
    lockedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    lockedAt: { type: Date, default: null },
    note: { type: String, default: '' },
  },
  {
    timestamps: true,
  },
);

teacherPayrollStatementSchema.index({ teacherId: 1, month: 1 }, { unique: true });
teacherPayrollStatementSchema.index({ branchId: 1, month: 1, status: 1 });

const TeacherPayrollStatement = mongoose.model('TeacherPayrollStatement', teacherPayrollStatementSchema);
TeacherPayrollStatement.PAYROLL_STATUSES = PAYROLL_STATUSES;

module.exports = TeacherPayrollStatement;
