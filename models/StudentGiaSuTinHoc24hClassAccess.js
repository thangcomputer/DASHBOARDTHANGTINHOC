'use strict';

const mongoose = require('mongoose');

const studentGiaSuTinHoc24hClassAccessSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DewskillClass',
      required: true,
    },
    accessLevel: {
      type: String,
      enum: ['preview', 'full'],
      default: 'full',
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    purchasedAt: {
      type: Date,
      default: null,
    },
    durationMonths: {
      type: Number,
      default: 12,
    },
    expiredResetAt: {
      type: Date,
      default: null,
    },
    grantedBy: {
      type: String,
      default: '',
    },
    /** Phiên thanh toán gần nhất đã cộng hạn - SePay gửi lại thì không cộng lần hai. */
    lastPaymentSessionId: {
      type: String,
      default: '',
    },
    grantedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

studentGiaSuTinHoc24hClassAccessSchema.index({ studentId: 1, classId: 1 }, { unique: true });
studentGiaSuTinHoc24hClassAccessSchema.index({ classId: 1, isVisible: 1 });
studentGiaSuTinHoc24hClassAccessSchema.index({ studentId: 1, isVisible: 1 });
studentGiaSuTinHoc24hClassAccessSchema.index({ accessLevel: 1, expiresAt: 1 });

module.exports =
  mongoose.models.StudentGiaSuTinHoc24hClassAccess ||
  mongoose.model('StudentDewskillClassAccess', studentGiaSuTinHoc24hClassAccessSchema);
