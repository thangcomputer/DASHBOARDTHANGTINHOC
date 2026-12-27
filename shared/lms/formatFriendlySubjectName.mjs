/**
 * Chuyển đổi mã/slug môn học ngắn (vd: "Excel-1-1", "Word-1-1", "Powerpoint-1-1")
 * sang tên hiển thị thân thiện cho học viên mà không thay đổi ID/dữ liệu gốc.
 */
export function formatFriendlySubjectName(rawName) {
  const clean = String(rawName || '').trim();
  if (!clean) return '';
  if (/^word[-_\s]?1[-_\s]?1$/i.test(clean)) return 'Microsoft Word';
  if (/^excel[-_\s]?1[-_\s]?1$/i.test(clean)) return 'Microsoft Excel';
  if (/^power\s*point[-_\s]?1[-_\s]?1$/i.test(clean)) return 'Microsoft PowerPoint';
  return clean.replace(/[-_\s]+1[-_\s]+1$/i, '').trim();
}
