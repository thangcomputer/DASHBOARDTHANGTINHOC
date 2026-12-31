/**
 * Chuẩn hóa ký hiệu LaTeX lỗi (ví dụ `$\rightarrow$`, `\rightarrow`, `$\ge$`, ...)
 * thành ký tự Unicode chuẩn (`→`, `≥`, ...) cho cả Web App và Mobile App.
 * Giữ nguyên tuyệt đối tham chiếu ô Excel (`$A$1:$C$10`), giá tiền (`$100`),
 * và đường dẫn Windows (`C:\tools\excel`).
 */

const LATEX_SYMBOL_MAP = {
  longleftrightarrow: '↔',
  Longleftrightarrow: '⇔',
  longrightarrow: '→',
  longleftarrow: '←',
  Longrightarrow: '⇒',
  Longleftarrow: '⇐',
  leftrightarrow: '↔',
  Leftrightarrow: '⇔',
  rightleftarrows: '⇄',
  leftrightarrows: '⇆',
  updownarrow: '↕',
  Updownarrow: '⇕',
  rightarrow: '→',
  Rightarrow: '⇒',
  leftarrow: '←',
  Leftarrow: '⇐',
  uparrow: '↑',
  Uparrow: '⇑',
  downarrow: '↓',
  Downarrow: '⇓',
  implies: '⇒',
  impliedby: '⇐',
  iff: '⇔',
  mapsto: '↦',
  nearrow: '↗',
  searrow: '↘',
  swarrow: '↙',
  nwarrow: '↖',
  geq: '≥',
  ge: '≥',
  leq: '≤',
  le: '≤',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  times: '×',
  div: '÷',
  pm: '±',
  mp: '∓',
  cdot: '·',
  bullet: '•',
  circ: '°',
  degree: '°',
  infty: '∞',
  checkmark: '✓',
  ldots: '…',
  dots: '…',
  cdots: '⋯',
  triangle: '△',
  star: '★',
};

const LATEX_COMMAND_KEYS = Object.keys(LATEX_SYMBOL_MAP)
  .sort((a, b) => b.length - a.length);

const BARE_LATEX_RE = new RegExp(`\\\\(${LATEX_COMMAND_KEYS.join('|')})(?![a-zA-Z])`, 'g');
const MATH_LATEX_RE = new RegExp(`\\\\(to|${LATEX_COMMAND_KEYS.join('|')})(?![a-zA-Z])`, 'g');

// Chỉ khớp khối `$...$` thật sự chứa lệnh LaTeX backslash (`\rightarrow`, `\to`, `\ge`, ...)
// hoặc `^\circ`, tránh đụng `$A$1:$C$10` hoặc giá tiền `$100 - $200`.
const INLINE_MATH_SPAN_RE = /\$\s*([^$\n]*\\[a-zA-Z]+[^$\n]*|\^\s*\\?circ|\^\s*2|\^\s*3)\s*\$/g;

// Khối `\( ... \)` của LaTeX inline
const PAREN_MATH_SPAN_RE = /\\\(\s*([^)\n]*\\[a-zA-Z]+[^)\n]*)\s*\\\)/g;

/**
 * Thay lệnh LaTeX bên trong một đoạn math đã xác nhận.
 * @param {string} inner
 * @returns {string}
 */
function replaceMathInner(inner) {
  let out = String(inner || '')
    .replace(/\^\s*\\?circ/g, '°')
    .replace(/\^\s*2\b/g, '²')
    .replace(/\^\s*3\b/g, '³')
    .replace(MATH_LATEX_RE, (_, cmd) => (cmd === 'to' ? '→' : (LATEX_SYMBOL_MAP[cmd] || `\\${cmd}`)))
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\,/g, ' ')
    .replace(/\\;/g, ' ')
    .replace(/\\quad/g, ' ')
    .replace(/\{([^{}]*)\}/g, '$1')
    .trim();
  return out;
}

/**
 * Chuẩn hóa chuỗi văn bản từ AI để loại bỏ mã LaTeX/HTML thừa khi hiển thị.
 * @param {string} [input]
 * @returns {string}
 */
export function normalizeAiSymbols(input = '') {
  if (input === null || input === undefined) return '';
  let text = String(input);
  if (!text) return '';

  // Đổi thẻ <br> / <br/> do AI sinh ra trong bảng hoặc câu trả lời thành xuống dòng.
  if (/<br\s*\/?>/i.test(text)) {
    text = text.replace(/<br\s*\/?>/gi, '\n');
  }

  // Nhanh chóng bỏ qua nếu không có dấu backslash hoặc ký hiệu LaTeX.
  if (!text.includes('\\') && !text.includes('$')) {
    return text;
  }

  // 1. Chuyển khối `\(...\)` thành ký tự Unicode.
  text = text.replace(PAREN_MATH_SPAN_RE, (_, inner) => replaceMathInner(inner));

  // 2. Chuyển khối `$ ... $` có chứa lệnh LaTeX (ví dụ `$\rightarrow$`, `$ \ge $`, `$A \to B$`).
  text = text.replace(INLINE_MATH_SPAN_RE, (_, inner) => replaceMathInner(inner));

  // 3. Chuyển các lệnh LaTeX trần (ví dụ `\rightarrow`, `\ge`, `\times`) không đụng `\to` trong đường dẫn Windows.
  text = text.replace(BARE_LATEX_RE, (_, cmd) => LATEX_SYMBOL_MAP[cmd] || `\\${cmd}`);

  // 4. Thu gọn khoảng trắng kép dư quanh mũi tên mà không làm hỏng thụt đầu dòng hay cột bảng.
  text = text.replace(/([^\n\s|])[ \t]{2,}([→←↔⇒⇐⇔])/g, '$1 $2');
  text = text.replace(/([→←↔⇒⇐⇔])[ \t]{2,}([^\n\s|])/g, '$1 $2');

  return text;
}
