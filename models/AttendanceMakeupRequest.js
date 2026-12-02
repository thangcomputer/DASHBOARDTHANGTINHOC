'use strict';

const mongoose = require('mongoose');

const attendanceMakeupRequestSchema = new mongoose.Schema(
  {
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Schedule',
      required: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      default: null,
    },
    studentName: { type: String, default: '' },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teacher',
      required: true,
    },
    teacherName: { type: String, default: '' },
    substituteTeacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teacher',
      default: null,
    },
    course: { type: String, default: '' },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      default: null,
    },
    requestType: {
      type: String,
      enum: ['makeup', 'substitute', 'late_attendance'],
      default: 'makeup',
    },
    reason: { type: String, default: '', maxlength: 1000 },
    proposedDate: { type: Date, default: null },
    proposedStartTime: { type: String, default: '' },
    proposedEndTime: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
    },
    reviewedById: { type: String, default: '' },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: '' },
  },
  {
    timestamps: true,
  },
);

attendanceMakeupRequestSchema.index({ scheduleId: 1, status: 1 });
attendanceMakeupRequestSchema.index({ teacherId: 1, createdAt: -1 });
attendanceMakeupRequestSchema.index({ branchId: 1, status: 1 });

module.exports = mongoose.model('AttendanceMakeupRequest', attendanceMakeupRequestSchema);
