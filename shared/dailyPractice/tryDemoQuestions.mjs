/**
 * 3 câu hỏi cực dễ (30s) dùng thử ngay trước khi đăng ký tài khoản GiaSuTinHoc24h.
 * Học viên trả lời xong sẽ có tối đa +15 XP chờ lưu khi tạo tài khoản mới.
 */

export const TRY_DEMO_XP_PER_QUESTION = 5;
export const TRY_DEMO_MAX_XP = 15;
export const TRY_DEMO_PENDING_XP_KEY = 'dewskill_demo_pending_xp';

export const TRY_DEMO_QUESTIONS = [
  {
    id: 'word_save',
    category: 'Microsoft Word',
    prompt: 'Phím tắt nào giúp bạn LƯU nhanh tài liệu đang soạn thảo trong Word, Excel, PowerPoint?',
    options: [
      'Ctrl + S',
      'Ctrl + P',
      'Ctrl + C',
      'Ctrl + Z',
    ],
    correctIndex: 0,
    explanation: 'Ctrl + S (Save) giúp lưu bài làm ngay lập tức để không bao giờ lo mất dữ liệu.',
  },
  {
    id: 'excel_sum',
    category: 'Microsoft Excel',
    prompt: 'Trong Excel, công thức nào dùng để tính TỔNG giá trị từ ô A1 đến ô A5?',
    options: [
      '=AVERAGE(A1:A5)',
      '=SUM(A1:A5)',
      '=MAX(A1:A5)',
      '=COUNT(A1:A5)',
    ],
    correctIndex: 1,
    explanation: 'Hàm =SUM(A1:A5) cộng toàn bộ giá trị từ ô A1 tới ô A5 chỉ trong 1 giây.',
  },
  {
    id: 'ppt_start',
    category: 'PowerPoint',
    prompt: 'Để BẮT ĐẦU trình chiếu toàn màn hình từ slide đầu tiên trong PowerPoint, bạn nhấn phím nào?',
    options: [
      'Esc',
      'Tab',
      'F5',
      'Backspace',
    ],
    correctIndex: 2,
    explanation: 'Nhấn F5 để bật chế độ trình chiếu từ đầu, còn Shift + F5 sẽ chiếu từ slide hiện tại.',
  },
];

/**
 * Chấm một câu hỏi demo và trả về phản hồi + số XP nhận được.
 */
export function evaluateTryDemoAnswer(questionId = '', selectedIndex = -1) {
  const q = TRY_DEMO_QUESTIONS.find((item) => item.id === String(questionId || '').trim());
  if (!q) {
    return {
      found: false,
      correct: false,
      xpEarned: 0,
      correctIndex: -1,
      explanation: '',
    };
  }
  const picked = Number(selectedIndex);
  const correct = Number.isInteger(picked) && picked === q.correctIndex;
  return {
    found: true,
    correct,
    xpEarned: correct ? TRY_DEMO_XP_PER_QUESTION : 0,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  };
}

/**
 * Tổng kết kết quả sau khi hoàn thành 3 câu hỏi thử 30s.
 */
export function summarizeTryDemoSession(results = []) {
  const safeResults = Array.isArray(results) ? results : [];
  const total = TRY_DEMO_QUESTIONS.length;
  const correctCount = safeResults.filter((r) => Boolean(r && r.correct)).length;
  const rawXp = safeResults.reduce((sum, r) => sum + (Number(r?.xpEarned) || 0), 0);
  const earnedXp = Math.max(TRY_DEMO_XP_PER_QUESTION, Math.min(TRY_DEMO_MAX_XP, rawXp || TRY_DEMO_XP_PER_QUESTION));

  const badgeLabel = correctCount === total
    ? 'Xuất sắc · 3/3 câu chuẩn!'
    : correctCount >= 2
      ? `Làm tốt lắm · ${correctCount}/${total} câu đúng`
      : 'Khởi động thành công!';

  const encouragement = correctCount === total
    ? 'Bạn có năng khiếu tin học văn phòng rất tốt! Tạo tài khoản để lưu ngay XP đầu tiên.'
    : 'Tuyệt vời! Chỉ 5–10 phút mỗi ngày với GiaSuTinHoc24h, bạn sẽ nắm chắc toàn bộ mẹo văn phòng.';

  return {
    total,
    correctCount,
    earnedXp,
    badgeLabel,
    encouragement,
  };
}
