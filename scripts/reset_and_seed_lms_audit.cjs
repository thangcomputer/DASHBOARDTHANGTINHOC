'use strict';

require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { EJSON } = require('mongoose').mongo.BSON;

const ROOT = path.resolve(__dirname, '..');
const BACKUP_DIR = path.join(ROOT, 'backups', 'pre-reset-2026-12-04');

// Models
const Tenant = require('../models/Tenant');
const Branch = require('../models/Branch');
const SystemSettings = require('../models/SystemSettings');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Course = require('../models/Course');
const GiaSuTinHoc24hClass = require('../models/GiaSuTinHoc24hClass');
const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');
const GiaSuTinHoc24hClassPurchaseLog = require('../models/GiaSuTinHoc24hClassPurchaseLog');
const MeetClass = require('../models/MeetClass');
const DailyPracticeTopic = require('../models/DailyPracticeTopic');
const DailyPracticeUnit = require('../models/DailyPracticeUnit');
const DailyPracticeQuestion = require('../models/DailyPracticeQuestion');
const DailyPracticeProfile = require('../models/DailyPracticeProfile');
const LessonSubject = require('../models/LessonSubject');
const LessonUnit = require('../models/LessonUnit');
const LessonItem = require('../models/LessonItem');
const TeacherAssignmentSegment = require('../models/TeacherAssignmentSegment');
const Schedule = require('../models/Schedule');
const ScheduleHistory = require('../models/ScheduleHistory');
const Invoice = require('../models/Invoice');
const CreditNote = require('../models/CreditNote');
const LedgerEntry = require('../models/LedgerEntry');
const Transaction = require('../models/Transaction');
const PaymentSession = require('../models/PaymentSession');
const TeacherPayrollStatement = require('../models/TeacherPayrollStatement');
const Message = require('../models/Message');
const Group = require('../models/Group');
const Notification = require('../models/Notification');

// Services
const { buildConversationId } = require('../utils/chatConversationId');
const ledgerService = require('../services/ledgerService');
const payrollService = require('../services/teacherPayrollStatementService');

function assertSafeDevEnvironment() {
  const env = String(process.env.NODE_ENV || '').trim().toLowerCase();
  const uri = String(process.env.MONGODB_URI || '').trim();
  if (!['development', 'staging'].includes(env)) {
    throw new Error(`ABORTED: NODE_ENV="${env}" is not development or staging`);
  }
  if (!uri || !/(127\.0\.0\.1|localhost)/i.test(uri)) {
    throw new Error(`ABORTED: MONGODB_URI="${uri}" is not local development`);
  }
  return { env, uri };
}

function makeInvoiceCode(prefix, idx) {
  return `${prefix}2612${String(idx).padStart(4, '0')}`;
}

