/**
 * Đăng ký khóa học công khai (/dangkykhoahoc): khách chưa đăng nhập tạo phiên thanh toán,
 * tài khoản học viên chỉ được tạo khi webhook SePay xác nhận đã nhận tiền.
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const Branch = require('../models/Branch');
const Course = require('../models/Course');
const PaymentSession = require('../models/PaymentSession');
const Student = require('../models/Student');
const logger = require('../config/logger');
const { effectiveCoursePrice } = require('../utils/coursePricing');
const { normalizeVNPhone, phoneLookupVariants } = require('../utils/phoneIdentity');
const { assertUniqueContact } = require('../utils/uniqueContact');
const { generateStudentCode } = require('./businessCodeService');
const { studentHasLearningAccess } = require('./enrollmentService');
const { isStudentAccountLocked } = require('./studentKnownDevices');

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REF_RANDOM_LENGTH = 10;

function httpError(status, message, code = '') {
  return Object.assign(new Error(message), { status, code, expose: true });
}

/** Một từ liền, không dấu cách: ngân hàng cắt/đổi khoảng trắng vẫn khớp được. */
function generateRegistrationRef() {
  let suffix = '';
  for (let i = 0; i < REF_RANDOM_LENGTH; i += 1) {
    suffix += REF_ALPHABET[crypto.randomInt(REF_ALPHABET.length)];
  }
  return `DK${suffix}`;
}

/** Các mã đăng ký có thể có trong nội dung chuyển khoản. */
function extractRegistrationRefs(content) {
  return [...String(content || '').toUpperCase().matchAll(/(?=(DK[A-Z0-9]{10}))/g)].map((m) => m[1]);
}

function findStudentByPhone(phone) {
  const variants = phoneLookupVariants(phone);
  return Student.findOne({
    $or: [{ phone: { $in: variants } }, { zalo: { $in: variants } }],
    deletedAt: null,
  });
}

async function assertPhoneNotStaff(phone) {
  try {
    await assertUniqueContact({ phone });
  } catch (err) {
    if (err.status !== 409) throw err;
    // Không trả tên chủ số điện thoại cho khách chưa đăng nhập
    throw httpError(409, 'Số điện thoại này không dùng để đăng ký học được. Vui lòng dùng số khác hoặc liên hệ trung tâm.', 'PHONE_UNAVAILABLE');
  }
}

async function createRegistrationSession(input = {}) {
  const name = String(input.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 100) throw httpError(400, 'Vui lòng nhập họ tên học viên');

  const phone = normalizeVNPhone(input.phone);
  if (!phone) throw httpError(400, 'Số điện thoại không hợp lệ');

  let age = null;
  if (input.age != null && String(input.age).trim() !== '') {
    age = Number(input.age);
    if (!Number.isInteger(age) || age < 10 || age > 80) throw httpError(400, 'Tuổi từ 10 đến 80');
  }
  const gender = ['male', 'female'].includes(input.gender) ? input.gender : '';

  const courseId = String(input.courseId || '');
  if (!mongoose.isValidObjectId(courseId)) throw httpError(400, 'Vui lòng chọn khóa học');
  const course = await Course.findOne({ _id: courseId, status: 'published', deletedAt: null })
    .select('name price discountPercent discountStartsAt discountEndsAt')
    .lean();
  if (!course) throw httpError(404, 'Không tìm thấy khóa học');
  const amount = effectiveCoursePrice(course);
  if (!(amount > 0)) throw httpError(400, 'Khóa học chưa có học phí. Vui lòng liên hệ trung tâm.');

  const branchId = String(input.branchId || '');
  let branch = null;
  if (branchId) {
    branch = mongoose.isValidObjectId(branchId)
      ? await Branch.findOne({ _id: branchId, isActive: true }).select('code').lean()
      : null;
    if (!branch) throw httpError(400, 'Chi nhánh không hợp lệ');
  } else if (await Branch.exists({ isActive: true })) {
    throw httpError(400, 'Vui lòng chọn chi nhánh');
  }

  const existing = await findStudentByPhone(phone);
  if (existing) {
    if (isStudentAccountLocked(existing)) {
      throw httpError(409, 'Tài khoản của số điện thoại này đang bị khóa. Vui lòng liên hệ trung tâm.', 'ACCOUNT_LOCKED');
    }
    if (existing.accountType === 'dewskill' || studentHasLearningAccess(existing)) {
      throw httpError(
        409,
        'Số điện thoại này đã có tài khoản. Vui lòng đăng nhập hoặc liên hệ trung tâm để đăng ký thêm khóa.',
        'ACCOUNT_ALREADY_EXISTS',
      );
    }
  } else {
    await assertPhoneNotStaff(phone);
  }

  return PaymentSession.create({
    // Người chưa đăng nhập tra cứu bằng mã này nên phải đủ dài để không đoán được
    sessionId: `reg_${crypto.randomBytes(16).toString('hex')}`,
    ref: generateRegistrationRef(),
    amount,
    status: 'pending',
    studentName: name.toUpperCase(),
    courseName: course.name,
    courseId: course._id,
    branchId: branch?._id || null,
    branchCode: branch?.code || '',
    studentId: existing?._id || null,
    kind: 'tuition',
    registration: { phone, age, gender },
  });
}

