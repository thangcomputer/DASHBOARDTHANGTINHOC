'use strict';

/**
 * seed_store_review_accounts.js — Khởi tạo/cập nhật an toàn 2 tài khoản Review
 * (1 Học viên + 1 Giảng viên) để điền vào Apple App Store Connect & Google Play Console.
 *
 * AN TOÀN TUYỆT ĐỐI:
 *   - KHÔNG bao giờ xóa (deleteMany) hay làm ảnh hưởng dữ liệu thật đang chạy.
 *   - KHÔNG hardcode mật khẩu trong source code; tự sinh ngẫu nhiên mỗi lần chạy
 *     hoặc nhận qua biến môi trường REVIEW_STUDENT_PASSWORD / REVIEW_TEACHER_PASSWORD.
 *
 * Cách chạy trên VPS:
 *   cd /www/wwwroot/dashboard-thangtinhoc-edu-vn
 *   node scripts/seed_store_review_accounts.js
 */

const path = require('path');
const crypto = require('crypto');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const mongoose = require('mongoose');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Schedule = require('../models/Schedule');
const GiaSuTinHoc24hClass = require('../models/GiaSuTinHoc24hClass');
const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');

function generateSafePassword(length = 12) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

async function upsertReviewTeacher({ phone, password, now }) {
  let teacher = await Teacher.findOne({ phone }).select('+password');
  if (!teacher) {
    teacher = new Teacher({
      name: 'Giảng Viên Review Store',
      phone,
      zalo: phone,
      email: 'review.teacher@giasutinhoc24h.com',
      role: 'teacher',
      adminRole: null,
      status: 'active',
      approvedAt: now,
      mustChangePassword: false,
      isFirstLogin: false,
      welcomeCelebrationSeen: true,
      assignedClasses: ['Tin học Văn phòng'],
      specialty: 'Tin học Văn phòng (MOS / IC3)',
      bio: 'Tài khoản giảng viên mẫu dùng cho đội ngũ xét duyệt App Store & Google Play.',
      password,
    });
  } else {
    teacher.name = 'Giảng Viên Review Store';
    teacher.zalo = phone;
    teacher.email = teacher.email || 'review.teacher@giasutinhoc24h.com';
    teacher.role = 'teacher';
    teacher.adminRole = null;
    teacher.status = 'active';
    teacher.approvedAt = teacher.approvedAt || now;
    teacher.mustChangePassword = false;
    teacher.isFirstLogin = false;
    teacher.welcomeCelebrationSeen = true;
    teacher.deletedAt = null;
    teacher.archivedReason = '';
    if (!Array.isArray(teacher.assignedClasses) || !teacher.assignedClasses.includes('Tin học Văn phòng')) {
      teacher.assignedClasses = [...(teacher.assignedClasses || []), 'Tin học Văn phòng'];
    }
    teacher.password = password;
  }
  await teacher.save();
  return teacher;
}