async function backupDatabase(db) {
  const manifestPath = path.join(BACKUP_DIR, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const cols = (await db.listCollections().toArray()).sort((a, b) => a.name.localeCompare(b.name));
  const manifest = {
    createdAt: new Date().toISOString(),
    database: db.databaseName,
    nodeEnv: process.env.NODE_ENV,
    collections: {},
    nonEmptyCount: 0,
  };

  for (const c of cols) {
    const docs = await db.collection(c.name).find({}).toArray();
    manifest.collections[c.name] = docs.length;
    if (docs.length > 0) {
      manifest.nonEmptyCount += 1;
      fs.writeFileSync(
        path.join(BACKUP_DIR, `${c.name}.ejson.json`),
        EJSON.stringify(docs, { relaxed: false }, 2),
        'utf8',
      );
    }
  }
  fs.writeFileSync(path.join(BACKUP_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
}

const PRESERVED_COLLECTIONS = new Set([
  'tenants',
  'branches',
  'systemsettings',
  'employees',
  'counters',
  'fileassets',
  'blogtopics',
  'blogposts',
  'certprepcourses',
  'certpreplevels',
  'certpreptests',
  'certprepquestions',
  'lessonquizzes',
  'centeroverviews',
  'centerinfoitems',
]);

// Ordered child -> parent deletion list (teachers handled selectively so admin/staff survive)
const DELETE_ALL_COLLECTIONS = [
  'aiautoreplytasks',
  'conversationaiautoreplies',
  'aisupportsessions',
  'aiquickaskdailystats',
  'aiquickaskfeedbacks',
  'chatreports',
  'callhistories',
  'conversationvisibilities',
  'communicationpreferences',
  'messages',
  'groups',
  'notifications',
  'payrolllogs',
  'teacherpayrollstatements',
  'transactions',
  'creditnotes',
  'invoices',
  'sepaywebhookevents',
  'financedailysnapshots',
  'ledgerentries',
  'mobilebillingtransactions',
  'videocoursepurchases',
  'paymentsessions',
  'attendancemakeuprequests',
  'schedulehistories',
  'schedules',
  'meetclasses',
  'teacherassignmentsegments',
  'studentdewskillclassaccesses',
  'giaSuTinHoc24hclasspurchaselogs',
  'activationcodes',
  'subscriptionlogs',
  'freeportalsubmissions',
  'giaSuTinHoc24hclasses',
  'dailypracticepathprogresses',
  'dailypracticesessions',
  'dailypracticeprofiles',
  'dailypracticequestions',
  'dailypracticeunits',
  'dailypracticetopics',
  'dailypracticexppackprices',
  'studentcertprepaccesses',
  'certprepsessions',
  'certprepenrollmentmappings',
  'lessonanswers',
  'lessonunitprogresses',
  'lmscoursereviews',
  'lmslearnerprogresses',
  'lmslessonqas',
  'lmsxpgrants',
  'lmsxpsettings',
  'learninggoals',
  'studyresumepoints',
  'studytimelogs',
  'lessonitems',
  'lessonunits',
  'lessonsubjects',
  'trainingprogresses',
  'traininglessons',
  'trainingcourses',
  'teachingguides',
  'proctorevents',
  'examresults',
  'evaluations',
  'submissions',
  'assignments',
  'feedpostreports',
  'feedposts',
  'formsubmissions',
  'formdefinitions',
  'reportdefinitions',
  'workflowinstances',
  'registereddevices',
  'userdevicesessions',
  'authsessions',
  'passwordresetotps',
  'mobilepushtokens',
  'userblocks',
  'clienttelemetryevents',
  'auditlogs',
  'systemlogs',
  'testtxes',
  'students',
  'courses',
];

async function resetTestCollections(db) {
  const existingNames = new Set((await db.listCollections().toArray()).map((c) => c.name));
  const deletedCounts = {};

  for (const name of DELETE_ALL_COLLECTIONS) {
    if (!existingNames.has(name)) continue;
    const res = await db.collection(name).deleteMany({});
    deletedCounts[name] = res.deletedCount || 0;
  }

  // Delete ONLY teacher accounts; preserve all admin & staff accounts
  const teacherDel = await db.collection('teachers').deleteMany({ role: 'teacher' });
  deletedCounts['teachers (role=teacher)'] = teacherDel.deletedCount || 0;

  // Verify post-reset remaining counts & check orphans
  const postCounts = {};
  for (const col of (await db.listCollections().toArray()).sort((a, b) => a.name.localeCompare(b.name))) {
    const cnt = await db.collection(col.name).countDocuments();
    if (cnt > 0) postCounts[col.name] = cnt;
  }

  const remainingAdminStaff = await db.collection('teachers').find({}).project({ name: 1, role: 1, adminRole: 1, phone: 1 }).toArray();
  const sysSettingsOk = await db.collection('systemsettings').countDocuments({ _key: 'main' });

  return { deletedCounts, postCounts, remainingAdminStaff, sysSettingsOk };
}

async function seedDataset(db) {
  const tenant = await Tenant.findOne({}).lean();
  const branches = await Branch.find({}).lean();
  const branchOnline = branches.find((b) => /online/i.test(b.name)) || branches[0];
  const branchOffline = branches.find((b) => /trực tiếp|direct/i.test(b.name)) || branches[1] || branchOnline;

  const highAdmin = await Teacher.findOne({ role: 'admin', adminRole: 'HIGH_ADMIN' }).lean();
  const staffOnline = await Teacher.findOne({ role: 'staff', adminRole: 'STAFF', branchId: branchOnline?._id }).lean();
  const supportStaff = await Teacher.findOne({ role: 'staff', adminRole: 'SUPPORT' }).lean();
  const actorAdmin = {
    id: String(highAdmin?._id || 'admin'),
    _id: highAdmin?._id || null,
    name: highAdmin?.name || 'HIGHT ADMIN',
    role: 'admin',
  };

  // ── 1. Create 03 Teachers with distinct session salary rates ──────────────
  const teacher1 = await Teacher.create({
    name: 'TEACHER_01 Nguyễn Văn An',
    teacherCode: 'GV261201',
    phone: '0911000001',
    zalo: '0911000001',
    email: 'teacher01@test.lms.local',
    password: 'TestTeacher@2026',
    role: 'teacher',
    status: 'active',
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: branchOnline._id,
    branchCode: branchOnline.code,
    specialty: 'Tin học cơ bản & Word',
    subjectIds: ['basic', 'word'],
    baseSalaryPerSession: 150000,
    customStarBonusAmount: 200000,
    bio: 'Giảng viên Tin học văn phòng cơ bản và Microsoft Word.',
    bankAccount: {
      bankName: 'Vietcombank',
      bankCode: 'VCB',
      accountNumber: '1011000001',
      accountHolder: 'NGUYEN VAN AN',
      accountName: 'NGUYEN VAN AN',
    },
    startDate: new Date('2026-10-01T00:00:00Z'),
  });

  const teacher2 = await Teacher.create({
    name: 'TEACHER_02 Trần Thị Bình',
    teacherCode: 'GV261202',
    phone: '0911000002',
    zalo: '0911000002',
    email: 'teacher02@test.lms.local',
    password: 'TestTeacher@2026',
    role: 'teacher',
    status: 'active',
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: branchOnline._id,
    branchCode: branchOnline.code,
    specialty: 'Microsoft Word & PowerPoint',
    subjectIds: ['word', 'ppt'],
    baseSalaryPerSession: 200000,
    customStarBonusAmount: 250000,
    bio: 'Giảng viên chuyên đề Word & PowerPoint ứng dụng.',
    bankAccount: {
      bankName: 'Techcombank',
      bankCode: 'TCB',
      accountNumber: '1022000002',
      accountHolder: 'TRAN THI BINH',
      accountName: 'TRAN THI BINH',
    },
    startDate: new Date('2026-10-01T00:00:00Z'),
  });

  const teacher3 = await Teacher.create({
    name: 'TEACHER_03 Lê Minh Cường',
    teacherCode: 'GV261203',
    phone: '0911000003',
    zalo: '0911000003',
    email: 'teacher03@test.lms.local',
    password: 'TestTeacher@2026',
    role: 'teacher',
    status: 'active',
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: branchOffline._id,
    branchCode: branchOffline.code,
    specialty: 'Microsoft Excel & IC3/MOS',
    subjectIds: ['excel', 'ic3'],
    baseSalaryPerSession: 250000,
    customStarBonusAmount: 300000,
    bio: 'Giảng viên Excel nâng cao và luyện thi chứng chỉ trực tiếp.',
    bankAccount: {
      bankName: 'MB Bank',
      bankCode: 'MB',
      accountNumber: '1033000003',
      accountHolder: 'LE MINH CUONG',
      accountName: 'LE MINH CUONG',
    },
    startDate: new Date('2026-10-01T00:00:00Z'),
  });

  // ── 2. Create GiaSuTinHoc24h Video Lessons + Daily Practice + GiaSuTinHoc24hClass ─────
  const ls1 = await LessonSubject.create({
    name: 'Tin học cơ bản GiaSuTinHoc24h',
    slug: 'dewskill-01-tin-hoc-co-ban',
    summary: 'Làm quen Windows, quản lý tệp và phím tắt cơ bản.',
    icon: 'monitor',
    color: 'green',
    sortOrder: 1,
  });
  const lu1 = await LessonUnit.create({
    subjectId: ls1._id,
    title: 'Bài 1: Quản lý tệp và thư mục',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    videos: [{ id: 'vid-ds1-1', title: 'Video Quản lý tệp', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
    contents: [{ id: 'cnt-ds1-1', title: 'Tóm tắt lý thuyết', content: 'Tạo, sao chép, di chuyển tệp tin trong File Explorer.' }],
    sortOrder: 1,
  });
  await LessonItem.create({
    unitId: lu1._id,
    subjectId: ls1._id,
    type: 'mcq',
    sortOrder: 1,
    prompt: 'Phím tắt nào dùng để sao chép tệp?',
    options: [
      { id: 'a', text: 'Ctrl + C' },
      { id: 'b', text: 'Ctrl + X' },
      { id: 'c', text: 'Ctrl + Z' },
    ],
    correctOptionId: 'a',
    hint: 'Copy bắt đầu bằng chữ C.',
    explanation: 'Ctrl + C sao chép đối tượng đang chọn vào Clipboard.',
  });

  const ls2 = await LessonSubject.create({
    name: 'Microsoft Word GiaSuTinHoc24h',
    slug: 'dewskill-02-microsoft-word',
    summary: 'Soạn thảo, định dạng đoạn văn, bảng biểu và mục lục tự động.',
    icon: 'file-text',
    color: 'blue',
    sortOrder: 2,
  });
  const lu2 = await LessonUnit.create({
    subjectId: ls2._id,
    title: 'Bài 1: Định dạng văn bản chuẩn hành chính',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    videos: [{ id: 'vid-ds2-1', title: 'Video Định dạng Word', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
    contents: [{ id: 'cnt-ds2-1', title: 'Quy chuẩn căn lề', content: 'Thiết lập khổ A4, lề chuẩn Nghị định 30.' }],
    sortOrder: 1,
  });
  await LessonItem.create({
    unitId: lu2._id,
    subjectId: ls2._id,
    type: 'mcq',
    sortOrder: 1,
    prompt: 'Phím tắt bật/tắt chữ in đậm trong Word là gì?',
    options: [
      { id: 'a', text: 'Ctrl + B' },
      { id: 'b', text: 'Ctrl + I' },
      { id: 'c', text: 'Ctrl + U' },
    ],
    correctOptionId: 'a',
    hint: 'Bold viết tắt là B.',
    explanation: 'Ctrl + B bật/tắt định dạng Bold (in đậm).',
  });

  const ls3 = await LessonSubject.create({
    name: 'Microsoft Excel GiaSuTinHoc24h',
    slug: 'dewskill-03-microsoft-excel',
    summary: 'Hàm tính toán SUM, IF, VLOOKUP, PivotTable.',
    icon: 'sheet',
    color: 'teal',
    sortOrder: 3,
  });
  const lu3 = await LessonUnit.create({
    subjectId: ls3._id,
    title: 'Bài 1: Hàm điều kiện và tra cứu',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    videos: [{ id: 'vid-ds3-1', title: 'Video VLOOKUP cơ bản', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
    contents: [{ id: 'cnt-ds3-1', title: 'Cấu trúc VLOOKUP', content: 'VLOOKUP(lookup_value, table_array, col_index_num, [range_lookup]).' }],
    sortOrder: 1,
  });
  await LessonItem.create({
    unitId: lu3._id,
    subjectId: ls3._id,
    type: 'mcq',
    sortOrder: 1,
    prompt: 'Tham số thứ 4 trong hàm VLOOKUP để tìm kiếm chính xác là gì?',
    options: [
      { id: 'a', text: '0 hoặc FALSE' },
      { id: 'b', text: '1 hoặc TRUE' },
    ],
    correctOptionId: 'a',
    hint: 'Tìm chính xác dùng 0.',
    explanation: '0 (FALSE) trả về kết quả khớp chính xác giá trị tìm kiếm.',
  });

  // Daily Practice Topics, Units, Questions for GiaSuTinHoc24h classes
  const dpTopic1 = await DailyPracticeTopic.create({
    name: 'DEWSKILL_01 Tin học cơ bản',
    description: 'Lộ trình luyện tập Windows & kỹ năng số nền tảng',
    icon: 'monitor',
    color: 'green',
    sortOrder: 1,
    active: true,
    lessonSubjectId: ls1._id,
    lessonUnitIds: [lu1._id],
  });
  const dpUnit1 = await DailyPracticeUnit.create({
    topicId: dpTopic1._id,
    title: 'Chặng 1: Thao tác Windows',
    description: 'Phím tắt và quản lý thư mục cơ bản',
    sortOrder: 1,
    lessonUnitId: lu1._id,
  });
  await DailyPracticeQuestion.create([
    {
      topicId: dpTopic1._id,
      unitId: dpUnit1._id,
      nodeKey: 'node_1',
      difficulty: 'easy',
      type: 'mcq',
      status: 'published',
      prompt: 'Phím tắt sao chép tệp trên Windows là gì?',
      options: ['Ctrl + C', 'Ctrl + V', 'Ctrl + Z'],
      correctIndex: 0,
      hint: 'Copy = C',
      explanation: 'Ctrl + C sao chép đối tượng được chọn vào bộ nhớ tạm.',
    },
    {
      topicId: dpTopic1._id,
      unitId: dpUnit1._id,
      nodeKey: 'node_2',
      difficulty: 'easy',
      type: 'truefalse',
      status: 'published',
      prompt: 'Ctrl + Z giúp hoàn tác thao tác vừa thực hiện.',
      answerBool: true,
      hint: 'Undo là hoàn tác.',
      explanation: 'Ctrl + Z là phím tắt Undo mặc định trong Windows.',
    },
  ]);

  const dpTopic2 = await DailyPracticeTopic.create({
    name: 'DEWSKILL_02 Microsoft Word',
    description: 'Lộ trình luyện tập soạn thảo văn bản Word',
    icon: 'file-text',
    color: 'blue',
    sortOrder: 2,
    active: true,
    lessonSubjectId: ls2._id,
    lessonUnitIds: [lu2._id],
  });
  const dpUnit2 = await DailyPracticeUnit.create({
    topicId: dpTopic2._id,
    title: 'Chặng 1: Định dạng văn bản',
    description: 'Font, Paragraph và Ribbon Word',
    sortOrder: 1,
    lessonUnitId: lu2._id,
  });
  await DailyPracticeQuestion.create([
    {
      topicId: dpTopic2._id,
      unitId: dpUnit2._id,
      nodeKey: 'node_1',
      difficulty: 'medium',
      type: 'ribbon_sim',
      status: 'published',
      prompt: 'Chọn lệnh In đậm (Bold) trên thanh công cụ Word',
      app: 'word',
      correctTabId: 'home',
      correctCommandId: 'bold',
      xpReward: 10,
      hint: 'Mở thẻ Home để tìm nút Bold.',
      explanation: 'Lệnh Bold nằm ở thẻ Home trong thanh Ribbon Word.',
    },
    {
      topicId: dpTopic2._id,
      unitId: dpUnit2._id,
      nodeKey: 'node_2',
      difficulty: 'easy',
      type: 'mcq',
      status: 'published',
      prompt: 'Phím tắt lưu tài liệu Word là gì?',
      options: ['Ctrl + S', 'Ctrl + P', 'Ctrl + N'],
      correctIndex: 0,
      hint: 'Save = S',
      explanation: 'Ctrl + S lưu văn bản hiện hành.',
    },
  ]);

  const dpTopic3 = await DailyPracticeTopic.create({
    name: 'DEWSKILL_03 Microsoft Excel',
    description: 'Lộ trình luyện tập bảng tính & hàm Excel',
    icon: 'sheet',
    color: 'teal',
    sortOrder: 3,
    active: true,
    lessonSubjectId: ls3._id,
    lessonUnitIds: [lu3._id],
  });
  const dpUnit3 = await DailyPracticeUnit.create({
    topicId: dpTopic3._id,
    title: 'Chặng 1: Công thức & Địa chỉ ô',
    description: 'Hàm cơ bản và phân loại địa chỉ ô',
    sortOrder: 1,
    lessonUnitId: lu3._id,
  });
  await DailyPracticeQuestion.create([
    {
      topicId: dpTopic3._id,
      unitId: dpUnit3._id,
      nodeKey: 'node_1',
      difficulty: 'medium',
      type: 'sort',
      status: 'published',
      prompt: 'Phân loại địa chỉ ô tương đối và tuyệt đối',
      groups: [
        { name: 'Tuyệt đối', items: ['$A$1', '$B$2'] },
        { name: 'Tương đối', items: ['A1', 'B2'] },
      ],
      hint: 'Địa chỉ tuyệt đối cố định cả cột và dòng bằng dấu $.',
      explanation: 'Dấu $ cố định hàng và cột trong công thức Excel.',
    },
    {
      topicId: dpTopic3._id,
      unitId: dpUnit3._id,
      nodeKey: 'node_2',
      difficulty: 'easy',
      type: 'mcq',
      status: 'published',
      prompt: 'Mỗi công thức Excel bắt đầu bằng ký tự nào?',
      options: ['=', '+', ':'],
      correctIndex: 0,
      hint: 'Dấu bằng.',
      explanation: 'Công thức Excel luôn bắt đầu bằng dấu =.',
    },
  ]);

  // GiaSuTinHoc24h Classes
  const dewClass1 = await GiaSuTinHoc24hClass.create({
    name: 'DEWSKILL_01: Tin học cơ bản',
    slug: 'dewskill-01-tin-hoc-co-ban',
    code: 'DS-01',
    tier: 'hs-sv',
    track: 'ict',
    level: 'basic',
    curriculumSource: 'DEWSKILL',
    badge: 'Nền tảng',
    shortDescription: 'Làm chủ Windows, Internet an toàn và phím tắt văn phòng.',
    description: 'Khóa học trực tuyến GiaSuTinHoc24h dành cho người mới bắt đầu sử dụng máy tính.',
    price: 900000,
    originalPrice: 1200000,
    durationMonths: 6,
    includesMeet: true,
    allowTrial: true,
    allowRegistration: true,
    freePreviewTopics: 1,
    dailyXpAllowance: 150,
    accentColor: 'emerald',
    visibilityMode: 'free_portal',
    isActive: true,
    sortOrder: 1,
    dailyPracticeTopicIds: [dpTopic1._id],
  });

  const dewClass2 = await GiaSuTinHoc24hClass.create({
    name: 'DEWSKILL_02: Microsoft Word',
    slug: 'dewskill-02-microsoft-word',
    code: 'DS-02',
    tier: 'mos',
    track: 'word',
    level: 'intermediate',
    curriculumSource: 'DEWSKILL',
    badge: 'Thực chiến',
    shortDescription: 'Soạn thảo chuẩn thể thức, Mail Merge, Mục lục tự động.',
    description: 'Khóa học GiaSuTinHoc24h chuyên sâu Microsoft Word ứng dụng công sở & MOS.',
    price: 1200000,
    originalPrice: 1600000,
    durationMonths: 6,
    includesMeet: true,
    allowTrial: true,
    allowRegistration: true,
    freePreviewTopics: 1,
    dailyXpAllowance: 200,
    accentColor: 'sky',
    visibilityMode: 'free_portal',
    isActive: true,
    sortOrder: 2,
    dailyPracticeTopicIds: [dpTopic2._id],
  });

  const dewClass3 = await GiaSuTinHoc24hClass.create({
    name: 'DEWSKILL_03: Microsoft Excel',
    slug: 'dewskill-03-microsoft-excel',
    code: 'DS-03',
    tier: 'mos',
    track: 'excel',
    level: 'advanced',
    curriculumSource: 'DEWSKILL',
    badge: 'Chuyên sâu',
    shortDescription: 'Hàm VLOOKUP, XLOOKUP, SUMIFS, PivotTable và báo cáo tự động.',
    description: 'Khóa học GiaSuTinHoc24h Excel thực hành xử lý dữ liệu và lập báo cáo.',
    price: 1500000,
    originalPrice: 2000000,
    durationMonths: 12,
    includesMeet: true,
    allowTrial: true,
    allowRegistration: true,
    freePreviewTopics: 1,
    dailyXpAllowance: 250,
    accentColor: 'violet',
    visibilityMode: 'free_portal',
    isActive: true,
    sortOrder: 3,
    dailyPracticeTopicIds: [dpTopic3._id],
  });

  // ── 3. Create 03 Center Courses ───────────────────────────────────────────
  const centerCourse1 = await Course.create({
    name: 'CENTER_01: Tin học văn phòng cơ bản',
    slug: 'center-01-tin-hoc-van-phong-co-ban',
    courseCode: 'KH261201',
    category: 'van-phong',
    shortDescription: 'Đào tạo kèm 1-1 tin học văn phòng cho người đi làm & học sinh.',
    description: 'Lộ trình 12 buổi thực hành trực tiếp cùng giảng viên tại Trung tâm Thắng Tin Học.',
    price: 2400000,
    totalSessions: 12,
    duration: '12 buổi (90 phút/buổi)',
    level: 'beginner',
    format: 'online-1-1',
    deliveryMode: 'instructor',
    examSubjects: ['basic', 'word'],
    status: 'published',
    featured: true,
    enrollCount: 1,
    curriculum: [
      { title: 'Buổi 1–4: Windows & Quản lý tệp', duration: '4 buổi', topics: ['Windows 11', 'Thư mục', 'Phím tắt'] },
      { title: 'Buổi 5–12: Soạn thảo & Bảng tính căn bản', duration: '8 buổi', topics: ['Word cơ bản', 'Excel cơ bản'] },
    ],
    tools: ['Windows 11', 'Microsoft Word', 'Microsoft Excel'],
    targetAudience: ['Người mới bắt đầu', 'Nhân viên văn phòng'],
    benefits: ['Kèm 1-1', 'Lịch học linh hoạt', 'Cấp chứng nhận hoàn thành'],
  });

  const centerCourse2 = await Course.create({
    name: 'CENTER_02: Microsoft Word thực hành',
    slug: 'center-02-microsoft-word-thuc-hanh',
    courseCode: 'KH261202',
    category: 'van-phong',
    shortDescription: 'Thực hành chuyên sâu soạn thảo văn bản hành chính & hợp đồng.',
    description: 'Khóa 12 buổi cầm tay chỉ việc Microsoft Word thực tế tại Trung tâm.',
    price: 3000000,
    totalSessions: 12,
    duration: '12 buổi (90 phút/buổi)',
    level: 'intermediate',
    format: 'online-1-1',
    deliveryMode: 'instructor',
    examSubjects: ['word'],
    status: 'published',
    featured: true,
    enrollCount: 1,
    curriculum: [
      { title: 'Buổi 1–6: Thể thức văn bản & Styles', duration: '6 buổi', topics: ['Styles', 'Table', 'Header/Footer'] },
      { title: 'Buổi 7–12: Mail Merge & Mục lục tự động', duration: '6 buổi', topics: ['TOC', 'Mail Merge', 'In ấn'] },
    ],
    tools: ['Microsoft Word 365'],
    targetAudience: ['Hành chính nhân sự', 'Sinh viên'],
    benefits: ['Bài tập tình huống thực tế', 'Chấm bài chi tiết từng buổi'],
  });

  const centerCourse3 = await Course.create({
    name: 'CENTER_03: Microsoft Excel thực hành',
    slug: 'center-03-microsoft-excel-thuc-hanh',
    courseCode: 'KH261203',
    category: 'van-phong',
    shortDescription: 'Làm chủ công thức, thống kê dữ liệu và PivotTable tại lớp trực tiếp.',
    description: 'Khóa 15 buổi thực hành Excel nâng cao trực tiếp với giảng viên.',
    price: 3600000,
    totalSessions: 15,
    duration: '15 buổi (90 phút/buổi)',
    level: 'advanced',
    format: 'offline',
    deliveryMode: 'instructor',
    examSubjects: ['excel'],
    status: 'published',
    featured: true,
    enrollCount: 1,
    curriculum: [
      { title: 'Buổi 1–8: Hàm logic & tra cứu', duration: '8 buổi', topics: ['SUMIFS', 'COUNTIFS', 'VLOOKUP/XLOOKUP'] },
      { title: 'Buổi 9–15: PivotTable & Dashboard', duration: '7 buổi', topics: ['PivotTable', 'Data Validation', 'Charts'] },
    ],
    tools: ['Microsoft Excel 365'],
    targetAudience: ['Kế toán', 'Quản lý kho', 'Nhân sự'],
    benefits: ['Thực hành trên file báo cáo thật', 'Hỗ trợ sau khóa học'],
  });

  // ── 4. Create 05 Students (3 Center + 2 GiaSuTinHoc24h) ─────────────────────────
  const s1EnrId = new mongoose.Types.ObjectId();
  const student1 = await Student.create({
    name: 'STUDENT_01 PHẠM MINH KHÔI',
    studentCode: 'HV261201',
    phone: '0922000001',
    zalo: '0922000001',
    email: 'student01@test.lms.local',
    password: 'TestStudent@2026',
    accountType: 'center',
    freePortal: false,
    freeUnlocked: false,
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: branchOnline._id,
    branchCode: branchOnline.code,
    learningMode: 'ONLINE',
    course: centerCourse1.name,
    price: 2400000,
    paid: true,
    paidAt: new Date('2026-12-01T02:00:00Z'),
    paidAmount: 2400000,
    paymentMethod: 'bank_transfer',
    totalSessions: 12,
    completedSessions: 2,
    remainingSessions: 10,
    teacherId: teacher1._id,
    teacherName: teacher1.name,
    status: 'Đang học',
    enrollments: [
      {
        _id: s1EnrId,
        courseId: centerCourse1._id,
        courseName: centerCourse1.name,
        examSubjects: ['basic', 'word'],
        teacherId: teacher1._id,
        teacherName: teacher1.name,
        price: 2400000,
        paid: true,
        paidAt: new Date('2026-12-01T02:00:00Z'),
        totalSessions: 12,
        completedSessions: 2,
        remainingSessions: 10,
        status: 'active',
        isPrimary: true,
        learningAccess: true,
        registeredAt: new Date('2026-12-01T01:30:00Z'),
      },
    ],
  });

  const s2Enr1Id = new mongoose.Types.ObjectId(); // paid active
  const s2Enr2Id = new mongoose.Types.ObjectId(); // unpaid pending_payment
  const s2Enr3Id = new mongoose.Types.ObjectId(); // cancelled
  const student2 = await Student.create({
    name: 'STUDENT_02 NGUYỄN THU HÀ',
    studentCode: 'HV261202',
    phone: '0922000002',
    zalo: '0922000002',
    email: 'student02@test.lms.local',
    password: 'TestStudent@2026',
    accountType: 'center',
    freePortal: false,
    freeUnlocked: false,
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: branchOnline._id,
    branchCode: branchOnline.code,
    learningMode: 'ONLINE',
    course: centerCourse2.name,
    price: 3000000,
    paid: true,
    paidAt: new Date('2026-12-01T03:00:00Z'),
    paidAmount: 3000000,
    paymentMethod: 'vietqr',
    totalSessions: 12,
    completedSessions: 2,
    remainingSessions: 10,
    teacherId: teacher2._id,
    teacherName: teacher2.name,
    status: 'Đang học',
    enrollments: [
      {
        _id: s2Enr1Id,
        courseId: centerCourse2._id,
        courseName: centerCourse2.name,
        examSubjects: ['word'],
        teacherId: teacher2._id,
        teacherName: teacher2.name,
        price: 3000000,
        paid: true,
        paidAt: new Date('2026-12-01T03:00:00Z'),
        totalSessions: 12,
        completedSessions: 2,
        remainingSessions: 10,
        status: 'active',
        isPrimary: true,
        learningAccess: true,
        registeredAt: new Date('2026-12-01T02:30:00Z'),
      },
      {
        _id: s2Enr2Id,
        courseId: centerCourse1._id,
        courseName: centerCourse1.name,
        examSubjects: ['basic', 'word'],
        teacherId: teacher1._id,
        teacherName: teacher1.name,
        price: 2400000,
        paid: false,
        totalSessions: 12,
        completedSessions: 0,
        remainingSessions: 12,
        status: 'pending_payment',
        isPrimary: false,
        learningAccess: false,
        registeredAt: new Date('2026-12-02T03:00:00Z'),
      },
      {
        _id: s2Enr3Id,
        courseId: centerCourse3._id,
        courseName: centerCourse3.name,
        examSubjects: ['excel'],
        price: 3600000,
        paid: false,
        totalSessions: 15,
        completedSessions: 0,
        remainingSessions: 15,
        status: 'cancelled',
        isPrimary: false,
        learningAccess: false,
        registeredAt: new Date('2026-12-01T01:00:00Z'),
        cancelledAt: new Date('2026-12-01T04:00:00Z'),
        cancelReason: 'Học viên đổi lịch sang khóa Word',
      },
    ],
  });

  const s3Enr1Id = new mongoose.Types.ObjectId(); // partial 1,800,000 / 3,600,000
  const s3Enr2Id = new mongoose.Types.ObjectId(); // refunded 3,000,000
  const student3 = await Student.create({
    name: 'STUDENT_03 ĐỖ QUANG HUY',
    studentCode: 'HV261203',
    phone: '0922000003',
    zalo: '0922000003',
    email: 'student03@test.lms.local',
    password: 'TestStudent@2026',
    accountType: 'center',
    freePortal: false,
    freeUnlocked: false,
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: branchOffline._id,
    branchCode: branchOffline.code,
    learningMode: 'OFFLINE',
    course: centerCourse3.name,
    price: 3600000,
    paid: false,
    paidAt: new Date('2026-12-01T05:00:00Z'),
    paidAmount: 1800000,
    paymentMethod: 'cash',
    totalSessions: 15,
    completedSessions: 3,
    remainingSessions: 12,
    teacherId: teacher3._id,
    teacherName: teacher3.name,
    status: 'Đang học',
    enrollments: [
      {
        _id: s3Enr1Id,
        courseId: centerCourse3._id,
        courseName: centerCourse3.name,
        examSubjects: ['excel'],
        teacherId: teacher3._id,
        teacherName: teacher3.name,
        price: 3600000,
        paid: false,
        paidAt: new Date('2026-12-01T05:00:00Z'),
        totalSessions: 15,
        completedSessions: 3,
        remainingSessions: 12,
        status: 'active',
        isPrimary: true,
        learningAccess: true,
        registeredAt: new Date('2026-12-01T04:30:00Z'),
      },
      {
        _id: s3Enr2Id,
        courseId: centerCourse2._id,
        courseName: centerCourse2.name,
        examSubjects: ['word'],
        price: 3000000,
        paid: false,
        paidAt: new Date('2026-12-01T04:00:00Z'),
        totalSessions: 12,
        completedSessions: 0,
        remainingSessions: 12,
        status: 'refunded',
        isPrimary: false,
        learningAccess: false,
        registeredAt: new Date('2026-12-01T03:30:00Z'),
        cancelledAt: new Date('2026-12-02T03:00:00Z'),
        cancelReason: 'Hoàn học phí do học viên chuyển sang lớp Excel',
        refundedAmount: 3000000,
      },
    ],
  });

  const student4 = await Student.create({
    name: 'STUDENT_04 HOÀNG LAN ANH',
    studentCode: 'HV261204',
    phone: '0922000004',
    zalo: '0922000004',
    email: 'student04@test.lms.local',
    password: 'TestStudent@2026',
    accountType: 'dewskill',
    freePortal: true,
    freeUnlocked: true,
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: null,
    branchCode: '',
    learningMode: 'ONLINE',
    course: 'Tài khoản miễn phí',
    price: 0,
    paid: true,
    status: 'Đang học',
    subscription: {
      plan: '6m',
      activatedAt: new Date('2026-12-01T06:00:00Z'),
      expiresAt: new Date('2027-06-01T06:00:00Z'),
    },
    enrollments: [
      {
        courseName: 'Tài khoản miễn phí',
        price: 0,
        paid: true,
        status: 'active',
        isPrimary: true,
        learningAccess: true,
      },
    ],
  });

  const student5 = await Student.create({
    name: 'STUDENT_05 VŨ ĐỨC LONG',
    studentCode: 'HV261205',
    phone: '0922000005',
    zalo: '0922000005',
    email: 'student05@test.lms.local',
    password: 'TestStudent@2026',
    accountType: 'dewskill',
    freePortal: true,
    freeUnlocked: false,
    isFirstLogin: false,
    mustChangePassword: false,
    branchId: null,
    branchCode: '',
    learningMode: 'ONLINE',
    course: 'Tài khoản miễn phí',
    price: 0,
    paid: true,
    status: 'Đang học',
    enrollments: [
      {
        courseName: 'Tài khoản miễn phí',
        price: 0,
        paid: true,
        status: 'active',
        isPrimary: true,
        learningAccess: true,
      },
    ],
  });

  // GiaSuTinHoc24h class access, purchase logs, daily practice profiles, MeetClass
  const exp6m = new Date('2027-06-01T06:00:00Z');
  await StudentGiaSuTinHoc24hClassAccess.create([
    {
      studentId: student4._id,
      classId: dewClass1._id,
      accessLevel: 'full',
      isVisible: true,
      purchasedAt: new Date('2026-12-01T06:00:00Z'),
      durationMonths: 6,
      expiresAt: exp6m,
      grantedBy: 'payment',
      grantedAt: new Date('2026-12-01T06:00:00Z'),
      note: 'Thanh toán GiaSuTinHoc24h 01',
    },
    {
      studentId: student4._id,
      classId: dewClass2._id,
      accessLevel: 'full',
      isVisible: true,
      purchasedAt: new Date('2026-12-02T06:00:00Z'),
      durationMonths: 6,
      expiresAt: exp6m,
      grantedBy: 'payment',
      grantedAt: new Date('2026-12-02T06:00:00Z'),
      note: 'Thanh toán GiaSuTinHoc24h 02',
    },
    {
      studentId: student5._id,
      classId: dewClass1._id,
      accessLevel: 'preview',
      isVisible: true,
      grantedBy: 'free_portal',
      grantedAt: new Date('2026-12-02T06:00:00Z'),
      note: 'Học thử GiaSuTinHoc24h 01',
    },
  ]);

  await PaymentSession.create([
    {
      sessionId: 'ps_dew_01_paid',
      ref: 'DS01PAID',
      amount: 900000,
      paidAmount: 900000,
      status: 'paid',
      studentId: student4._id,
      studentName: student4.name,
      courseId: dewClass1._id,
      courseName: dewClass1.name,
      kind: 'dewskill_class',
    },
    {
      sessionId: 'ps_dew_02_paid',
      ref: 'DS02PAID',
      amount: 1200000,
      paidAmount: 1200000,
      status: 'paid',
      studentId: student4._id,
      studentName: student4.name,
      courseId: dewClass2._id,
      courseName: dewClass2.name,
      kind: 'dewskill_class',
    },
    {
      sessionId: 'ps_dew_03_pending',
      ref: 'DS03PEND',
      amount: 1500000,
      paidAmount: 0,
      status: 'pending',
      studentId: student4._id,
      studentName: student4.name,
      courseId: dewClass3._id,
      courseName: dewClass3.name,
      kind: 'dewskill_class',
    },
  ]);

  await GiaSuTinHoc24hClassPurchaseLog.create([
    {
      purchaseType: 'course',
      studentId: student4._id,
      classId: dewClass1._id,
      courseName: dewClass1.name,
      courseCode: dewClass1.code,
      source: 'payment',
      amount: 900000,
      durationMonths: 6,
      durationLabel: '6 tháng',
      purchasedAt: new Date('2026-12-01T06:00:00Z'),
      expiresAt: exp6m,
    },
    {
      purchaseType: 'course',
      studentId: student4._id,
      classId: dewClass2._id,
      courseName: dewClass2.name,
      courseCode: dewClass2.code,
      source: 'payment',
      amount: 1200000,
      durationMonths: 6,
      durationLabel: '6 tháng',
      purchasedAt: new Date('2026-12-02T06:00:00Z'),
      expiresAt: exp6m,
    },
  ]);

  await DailyPracticeProfile.create([
    { studentId: student4._id, xpTotal: 250, dailyXp: 250, studyXpTotal: 60, streak: 2, lastPlayedDay: '2026-12-03' },
    { studentId: student5._id, xpTotal: 60, dailyXp: 60, studyXpTotal: 0, streak: 0 },
  ]);

  await MeetClass.create({
    title: 'GiaSuTinHoc24h Live Q&A — Tin học & Word',
    day: '2026-12-10',
    slot: 'evening',
    startTime: '19:30',
    endTime: '20:30',
    linkHoc: 'https://meet.google.com/dew-skill-live',
    inviteAllMeetPackage: true,
    studentIds: [student4._id],
    students: [{ id: student4._id, name: student4.name }],
    status: 'scheduled',
    note: 'Buổi giải đáp trực tuyến hệ GiaSuTinHoc24h (không dùng chung với lịch Trung tâm).',
    createdById: String(actorAdmin.id),
    createdByName: actorAdmin.name,
  });

  // ── 5. Teacher Assignment Segments & Teacher.assignedStudents ─────────────
  await TeacherAssignmentSegment.create([
    {
      studentId: student1._id,
      enrollmentId: String(s1EnrId),
      courseName: centerCourse1.name,
      teacherId: teacher1._id,
      teacherName: teacher1.name,
      startedAt: new Date('2026-12-01T01:30:00Z'),
      endedAt: null,
      completedSessionsAtStart: 0,
      actorId: actorAdmin.id,
      actorRole: 'admin',
      reason: 'Phân công GV chính khóa CENTER_01',
    },
    {
      studentId: student2._id,
      enrollmentId: String(s2Enr1Id),
      courseName: centerCourse2.name,
      teacherId: teacher2._id,
      teacherName: teacher2.name,
      startedAt: new Date('2026-12-01T02:30:00Z'),
      endedAt: null,
      completedSessionsAtStart: 0,
      actorId: actorAdmin.id,
      actorRole: 'admin',
      reason: 'Phân công GV chính khóa CENTER_02',
    },
    {
      studentId: student2._id,
      enrollmentId: String(s2Enr2Id),
      courseName: centerCourse1.name,
      teacherId: teacher1._id,
      teacherName: teacher1.name,
      startedAt: new Date('2026-12-02T03:00:00Z'),
      endedAt: null,
      completedSessionsAtStart: 0,
      actorId: actorAdmin.id,
      actorRole: 'admin',
      reason: 'Phân công GV dự kiến cho khóa chờ thanh toán',
    },
    {
      studentId: student3._id,
      enrollmentId: String(s3Enr1Id),
      courseName: centerCourse3.name,
      teacherId: teacher3._id,
      teacherName: teacher3.name,
      startedAt: new Date('2026-12-01T04:30:00Z'),
      endedAt: null,
      completedSessionsAtStart: 0,
      actorId: actorAdmin.id,
      actorRole: 'admin',
      reason: 'Phân công GV chính khóa CENTER_03',
    },
  ]);

  await Teacher.updateOne({ _id: teacher1._id }, { $set: { assignedStudents: [student1._id], assignedClasses: [centerCourse1.name], totalSessionsTaught: 2 } });
  await Teacher.updateOne({ _id: teacher2._id }, { $set: { assignedStudents: [student2._id], assignedClasses: [centerCourse2.name], totalSessionsTaught: 2 } });
  await Teacher.updateOne({ _id: teacher3._id }, { $set: { assignedStudents: [student3._id], assignedClasses: [centerCourse3.name], totalSessionsTaught: 3 } });

  // ── 6. Financial Ledger + Invoices + CreditNote (Thu/Chi/Hoàn tiền) ───────
  // Center Thu:
  //   S01: 2,400,000 (CENTER_01 full)
  //   S02: 3,000,000 (CENTER_02 full)
  //   S03: 1,800,000 (CENTER_03 partial)
  //   S03: +3,000,000 (CENTER_02 paid) & -3,000,000 (CENTER_02 refund)
  // Net Center Tuition = 7,200,000 VND
  const { entry: pS1 } = await ledgerService.settlePayment({
    student: student1,
    amount: 2400000,
    enrollmentId: String(s1EnrId),
    courseName: centerCourse1.name,
    source: 'admin_pay',
    sourceRef: 'seed:s1:c1',
    idempotencyKey: 'seed:payment:student01:center01',
    actor: actorAdmin,
    note: 'Thu đủ học phí CENTER_01 - STUDENT_01',
    metadata: { paymentMethod: 'bank_transfer' },
  });
  await Invoice.create({
    maHoaDon: makeInvoiceCode('HD', 1),
    hocVien: student1._id,
    hoTen: student1.name,
    khoaHoc: centerCourse1.name,
    hocPhi: 2400000,
    ngayXuat: new Date('2026-12-01T02:00:00Z'),
    ghiChu: 'Thanh toán toàn phần CENTER_01',
    branchId: branchOnline._id,
    enrollmentId: String(s1EnrId),
    ledgerEntryId: pS1._id,
    docType: 'invoice',
    status: 'issued',
  });

  const { entry: pS2 } = await ledgerService.settlePayment({
    student: student2,
    amount: 3000000,
    enrollmentId: String(s2Enr1Id),
    courseName: centerCourse2.name,
    source: 'admin_pay',
    sourceRef: 'seed:s2:c2',
    idempotencyKey: 'seed:payment:student02:center02',
    actor: actorAdmin,
    note: 'Thu đủ học phí CENTER_02 - STUDENT_02',
    metadata: { paymentMethod: 'vietqr' },
  });
  await Invoice.create({
    maHoaDon: makeInvoiceCode('HD', 2),
    hocVien: student2._id,
    hoTen: student2.name,
    khoaHoc: centerCourse2.name,
    hocPhi: 3000000,
    ngayXuat: new Date('2026-12-01T03:00:00Z'),
    ghiChu: 'Thanh toán toàn phần CENTER_02',
    branchId: branchOnline._id,
    enrollmentId: String(s2Enr1Id),
    ledgerEntryId: pS2._id,
    docType: 'invoice',
    status: 'issued',
  });

  const { entry: pS3Partial } = await ledgerService.settlePayment({
    student: student3,
    amount: 1800000,
    enrollmentId: String(s3Enr1Id),
    courseName: centerCourse3.name,
    source: 'admin_pay',
    sourceRef: 'seed:s3:c3:part1',
    idempotencyKey: 'seed:payment:student03:center03:part1',
    actor: actorAdmin,
    note: 'Thu đợt 1 học phí CENTER_03 (từng phần) - STUDENT_03',
    metadata: { paymentMethod: 'cash', partial: true },
  });
  await Invoice.create({
    maHoaDon: makeInvoiceCode('HD', 3),
    hocVien: student3._id,
    hoTen: student3.name,
    khoaHoc: `${centerCourse3.name} (Đợt 1)`,
    hocPhi: 1800000,
    ngayXuat: new Date('2026-12-01T05:00:00Z'),
    ghiChu: 'Thu học phí đợt 1 CENTER_03 (còn nợ 1.800.000đ)',
    branchId: branchOffline._id,
    enrollmentId: String(s3Enr1Id),
    ledgerEntryId: pS3Partial._id,
    docType: 'invoice',
    status: 'issued',
  });

  const { entry: pS3PaidOld } = await ledgerService.settlePayment({
    student: student3,
    amount: 3000000,
    enrollmentId: String(s3Enr2Id),
    courseName: centerCourse2.name,
    source: 'admin_pay',
    sourceRef: 'seed:s3:c2:paid',
    idempotencyKey: 'seed:payment:student03:center02:paid',
    actor: actorAdmin,
    note: 'Thu học phí CENTER_02 - STUDENT_03 (trước khi hoàn)',
    metadata: { paymentMethod: 'bank_transfer' },
  });
  const invS3Old = await Invoice.create({
    maHoaDon: makeInvoiceCode('HD', 4),
    hocVien: student3._id,
    hoTen: student3.name,
    khoaHoc: centerCourse2.name,
    hocPhi: 3000000,
    ngayXuat: new Date('2026-12-01T04:00:00Z'),
    ghiChu: 'Đã hoàn tiền qua CN26120001',
    branchId: branchOffline._id,
    enrollmentId: String(s3Enr2Id),
    ledgerEntryId: pS3PaidOld._id,
    docType: 'invoice',
    status: 'issued',
  });

  const { entry: refS3 } = await ledgerService.postRefund({
    student: student3,
    amount: 3000000,
    enrollmentId: String(s3Enr2Id),
    courseName: centerCourse2.name,
    invoiceId: invS3Old._id,
    source: 'admin_refund',
    sourceRef: 'seed:s3:c2:refund',
    idempotencyKey: 'seed:refund:student03:center02',
    actor: actorAdmin,
    note: 'Hoàn học phí CENTER_02 cho STUDENT_03',
  });
  await CreditNote.create({
    maChungTu: 'CN26120001',
    studentId: student3._id,
    branchId: branchOffline._id,
    originalInvoiceId: invS3Old._id,
    ledgerEntryId: refS3._id,
    enrollmentId: String(s3Enr2Id),
    courseName: centerCourse2.name,
    amount: 3000000,
    reason: 'Học viên chuyển sang khóa Excel và nhận hoàn tiền khóa Word',
    status: 'issued',
    issuedBy: actorAdmin.name,
    issuedAt: new Date('2026-12-02T03:00:00Z'),
  });

  // GiaSuTinHoc24h Thu:
  //   S04: 900,000 (DEWSKILL_01) + 1,200,000 (DEWSKILL_02) = 2,100,000 VND
  await ledgerService.settlePayment({
    student: student4,
    amount: 900000,
    courseName: dewClass1.name,
    ecosystem: 'dewskill',
    businessLine: 'dewskill_class',
    source: 'dewskill_class',
    sourceRef: 'ps_dew_01_paid',
    idempotencyKey: 'seed:payment:student04:giaSuTinHoc24h01',
    actor: { id: 'sepay', role: 'system' },
    note: 'Thanh toán khóa học GiaSuTinHoc24h 01',
    metadata: { purchaseType: 'dewskill_class', classId: String(dewClass1._id), paymentMethod: 'transfer' },
  });
  await ledgerService.settlePayment({
    student: student4,
    amount: 1200000,
    courseName: dewClass2.name,
    ecosystem: 'dewskill',
    businessLine: 'dewskill_class',
    source: 'dewskill_class',
    sourceRef: 'ps_dew_02_paid',
    idempotencyKey: 'seed:payment:student04:giaSuTinHoc24h02',
    actor: { id: 'sepay', role: 'system' },
    note: 'Thanh toán khóa học GiaSuTinHoc24h 02',
    metadata: { purchaseType: 'dewskill_class', classId: String(dewClass2._id), paymentMethod: 'transfer' },
  });

  // Operational & Material Expenses (Center: 350k + 150k = 500k; GiaSuTinHoc24h: 200k)
  await ledgerService.postEntry({
    idempotencyKey: 'seed:expense:center:ops1',
    type: 'expense',
    amount: 350000,
    branchId: branchOffline._id,
    ecosystem: 'center',
    businessLine: 'other',
    source: 'manual_expense',
    note: 'Chi vận hành phòng máy chi nhánh Trực tiếp tháng 12/2026',
    postedBy: actorAdmin.id,
    postedByRole: 'admin',
  });
  await ledgerService.postEntry({
    idempotencyKey: 'seed:expense:center:materials1',
    type: 'expense',
    amount: 150000,
    branchId: branchOnline._id,
    ecosystem: 'center',
    businessLine: 'other',
    source: 'manual_expense',
    note: 'Chi biên soạn tài liệu giáo trình Trung tâm',
    postedBy: actorAdmin.id,
    postedByRole: 'admin',
  });
  await ledgerService.postEntry({
    idempotencyKey: 'seed:expense:dewskill:infra1',
    type: 'expense',
    amount: 200000,
    ecosystem: 'dewskill',
    businessLine: 'other',
    source: 'manual_expense',
    note: 'Chi phí hạ tầng video/AI hệ sinh thái GiaSuTinHoc24h',
    postedBy: actorAdmin.id,
    postedByRole: 'admin',
  });

  // Voided LedgerEntry (must NEVER appear in posted totals)
  const { entry: toVoidEntry } = await ledgerService.postEntry({
    idempotencyKey: 'seed:expense:voided:demo',
    type: 'expense',
    amount: 999000,
    branchId: branchOnline._id,
    ecosystem: 'center',
    businessLine: 'other',
    source: 'manual_expense',
    note: 'Bút toán nháp bị hủy (kiểm tra loại khỏi tổng chi)',
    postedBy: actorAdmin.id,
    postedByRole: 'admin',
  });
  await LedgerEntry.updateOne({ _id: toVoidEntry._id }, { $set: { status: 'void' } });

  // ── 7. Seed 13 Schedules & Attendance (2026-12) ───────────────────────────
  const scheduleDefs = [
    // TEACHER_01 (150k/buổi): 2 payable (present, late), 1 absent_excused, 1 cancelled, 1 future scheduled
    {
      teacher: teacher1, student: student1, enrId: s1EnrId, course: centerCourse1,
      date: new Date('2026-12-01T09:00:00+07:00'), startTime: '09:00', endTime: '10:30',
      status: 'completed', attendanceStatus: 'present', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Buổi 1: Làm quen Windows & quản lý tệp',
    },
    {
      teacher: teacher1, student: student1, enrId: s1EnrId, course: centerCourse1,
      date: new Date('2026-12-02T09:00:00+07:00'), startTime: '09:00', endTime: '10:30',
      status: 'completed', attendanceStatus: 'late', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Buổi 2: Học viên vào muộn 10 phút, hoàn thành bài thực hành',
    },
    {
      teacher: teacher1, student: student1, enrId: s1EnrId, course: centerCourse1,
      date: new Date('2026-12-02T14:00:00+07:00'), startTime: '14:00', endTime: '15:30',
      status: 'completed', attendanceStatus: 'absent_excused', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: false, countsForTeacherPayroll: false,
      note: 'Học viên xin nghỉ có phép trước buổi học (không tính buổi/không tính lương)',
    },
    {
      teacher: teacher1, student: student1, enrId: s1EnrId, course: centerCourse1,
      date: new Date('2026-12-03T09:00:00+07:00'), startTime: '09:00', endTime: '10:30',
      status: 'cancelled', attendanceStatus: 'none', sessionType: 'regular',
      studentConfirmStatus: 'none', countsForStudent: false, countsForTeacherPayroll: false,
      note: 'Hủy lịch bảo trì mạng (không tính lương)',
    },
    {
      teacher: teacher1, student: student1, enrId: s1EnrId, course: centerCourse1,
      date: new Date('2026-12-10T09:00:00+07:00'), startTime: '09:00', endTime: '10:30',
      status: 'scheduled', attendanceStatus: 'none', sessionType: 'regular',
      studentConfirmStatus: 'none', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Lịch tương lai chưa diễn ra',
    },
    // TEACHER_02 (200k/buổi): 2 payable (present, present), 1 absent_unexcused, 1 future scheduled
    {
      teacher: teacher2, student: student2, enrId: s2Enr1Id, course: centerCourse2,
      date: new Date('2026-12-01T14:00:00+07:00'), startTime: '14:00', endTime: '15:30',
      status: 'completed', attendanceStatus: 'present', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Buổi 1: Styles & định dạng văn bản',
    },
    {
      teacher: teacher2, student: student2, enrId: s2Enr1Id, course: centerCourse2,
      date: new Date('2026-12-02T14:00:00+07:00'), startTime: '14:00', endTime: '15:30',
      status: 'completed', attendanceStatus: 'present', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Buổi 2: Table & Header/Footer',
    },
    {
      teacher: teacher2, student: student2, enrId: s2Enr1Id, course: centerCourse2,
      date: new Date('2026-12-03T14:00:00+07:00'), startTime: '14:00', endTime: '15:30',
      status: 'no_show', attendanceStatus: 'absent_unexcused', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: false,
      note: 'Học viên vắng không phép (status=no_show, không tính lương)',
    },
    {
      teacher: teacher2, student: student2, enrId: s2Enr1Id, course: centerCourse2,
      date: new Date('2026-12-12T14:00:00+07:00'), startTime: '14:00', endTime: '15:30',
      status: 'scheduled', attendanceStatus: 'none', sessionType: 'regular',
      studentConfirmStatus: 'none', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Lịch tương lai chưa diễn ra',
    },
    // TEACHER_03 (250k/buổi): 3 payable (present, makeup, present), 1 future scheduled
    {
      teacher: teacher3, student: student3, enrId: s3Enr1Id, course: centerCourse3,
      date: new Date('2026-12-01T18:00:00+07:00'), startTime: '18:00', endTime: '19:30',
      status: 'completed', attendanceStatus: 'present', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Buổi 1: Công thức Excel cơ bản',
    },
    {
      teacher: teacher3, student: student3, enrId: s3Enr1Id, course: centerCourse3,
      date: new Date('2026-12-02T18:00:00+07:00'), startTime: '18:00', endTime: '19:30',
      status: 'completed', attendanceStatus: 'makeup', sessionType: 'makeup',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Buổi 2 (học bù): Hàm SUMIFS & COUNTIFS',
    },
    {
      teacher: teacher3, student: student3, enrId: s3Enr1Id, course: centerCourse3,
      date: new Date('2026-12-03T18:00:00+07:00'), startTime: '18:00', endTime: '19:30',
      status: 'completed', attendanceStatus: 'present', sessionType: 'regular',
      studentConfirmStatus: 'accepted', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Buổi 3: Hàm VLOOKUP',
    },
    {
      teacher: teacher3, student: student3, enrId: s3Enr1Id, course: centerCourse3,
      date: new Date('2026-12-15T18:00:00+07:00'), startTime: '18:00', endTime: '19:30',
      status: 'scheduled', attendanceStatus: 'none', sessionType: 'regular',
      studentConfirmStatus: 'none', countsForStudent: true, countsForTeacherPayroll: true,
      note: 'Lịch tương lai chưa diễn ra',
    },
  ];

  const createdSchedules = [];
  for (const def of scheduleDefs) {
    const isCompleted = def.status === 'completed';
    const sched = await Schedule.create({
      teacherId: def.teacher._id,
      teacherName: def.teacher.name,
      studentId: def.student._id,
      studentName: def.student.name,
      courseId: def.course._id,
      course: def.course.name,
      enrollmentId: String(def.enrId),
      branchId: def.student.branchId,
      branchCode: def.student.branchCode,
      date: def.date,
      startTime: def.startTime,
      endTime: def.endTime,
      linkHoc: def.student.learningMode === 'ONLINE' ? 'https://meet.google.com/center-class-room' : '',
      status: def.status,
      attendanceStatus: def.attendanceStatus,
      sessionType: def.sessionType,
      studentConfirmStatus: def.studentConfirmStatus,
      countsForStudent: def.countsForStudent,
      countsForTeacherPayroll: def.countsForTeacherPayroll,
      salaryRateSnapshot: isCompleted && def.countsForTeacherPayroll ? def.teacher.baseSalaryPerSession : null,
      attendedBy: def.status !== 'scheduled' && def.status !== 'cancelled' ? String(def.teacher._id) : '',
      attendedByRole: def.status !== 'scheduled' && def.status !== 'cancelled' ? 'teacher' : '',
      attendedAt: def.status !== 'scheduled' && def.status !== 'cancelled' ? def.date : null,
      attendanceMethod: isCompleted ? 'student_confirm' : '',
      cancelledAt: def.status === 'cancelled' ? def.date : null,
      cancelledBy: def.status === 'cancelled' ? actorAdmin.id : '',
      note: def.note,
    });
    createdSchedules.push(sched);

    await ScheduleHistory.create({
      scheduleId: sched._id,
      actorId: String(def.teacher._id),
      actorName: def.teacher.name,
      actorRole: 'teacher',
      action: def.status === 'cancelled' ? 'CANCELLED' : (isCompleted ? 'COMPLETED' : 'CREATED'),
      reason: def.note,
      newValue: { status: def.status, attendanceStatus: def.attendanceStatus, salaryRateSnapshot: sched.salaryRateSnapshot },
      studentName: def.student.name,
      teacherName: def.teacher.name,
      scheduledDate: def.date,
      course: def.course.name,
    });
  }

  // ── 8. Generate, Approve, and Pay Monthly Payroll Statements (2026-12) ────
  const st1 = await payrollService.generatePayrollStatement({ teacherId: teacher1._id, month: '2026-12', actor: actorAdmin, note: 'Bảng lương T12/2026 TEACHER_01' });
  await payrollService.approvePayrollStatement({ statementId: st1._id, actor: actorAdmin, note: 'Duyệt bảng lương T12/2026' });
  await payrollService.payPayrollStatement({ statementId: st1._id, amount: 300000, paymentMethod: 'bank_transfer', note: 'Thanh toán đủ lương T12/2026 TEACHER_01', idempotencyKey: 'seed:pay:t1:2026-12', actor: actorAdmin });

  const st2 = await payrollService.generatePayrollStatement({ teacherId: teacher2._id, month: '2026-12', actor: actorAdmin, note: 'Bảng lương T12/2026 TEACHER_02' });
  await payrollService.approvePayrollStatement({ statementId: st2._id, actor: actorAdmin, note: 'Duyệt bảng lương T12/2026' });
  await payrollService.payPayrollStatement({ statementId: st2._id, amount: 200000, paymentMethod: 'vietqr', note: 'Thanh toán đợt 1 (50%) lương T12/2026 TEACHER_02', idempotencyKey: 'seed:pay:t2:2026-12:p1', actor: actorAdmin });

  const st3 = await payrollService.generatePayrollStatement({ teacherId: teacher3._id, month: '2026-12', actor: actorAdmin, note: 'Bảng lương T12/2026 TEACHER_03' });
  await payrollService.approvePayrollStatement({ statementId: st3._id, actor: actorAdmin, note: 'Đã duyệt chờ giải ngân T12/2026' });

  // Add 1 cancelled legacy Transaction voucher to verify cancelled payout exclusion
  await Transaction.create({
    teacherId: teacher1._id,
    teacherName: teacher1.name,
    teacherPhone: teacher1.phone,
    branchId: branchOnline._id,
    branchCode: branchOnline.code,
    amount: 150000,
    description: 'Phiếu chi nháp bị hủy (không tính vào chi lương)',
    month: '2026-12',
    status: 'cancelled',
    paymentMethod: 'bank_transfer',
    idempotencyKey: 'seed:tx:cancelled:demo',
  });

  // ── 9. Messages (DM + GiaSuTinHoc24h Group) & Notifications ─────────────────────
  const dmPairs = [
    {
      sender: { id: String(student1._id), name: student1.name, role: 'student' },
      receiver: { id: String(teacher1._id), name: teacher1.name, role: 'teacher' },
      text: 'Thầy An ơi, em đã xem tài liệu buổi 1 và làm bài tập rồi ạ.',
    },
    {
      sender: { id: String(teacher1._id), name: teacher1.name, role: 'teacher' },
      receiver: { id: String(student1._id), name: student1.name, role: 'student' },
      text: 'Tốt lắm em, buổi tới 09:00 mình luyện tiếp định dạng Word nhé.',
    },
    {
      sender: { id: String(student2._id), name: student2.name, role: 'student' },
      receiver: { id: String(teacher2._id), name: teacher2.name, role: 'teacher' },
      text: 'Cô Bình kiểm tra giúp em phần Mail Merge ạ.',
    },
    {
      sender: { id: String(student3._id), name: student3.name, role: 'student' },
      receiver: { id: String(teacher3._id), name: teacher3.name, role: 'teacher' },
      text: 'Thầy Cường ơi buổi bù hôm qua em đã nắm được hàm SUMIFS rồi ạ.',
    },
    {
      sender: { id: String(staffOnline._id), name: staffOnline.name, role: 'staff' },
      receiver: { id: String(student1._id), name: student1.name, role: 'student' },
      text: 'Chào Phạm Minh Khôi, trung tâm đã xác nhận học phí khóa CENTER_01 của bạn.',
    },
    {
      sender: { id: String(student4._id), name: student4.name, role: 'student' },
      receiver: { id: String(supportStaff._id), name: supportStaff.name, role: 'staff' },
      text: 'Chào bộ phận Hỗ trợ GiaSuTinHoc24h, em muốn hỏi cách mở thêm khóa Excel GiaSuTinHoc24h.',
    },
    {
      sender: { id: String(highAdmin._id), name: highAdmin.name, role: 'admin' },
      receiver: { id: String(teacher1._id), name: teacher1.name, role: 'teacher' },
      text: 'Bảng lương tháng 12/2026 của thầy An đã được duyệt và thanh toán.',
    },
    {
      sender: { id: String(staffOnline._id), name: staffOnline.name, role: 'staff' },
      receiver: { id: String(teacher2._id), name: teacher2.name, role: 'teacher' },
      text: 'Cô Bình lưu ý lịch dạy lớp CENTER_02 tuần tới nhé.',
    },
  ];

  for (const m of dmPairs) {
    const cid = buildConversationId(m.sender.role, m.sender.id, m.receiver.role, m.receiver.id);
    await Message.create({
      conversationId: cid,
      senderId: m.sender.id,
      senderName: m.sender.name,
      senderRole: m.sender.role,
      receiverId: m.receiver.id,
      receiverName: m.receiver.name,
      receiverRole: m.receiver.role,
      content: m.text,
      messageType: 'text',
      isRead: false,
    });
  }

  const dewGroup = await Group.create({
    name: 'Lớp GiaSuTinHoc24h 01 — Tin học cơ bản',
    groupType: 'dewskill_class',
    dewskillClassId: dewClass1._id,
    dewskillClassName: dewClass1.name,
    participants: [
      { userId: String(supportStaff._id), name: supportStaff.name, role: 'staff' },
      { userId: String(teacher1._id), name: teacher1.name, role: 'teacher' },
      { userId: String(student4._id), name: student4.name, role: 'student' },
    ],
    createdBy: { userId: String(supportStaff._id), name: supportStaff.name },
    lastMessage: {
      content: 'Chào mừng học viên GiaSuTinHoc24h đến với lớp Tin học cơ bản!',
      senderName: supportStaff.name,
      sentAt: new Date(),
    },
  });
  await Message.create({
    conversationId: `group_${dewGroup._id}`,
    senderId: String(supportStaff._id),
    senderName: supportStaff.name,
    senderRole: 'staff',
    receiverId: String(dewGroup._id),
    receiverName: dewGroup.name,
    receiverRole: 'group',
    groupId: dewGroup._id,
    isGroup: true,
    content: 'Chào mừng học viên GiaSuTinHoc24h đến với lớp Tin học cơ bản!',
    messageType: 'text',
    isRead: false,
  });

  await Notification.create([
    {
      type: 'FINANCE',
      title: 'Thanh toán lương tháng 12/2026',
      content: 'Bảng lương tháng 12/2026 (300.000đ) đã được thanh toán đủ.',
      receivers: [String(teacher1._id)],
      path: '/teacher/finance',
    },
    {
      type: 'COURSE',
      title: 'Kích hoạt khóa học GiaSuTinHoc24h',
      content: 'Bạn đã mở khóa thành công DEWSKILL_01 và DEWSKILL_02.',
      receivers: [String(student4._id)],
      path: '/student/daily-practice',
    },
    {
      type: 'SCHEDULE',
      title: 'Nhắc lịch học sắp tới',
      content: 'Bạn có lịch học CENTER_01 ngày 10/12/2026 lúc 09:00.',
      receivers: [String(student1._id)],
      path: '/student/schedule',
    },
  ]);

  // ── 10. Verify post-seed counts & financials ──────────────────────────────
  const postSeedCounts = {};
  for (const col of (await db.listCollections().toArray()).sort((a, b) => a.name.localeCompare(b.name))) {
    const cnt = await db.collection(col.name).countDocuments();
    if (cnt > 0) postSeedCounts[col.name] = cnt;
  }

  const [revCenter, revDew, revAll] = await Promise.all([
    ledgerService.sumFinancialRevenue({ ecosystem: 'center' }),
    ledgerService.sumFinancialRevenue({ ecosystem: 'dewskill' }),
    ledgerService.sumFinancialRevenue({ ecosystem: 'all' }),
  ]);

  const cards = await Promise.all([
    ledgerService.getStudentFinanceCard(student1._id),
    ledgerService.getStudentFinanceCard(student2._id),
    ledgerService.getStudentFinanceCard(student3._id),
  ]);

  return {
    tenantId: String(tenant._id),
    branches: {
      online: { id: String(branchOnline._id), code: branchOnline.code, name: branchOnline.name },
      offline: { id: String(branchOffline._id), code: branchOffline.code, name: branchOffline.name },
    },
    teachers: [
      { code: 'TEACHER_01', id: String(teacher1._id), name: teacher1.name, phone: teacher1.phone, rate: teacher1.baseSalaryPerSession },
      { code: 'TEACHER_02', id: String(teacher2._id), name: teacher2.name, phone: teacher2.phone, rate: teacher2.baseSalaryPerSession },
      { code: 'TEACHER_03', id: String(teacher3._id), name: teacher3.name, phone: teacher3.phone, rate: teacher3.baseSalaryPerSession },
    ],
    students: [
      { code: 'STUDENT_01', id: String(student1._id), name: student1.name, phone: student1.phone, accountType: 'center', freePortal: false },
      { code: 'STUDENT_02', id: String(student2._id), name: student2.name, phone: student2.phone, accountType: 'center', freePortal: false },
      { code: 'STUDENT_03', id: String(student3._id), name: student3.name, phone: student3.phone, accountType: 'center', freePortal: false },
      { code: 'STUDENT_04', id: String(student4._id), name: student4.name, phone: student4.phone, accountType: 'dewskill', freePortal: true, freeUnlocked: true },
      { code: 'STUDENT_05', id: String(student5._id), name: student5.name, phone: student5.phone, accountType: 'dewskill', freePortal: true, freeUnlocked: false },
    ],
    dewskillClasses: [
      { code: 'DEWSKILL_01', id: String(dewClass1._id), name: dewClass1.name, price: dewClass1.price, topicId: String(dpTopic1._id) },
      { code: 'DEWSKILL_02', id: String(dewClass2._id), name: dewClass2.name, price: dewClass2.price, topicId: String(dpTopic2._id) },
      { code: 'DEWSKILL_03', id: String(dewClass3._id), name: dewClass3.name, price: dewClass3.price, topicId: String(dpTopic3._id) },
    ],
    centerCourses: [
      { code: 'CENTER_01', id: String(centerCourse1._id), name: centerCourse1.name, price: centerCourse1.price },
      { code: 'CENTER_02', id: String(centerCourse2._id), name: centerCourse2.name, price: centerCourse2.price },
      { code: 'CENTER_03', id: String(centerCourse3._id), name: centerCourse3.name, price: centerCourse3.price },
    ],
    groupId: String(dewGroup._id),
    postSeedCounts,
    financialCheck: {
      center: revCenter,
      dewskill: revDew,
      all: revAll,
      studentCards: cards.map((c) => ({
        studentId: c.studentId,
        studentName: c.studentName,
        activeCourseValue: c.activeCourseValue,
        paidCashIn: c.paidCashIn,
        outstanding: c.outstanding,
        ledgerPayments: c.ledgerPayments,
        refundedCashOut: c.refundedCashOut,
      })),
    },
  };
}

async function main() {
  const { env, uri } = assertSafeDevEnvironment();
  console.log(`[RESET&SEED] Safe dev environment verified: NODE_ENV=${env}`);

  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  console.log(`[RESET&SEED] Connected to ${db.databaseName}`);

  const preBackupManifest = await backupDatabase(db);
  console.log(`[PHASE 1 BACKUP] Backed up ${preBackupManifest.nonEmptyCount} non-empty collections to ${BACKUP_DIR}`);

  const resetReport = await resetTestCollections(db);
  console.log(`[PHASE 2 RESET] Preserved admin/staff: ${resetReport.remainingAdminStaff.length}, SystemSettings main=${resetReport.sysSettingsOk}`);

  // Verify zero orphan records after reset (on schedules, payrolls, accesses)
  const orphanChecks = {
    schedules: await Schedule.countDocuments(),
    payrolls: await TeacherPayrollStatement.countDocuments(),
    giaSuTinHoc24hAccesses: await StudentGiaSuTinHoc24hClassAccess.countDocuments(),
    messages: await Message.countDocuments(),
    ledgerEntries: await LedgerEntry.countDocuments(),
  };

  const seedSummary = await seedDataset(db);
  const fullReport = {
    executedAt: new Date().toISOString(),
    environment: env,
    backupDir: BACKUP_DIR,
    preResetManifest: preBackupManifest,
    resetReport,
    postResetOrphanCheck: orphanChecks,
    seedSummary,
  };

  fs.writeFileSync(path.join(BACKUP_DIR, 'seed_summary.json'), JSON.stringify(fullReport, null, 2), 'utf8');
  console.log('[PHASE 3-8 SEED] Completed successfully!');
  console.log(JSON.stringify({
    students: seedSummary.students.length,
    teachers: seedSummary.teachers.length,
    centerRevenue: seedSummary.financialCheck.center,
    giaSuTinHoc24hRevenue: seedSummary.financialCheck.dewskill,
    allRevenue: seedSummary.financialCheck.all,
    studentCards: seedSummary.financialCheck.studentCards,
  }, null, 2));

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('[RESET&SEED] FAILED:', err);
  try { await mongoose.disconnect(); } catch { /* ignore */ }
  process.exit(1);
});