/**
 * Học viên của phiên đăng ký khi đã nhận tiền. Hồ sơ mới CHƯA được lưu: nơi gọi thêm khóa học
 * rồi lưu một lần, nên không có học viên "nửa chừng". Gửi lại webhook sẽ tìm thấy theo SĐT.
 */
async function resolveRegistrationStudent(session) {
  const { phone, age, gender } = session.registration;
  const existing = await findStudentByPhone(phone);
  if (existing) return existing;
  await assertPhoneNotStaff(phone);
  return new Student({
    name: session.studentName,
    phone,
    zalo: phone,
    ...(age ? { age } : {}),
    gender: gender || '',
    // Cùng quy ước với admin tạo học viên: mật khẩu đầu = SĐT, đổi ở lần đăng nhập đầu
    password: phone,
    isFirstLogin: true,
    accountType: 'center',
    studentCode: await generateStudentCode(),
    course: session.courseName,
    price: session.amount,
    branchId: session.branchId || undefined,
    branchCode: session.branchCode || '',
  });
}

/** Gửi tài khoản cho học viên và báo admin. Lỗi ở đây không được làm hỏng giao dịch đã nhận. */
async function announceNewStudent(io, student, phone) {
  try {
    const { sendAccountWelcome } = require('./accountWelcome');
    await sendAccountWelcome(io, {
      role: 'student',
      userId: student._id,
      name: student.name,
      phone,
      zalo: phone,
      password: phone,
    });
    if (io) {
      const NotificationService = require('./NotificationService');
      await NotificationService.notifyBranchAdmins(io, {
        branchId: student.branchId,
        title: '🆕 Học viên mới đăng ký',
        content: `Học viên ⟦student_detail:${student._id}:profile|${student.name}⟧ đã đăng ký và thanh toán khóa học ${student.course}.`,
        payload: { studentId: student._id, creatorName: 'Đăng ký trực tuyến', creatorRole: 'Hệ thống' },
        link: '/admin/students',
      });
    }
  } catch (err) {
    logger.warn('[REGISTRATION] welcome skipped: %s', err.message);
  }
}

/** Trạng thái cho trang đăng ký. Chỉ đọc: tiền về muộn vẫn khớp được phiên. */
async function getRegistrationStatus(sessionId, ttlMs) {
  const session = await PaymentSession.findOne({
    sessionId: String(sessionId || ''),
    registration: { $ne: null },
  }).select('status createdAt').lean();
  if (!session) return { status: 'not_found', remaining: 0 };
  // Phiên chuyển "paid" trước khi khóa học được mở: chỉ báo xong khi enrollment đã lưu
  if (session.status === 'paid'
    && await Student.exists({ 'enrollments.paymentSessionId': String(sessionId) })) {
    return { status: 'paid', remaining: 0 };
  }
  const remaining = Math.max(0, Math.floor((session.createdAt.getTime() + ttlMs - Date.now()) / 1000));
  return { status: remaining > 0 || session.status === 'paid' ? 'pending' : 'expired', remaining };
}

module.exports = {
  announceNewStudent,
  createRegistrationSession,
  extractRegistrationRefs,
  getRegistrationStatus,
  resolveRegistrationStudent,
};
