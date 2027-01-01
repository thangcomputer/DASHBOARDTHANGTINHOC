'use strict';

const GiaSuTinHoc24hClass = require('../models/GiaSuTinHoc24hClass');
const SystemSettings = require('../models/SystemSettings');

const SGK_COURSES = [
  {
    name: 'Tin học Lớp 4 – Kết nối tri thức',
    slug: 'tin-hoc-lop-4-kntt',
    code: 'KNTT-L4',
    tier: 'cap-1',
    grade: 4,
    track: 'general',
    chapters: [
      ['Máy tính và em', ['Máy tính có ích trong đời sống', 'Các thành phần của máy tính', 'An toàn và giữ gìn sức khỏe']],
      ['Soạn thảo văn bản', ['Làm quen Microsoft Word', 'Chỉnh sửa và định dạng văn bản', 'Chèn hình ảnh và trình bày trang']],
      ['Trình chiếu', ['Tạo bài trình chiếu', 'Hiệu ứng và sắp xếp slide', 'Thuyết trình và lưu bài']],
      ['Lập trình Scratch', ['Kịch bản và nhân vật', 'Câu lệnh lặp', 'Làm dự án hoạt hình']],
    ],
  },
  {
    name: 'Tin học Lớp 5 – Kết nối tri thức',
    slug: 'tin-hoc-lop-5-kntt',
    code: 'KNTT-L5',
    tier: 'cap-1',
    grade: 5,
    track: 'general',
    chapters: [
      ['Tìm và quản lý thông tin', ['Tìm kiếm thông tin trên Internet', 'Lưu trữ và sắp xếp dữ liệu', 'Kiểm tra độ tin cậy']],
      ['An toàn số', ['Bản quyền số', 'Thông tin cá nhân', 'Phòng tránh mối nguy trực tuyến']],
      ['Văn bản nâng cao', ['Sơ đồ tư duy', 'Trình bày tài liệu nhiều trang', 'Làm báo tường số']],
      ['Lập trình Scratch', ['Biến và biểu thức', 'Điều kiện trong chương trình', 'Dự án game mini']],
    ],
  },
  {
    name: 'Tin học Lớp 6 – Kết nối tri thức',
    slug: 'tin-hoc-lop-6-kntt',
    code: 'KNTT-L6',
    tier: 'cap-2',
    grade: 6,
    track: 'general',
    chapters: [
      ['Máy tính và mạng', ['Thông tin trong máy tính', 'Hệ thống mạng máy tính', 'Internet và dịch vụ trực tuyến']],
      ['Soạn thảo văn bản', ['Định dạng đoạn và trang', 'Chèn bảng và hình ảnh', 'Trình bày văn bản khoa học', 'Hợp tác chỉnh sửa tài liệu']],
      ['Sơ đồ tư duy', ['Tạo sơ đồ tư duy', 'Tổ chức ý tưởng', 'Trình bày dự án']],
      ['Thuật toán và lập trình', ['Dãy lệnh tuần tự', 'Cấu trúc điều kiện', 'Cấu trúc lặp', 'Lập trình Scratch theo bài toán']],
    ],
  },
  {
    name: 'Tin học Lớp 7 – Kết nối tri thức',
    slug: 'tin-hoc-lop-7-kntt',
    code: 'KNTT-L7',
    tier: 'cap-2',
    grade: 7,
    track: 'general',
    chapters: [
      ['Mạng xã hội và ứng xử số', ['Mạng xã hội an toàn', 'Ứng xử văn minh', 'Quyền riêng tư']],
      ['Bảng tính Excel', ['Nhập dữ liệu và định dạng', 'Công thức cơ bản', 'Hàm SUM, AVERAGE, MAX, MIN', 'Sắp xếp và lọc dữ liệu']],
      ['Trình bày dữ liệu', ['Biểu đồ', 'Báo cáo bằng bảng tính', 'Phân tích dữ liệu đơn giản']],
      ['Dự án Tin học', ['Xác định vấn đề', 'Thiết kế giải pháp', 'Trình bày và đánh giá dự án']],
    ],
  },
  {
    name: 'Tin học Lớp 8 – Kết nối tri thức',
    slug: 'tin-hoc-lop-8-kntt',
    code: 'KNTT-L8',
    tier: 'cap-2',
    grade: 8,
    track: 'general',
    chapters: [
      ['Pháp luật và đạo đức số', ['Quyền và trách nhiệm công dân số', 'Vấn đề pháp lý trực tuyến', 'Phòng chống lừa đảo']],
      ['Bảng tính nâng cao', ['Hàm IF và xác thực dữ liệu', 'Lọc nâng cao', 'Biểu đồ và báo cáo']],
      ['Cấu trúc điều khiển', ['Câu lệnh điều kiện', 'Câu lệnh lặp', 'Chia bài toán thành mô-đun']],
      ['Lập trình Scratch/Python', ['Biến và danh sách', 'Xử lý dữ liệu', 'Dự án lập trình có điều kiện']],
    ],
  },
  {
    name: 'Tin học Lớp 9 – Kết nối tri thức',
    slug: 'tin-hoc-lop-9-kntt',
    code: 'KNTT-L9',
    tier: 'cap-2',
    grade: 9,
    track: 'general',
    chapters: [
      ['Phần mềm mô phỏng', ['Nhận diện mô phỏng', 'Thực nghiệm ảo', 'Đánh giá kết quả mô phỏng']],
      ['Bảng tính và dữ liệu', ['Hàm xác thực dữ liệu', 'Lọc và thống kê', 'Trực quan hóa dữ liệu']],
      ['Đa phương tiện', ['Sản xuất video ngắn', 'Biên tập âm thanh và hình ảnh', 'Chia sẻ sản phẩm số']],
      ['Giải quyết vấn đề', ['Phân tích bài toán', 'Thiết kế và kiểm thử giải pháp', 'Trình bày dự án thực tế']],
    ],
  },
  {
    name: 'Tin học Lớp 10 – Kết nối tri thức',
    slug: 'tin-hoc-lop-10-kntt',
    code: 'KNTT-L10',
    tier: 'cap-3',
    grade: 10,
    track: 'general',
    chapters: [
      ['Máy tính và dữ liệu', ['Thông tin và biểu diễn dữ liệu', 'Hệ nhị phân', 'Đơn vị dữ liệu']],
      ['Mạng và Internet', ['Nguyên lý mạng máy tính', 'Tìm kiếm và đánh giá thông tin', 'An toàn thông tin']],
      ['Thiết kế đồ họa vector', ['Hệ tọa độ và đối tượng', 'Đường nét và màu sắc', 'Tạo poster/vector']],
      ['Lập trình Python', ['Biến và kiểu dữ liệu', 'Câu lệnh nhập xuất', 'Câu lệnh rẽ nhánh', 'Vòng lặp']],
    ],
  },
  {
    name: 'Tin học Lớp 11 – Tin học ứng dụng',
    slug: 'tin-hoc-lop-11-ict-kntt',
    code: 'KNTT-L11-ICT',
    tier: 'cap-3',
    grade: 11,
    track: 'ict',
    chapters: [
      ['Hệ điều hành', ['Vai trò hệ điều hành', 'Quản lý tệp và tiến trình', 'Phân quyền và bảo mật']],
      ['Cơ sở dữ liệu quan hệ', ['Khái niệm bảng và khóa', 'Thiết kế mô hình quan hệ', 'Access và SQL cơ bản', 'Truy vấn dữ liệu']],
      ['Đa phương tiện', ['Chuẩn bị tài liệu đa phương tiện', 'Biên tập ảnh và video', 'Đóng gói sản phẩm số']],
      ['Dự án ứng dụng', ['Phân tích yêu cầu', 'Xây dựng cơ sở dữ liệu', 'Tạo báo cáo và trình bày']],
    ],
  },
  {
    name: 'Tin học Lớp 11 – Khoa học máy tính',
    slug: 'tin-hoc-lop-11-cs-kntt',
    code: 'KNTT-L11-CS',
    tier: 'cap-3',
    grade: 11,
    track: 'cs',
    chapters: [
      ['Tư duy thuật toán', ['Phân tích bài toán', 'Lập sơ đồ và ngôn ngữ mô tả', 'Độ phức tạp cơ bản']],
      ['Cấu trúc dữ liệu', ['Mảng một chiều', 'Chuỗi và danh sách', 'Ngăn xếp và hàng đợi']],
      ['Tìm kiếm và sắp xếp', ['Tìm kiếm tuyến tính', 'Tìm kiếm nhị phân', 'Sắp xếp chèn và chọn', 'Sắp xếp trộn']],
      ['Dự án thuật toán', ['Thiết kế thuật toán', 'Kiểm thử và đánh giá', 'Trình bày giải pháp']],
    ],
  },
  {
    name: 'Tin học Lớp 12 – Tin học ứng dụng',
    slug: 'tin-hoc-lop-12-ict-kntt',
    code: 'KNTT-L12-ICT',
    tier: 'cap-3',
    grade: 12,
    track: 'ict',
    chapters: [
      ['Trí tuệ nhân tạo', ['Khái niệm AI và ứng dụng', 'Học máy cơ bản', 'AI có trách nhiệm']],
      ['Mạng máy tính', ['Mô hình mạng và giao thức', 'An ninh mạng', 'Dịch vụ Internet']],
      ['Thiết kế trang web', ['HTML và cấu trúc trang', 'CSS và bố cục', 'Thiết kế web đáp ứng']],
      ['Ôn thi Tốt nghiệp THPT', ['Cấu trúc đề thi', 'Câu hỏi lý thuyết', 'Câu hỏi thực hành', 'Luyện đề tổng hợp']],
    ],
  },
  {
    name: 'Tin học Lớp 12 – Khoa học máy tính',
    slug: 'tin-hoc-lop-12-cs-kntt',
    code: 'KNTT-L12-CS',
    tier: 'cap-3',
    grade: 12,
    track: 'cs',
    chapters: [
      ['Trí tuệ nhân tạo', ['AI trong khoa học máy tính', 'Mô hình học máy', 'Ứng dụng có kiểm soát']],
      ['Mạng và giao thức', ['Kết nối mạng', 'Giao thức truyền dữ liệu', 'Bảo mật mạng']],
      ['Lập trình web', ['HTML/CSS chuyên sâu', 'Kiến trúc trang web', 'Kết hợp dữ liệu và giao diện']],
      ['Ôn thi hướng CS', ['Câu hỏi thuật toán', 'Câu hỏi dữ liệu', 'Câu hỏi mạng và AI', 'Luyện đề THPT']],
    ],
  },
];