async function upsertReviewStudent({ phone, password, teacher, now }) {
  let student = await Student.findOne({ phone }).select('+password');
  const enrollmentSeed = {
    courseName: 'Tin học Văn phòng',
    teacherId: teacher._id,
    teacherName: teacher.name,
    price: 0,
    paid: true,
    paidAt: now,
    totalSessions: 12,
    remainingSessions: 10,
    completedSessions: 2,
    avgGrade: 9.0,
    status: 'active',
    isPrimary: true,
    learningAccess: true,
  };

  if (!student) {
    student = new Student({
      name: 'HOC VIEN REVIEW STORE',
      phone,
      zalo: phone,
      email: 'review.student@giasutinhoc24h.com',
      course: 'Tin học Văn phòng',
      learningMode: 'ONLINE',
      price: 0,
      paid: true,
      paidAt: now,
      totalSessions: 12,
      remainingSessions: 10,
      status: 'Đang học',
      accountType: 'center',
      freePortal: false,
      freeUnlocked: true,
      mustChangePassword: false,
      isFirstLogin: false,
      accountLocked: false,
      accountLockReason: '',
      welcomeCelebrationSeen: true,
      teacherId: teacher._id,
      subscription: {
        plan: 'lifetime',
        expiresAt: null,
        activatedAt: now,
      },
      enrollments: [enrollmentSeed],
      password,
    });
  } else {
    student.name = 'HOC VIEN REVIEW STORE';
    student.zalo = phone;
    student.email = student.email || 'review.student@giasutinhoc24h.com';
    student.course = student.course || 'Tin học Văn phòng';
    student.learningMode = 'ONLINE';
    student.paid = true;
    student.paidAt = student.paidAt || now;
    student.totalSessions = Math.max(Number(student.totalSessions || 0), 12);
    student.remainingSessions = Math.max(Number(student.remainingSessions || 0), 10);
    student.status = 'Đang học';
    student.accountType = 'center';
    student.freePortal = false;
    student.freeUnlocked = true;
    student.mustChangePassword = false;
    student.isFirstLogin = false;
    student.accountLocked = false;
    student.accountLockReason = '';
    student.welcomeCelebrationSeen = true;
    student.deletedAt = null;
    student.archivedReason = '';
    student.teacherId = teacher._id;
    student.subscription = {
      ...(student.subscription || {}),
      plan: 'lifetime',
      expiresAt: null,
      activatedAt: student.subscription?.activatedAt || now,
    };

    const existingActive = Array.isArray(student.enrollments)
      ? student.enrollments.find((enr) => enr.status === 'active' && !enr.cancelledAt)
      : null;
    if (!existingActive) {
      student.enrollments = [...(student.enrollments || []), enrollmentSeed];
    } else {
      existingActive.paid = true;
      existingActive.learningAccess = true;
      existingActive.teacherId = teacher._id;
      existingActive.teacherName = teacher.name;
    }
    student.password = password;
  }

  await student.save();
  return student;
}

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error('❌ Thiếu MONGODB_URI trong .env. Hãy chạy script ở thư mục gốc của VPS.');
    process.exit(1);
  }

  const studentPhone = String(process.env.REVIEW_STUDENT_PHONE || '0989000101').trim();
  const teacherPhone = String(process.env.REVIEW_TEACHER_PHONE || '0989000102').trim();
  const studentPassword = String(process.env.REVIEW_STUDENT_PASSWORD || generateSafePassword()).trim();
  const teacherPassword = String(process.env.REVIEW_TEACHER_PASSWORD || generateSafePassword()).trim();
  const now = new Date();

  await mongoose.connect(mongoUri);

  try {
    const teacher = await upsertReviewTeacher({ phone: teacherPhone, password: teacherPassword, now });
    const student = await upsertReviewStudent({ phone: studentPhone, password: studentPassword, teacher, now });

    await Teacher.updateOne(
      { _id: teacher._id },
      { $addToSet: { assignedStudents: student._id } },
    );

    // Gán thêm tối đa 2 khóa GiaSuTinHoc24h đang mở (nếu có) để Reviewer xem được video/bài tập mẫu
    let grantedDewClasses = 0;
    try {
      const classes = await GiaSuTinHoc24hClass.find({ isActive: { $ne: false } }).limit(2).lean();
      const expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      for (const cls of classes) {
        await StudentGiaSuTinHoc24hClassAccess.findOneAndUpdate(
          { studentId: student._id, classId: cls._id },
          {
            $set: {
              isVisible: true,
              accessLevel: 'full',
              expiresAt,
              purchasedAt: now,
              durationMonths: 12,
              grantedBy: 'store_review_seed',
              grantedAt: now,
              note: 'Cấp quyền mẫu phục vụ xét duyệt App Store & Google Play',
            },
          },
          { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
        );
        grantedDewClasses += 1;
      }
    } catch {
      // Không chặn seed nếu chưa có GiaSuTinHoc24hClass nào
    }

    // Tạo 1 buổi học sắp tới (sau 2 ngày, 19:00-20:30) để Lịch học có dữ liệu hiển thị cho cả 2 role
    const upcomingDate = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    upcomingDate.setHours(0, 0, 0, 0);
    const activeEnr = Array.isArray(student.enrollments)
      ? student.enrollments.find((enr) => enr.status === 'active')
      : null;
    const existingSchedule = await Schedule.findOne({
      teacherId: teacher._id,
      studentId: student._id,
      status: 'scheduled',
      date: { $gte: now },
    }).lean();

    if (!existingSchedule) {
      await Schedule.create({
        teacherId: teacher._id,
        teacherName: teacher.name,
        studentId: student._id,
        studentName: student.name,
        enrollmentId: activeEnr?._id || null,
        date: upcomingDate,
        startTime: '19:00',
        endTime: '20:30',
        course: 'Tin học Văn phòng',
        linkHoc: '',
        status: 'scheduled',
      });
    }

    console.log('\n✅ Đã khởi tạo / cập nhật xong 2 tài khoản Review Store (AN TOÀN, không xóa dữ liệu thật):');
    console.log('------------------------------------------------------------------');
    console.log(`1. HỌC VIÊN (form mặc định ngay trên màn hình Đăng nhập):`);
    console.log(`   - SĐT      : ${studentPhone}`);
    console.log(`   - Mật khẩu : ${studentPassword}`);
    console.log(`   - Khóa GiaSuTinHoc24h mẫu đã gán: ${grantedDewClasses}`);
    console.log(`2. GIẢNG VIÊN (chạm liên kết "Đăng nhập dành cho Giảng viên" ở cuối màn hình Đăng nhập):`);
    console.log(`   - SĐT      : ${teacherPhone}`);
    console.log(`   - Mật khẩu : ${teacherPassword}`);
    console.log('------------------------------------------------------------------');
    console.log('⚠️  Hãy copy 2 cặp thông tin trên vào App Review Notes trên Apple & Google Play.');
    console.log('    Tuyệt đối KHÔNG commit mật khẩu thật lên GitHub.\n');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(async (err) => {
  console.error('❌ Lỗi khi khởi tạo tài khoản Review:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