function lessonId(courseSlug, chapterIndex, lessonIndex) {
  return `${courseSlug}-c${chapterIndex + 1}-l${lessonIndex + 1}`;
}

function buildStudentCourse(course) {
  const chapters = course.chapters.map(([chapterTitle, lessons], chapterIndex) => ({
    id: `${course.slug}-chapter-${chapterIndex + 1}`,
    title: chapterTitle,
    lessons: lessons.map((title, lessonIndex) => ({
      id: lessonId(course.slug, chapterIndex, lessonIndex),
      title,
      description: `Nội dung theo SGK Kết nối tri thức: ${title}.`,
      videoUrl: '',
      duration: 0,
      isActive: true,
    })),
  }));
  const lessonCount = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
  return {
    id: course.slug,
    courseId: course.slug,
    title: course.name,
    name: course.name,
    desc: `Khóa học ${course.name} theo SGK Kết nối tri thức, có ${chapters.length} chương và ${lessonCount} bài học. Video sẽ được cập nhật sau khi quay.`,
    shortDescription: course.shortDescription || '',
    chapters,
    isActive: true,
  };
}

async function seedSgkCourses(actorLabel) {
  let catalogCreated = 0;
  let catalogUpdated = 0;

  for (const course of SGK_COURSES) {
    const existing = await GiaSuTinHoc24hClass.findOne({ slug: course.slug });
    const payload = {
      name: course.name,
      slug: course.slug,
      code: course.code,
      tier: course.tier,
      grade: course.grade,
      track: course.track,
      curriculumSource: 'KNTT_GDPT2018',
      badge: course.track === 'ict' ? 'ICT · KNTT' : course.track === 'cs' ? 'CS · KNTT' : 'SGK KNTT',
      description: buildStudentCourse(course).desc,
      shortDescription: course.chapters.map((chapter) => chapter[0]).join(' · '),
      updatedBy: actorLabel || '',
    };
    if (existing) {
      await GiaSuTinHoc24hClass.updateOne({ _id: existing._id }, { $set: payload });
      catalogUpdated += 1;
    } else {
      await GiaSuTinHoc24hClass.create({
        ...payload,
        visibilityMode: 'hidden',
        isActive: true,
        createdBy: actorLabel || '',
      });
      catalogCreated += 1;
    }
  }

  const settings = await SystemSettings.findOne({ _key: 'main' });
  const raw = settings?.studentTrainingRawData && typeof settings.studentTrainingRawData === 'object'
    ? settings.studentTrainingRawData
    : { videos: [], guides: [], files: [], softwareLinks: [] };
  const currentVideos = Array.isArray(raw.videos) ? [...raw.videos] : [];
  let contentCreated = 0;
  let contentUpdated = 0;

  for (const course of SGK_COURSES) {
    const seed = buildStudentCourse(course);
    const index = currentVideos.findIndex((item) =>
      String(item.id || item._id || '') === course.slug
      || String(item.courseId || '') === course.slug
      || String(item.title || '').trim() === course.name
    );
    if (index >= 0) {
      const existing = currentVideos[index];
      const keepChapters = Array.isArray(existing.chapters) && existing.chapters.length > 0
        ? existing.chapters
        : seed.chapters;
      currentVideos[index] = {
        ...existing,
        ...seed,
        id: String(existing.id || existing._id || course.slug),
        courseId: String(existing.courseId || course.slug),
        chapters: keepChapters,
      };
      contentUpdated += 1;
    } else {
      currentVideos.push(seed);
      contentCreated += 1;
    }
  }

  const nextRaw = { ...raw, videos: currentVideos };
  if (settings) {
    await SystemSettings.updateOne({ _key: 'main' }, { $set: { studentTrainingRawData: nextRaw } });
  } else {
    await SystemSettings.create({ _key: 'main', studentTrainingRawData: nextRaw });
  }

  return {
    catalogCreated,
    catalogUpdated,
    contentCreated,
    contentUpdated,
    totalCourses: SGK_COURSES.length,
  };
}

module.exports = { SGK_COURSES, buildStudentCourse, seedSgkCourses };
