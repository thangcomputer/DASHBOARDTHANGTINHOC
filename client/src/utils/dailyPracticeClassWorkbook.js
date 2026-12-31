const FORMAT_VERSION = 'dewskill-class-curriculum-v1';

const ANSWER_KEYS = [
  'options',
  'correctIndex',
  'answerBool',
  'items',
  'pairs',
  'text',
  'distractors',
  'groups',
  'app',
  'tabs',
  'correctTabId',
  'correctCommandId',
  'xpReward',
];

const SHEET_COLUMNS = {
  topics: [
    { key: 'topicKey', header: 'Mã chủ đề', aliases: ['topickey'] },
    { key: 'topicName', header: 'Tên chủ đề', aliases: ['topicname', 'name'] },
    { key: 'description', header: 'Mô tả', aliases: ['description'] },
    { key: 'icon', header: 'Biểu tượng', aliases: ['icon'] },
    { key: 'color', header: 'Màu', aliases: ['color'] },
    { key: 'sortOrder', header: 'Thứ tự', aliases: ['sortorder'] },
    { key: 'active', header: 'Đang hiển thị', aliases: ['active'] },
    { key: 'requireSubscription', header: 'Yêu cầu gói', aliases: ['requiresubscription'] },
    { key: 'lessonSubjectId', header: 'Mã môn video', aliases: ['lessonsubjectid'] },
    { key: 'lessonUnitIdsJson', header: 'Mã buổi video (JSON)', aliases: ['lessonunitidsjson'] },
  ],
  lessons: [
    { key: 'topicKey', header: 'Mã chủ đề', aliases: ['topickey'] },
    { key: 'topicName', header: 'Tên chủ đề', aliases: ['topicname'] },
    { key: 'lessonKey', header: 'Mã bài', aliases: ['lessonkey', 'unitkey'] },
    { key: 'title', header: 'Tên bài', aliases: ['title', 'lessontitle'] },
    { key: 'description', header: 'Mô tả bài', aliases: ['description'] },
    { key: 'sortOrder', header: 'Thứ tự bài', aliases: ['sortorder'] },
    { key: 'active', header: 'Đang hiển thị', aliases: ['active'] },
    { key: 'imageUrl', header: 'Ảnh bài', aliases: ['imageurl'] },
    { key: 'bannerColor', header: 'Màu banner', aliases: ['bannercolor'] },
    { key: 'bannerMascot', header: 'Linh vật banner', aliases: ['bannermascot'] },
    { key: 'lockMode', header: 'Chế độ mở khóa', aliases: ['lockmode'] },
    { key: 'lessonUnitId', header: 'Mã buổi video liên kết', aliases: ['lessonunitid'] },
    { key: 'videosJson', header: 'Video bài (JSON)', aliases: ['videosjson'] },
    { key: 'stepVideosJson', header: 'Video theo bước (JSON)', aliases: ['stepvideosjson'] },
  ],
  activities: [
    { key: 'topicKey', header: 'Mã chủ đề', aliases: ['topickey'] },
    { key: 'topicName', header: 'Tên chủ đề', aliases: ['topicname'] },
    { key: 'lessonKey', header: 'Mã bài', aliases: ['lessonkey', 'unitkey'] },
    { key: 'lessonTitle', header: 'Tên bài', aliases: ['lessontitle'] },
    { key: 'activityKey', header: 'Mã hoạt động', aliases: ['activitykey', 'nodekey'] },
    { key: 'label', header: 'Tên hoạt động', aliases: ['label', 'activitylabel'] },
    { key: 'icon', header: 'Biểu tượng', aliases: ['icon'] },
    { key: 'sortOrder', header: 'Thứ tự hoạt động', aliases: ['sortorder'] },
    { key: 'active', header: 'Đang hiển thị', aliases: ['active'] },
    { key: 'lockMode', header: 'Chế độ mở khóa', aliases: ['lockmode'] },
    { key: 'levelConfigsJson', header: 'Nội dung theo mức (JSON)', aliases: ['levelconfigsjson'] },
    { key: 'stepVideosJson', header: 'Video theo bước (JSON)', aliases: ['stepvideosjson'] },
    { key: 'exercisesJson', header: 'Bài tập tự nhập (JSON)', aliases: ['exercisesjson'] },
  ],
  questions: [
    { key: 'topicKey', header: 'Mã chủ đề', aliases: ['topickey'] },
    { key: 'topicName', header: 'Tên chủ đề', aliases: ['topicname'] },
    { key: 'questionKey', header: 'Mã câu hỏi', aliases: ['questionkey'] },
    { key: 'lessonKey', header: 'Mã bài', aliases: ['lessonkey', 'unitkey'] },
    { key: 'nodeKey', header: 'Mã hoạt động', aliases: ['nodekey'] },
    { key: 'forTestOut', header: 'Câu kiểm tra vượt', aliases: ['fortestout'] },
    { key: 'type', header: 'Dạng câu', aliases: ['type'] },
    { key: 'difficulty', header: 'Độ khó', aliases: ['difficulty'] },
    { key: 'status', header: 'Trạng thái hiện tại', aliases: ['status'] },
    { key: 'prompt', header: 'Câu hỏi', aliases: ['prompt', 'question'] },
    { key: 'hint', header: 'Gợi ý', aliases: ['hint'] },
    { key: 'explanation', header: 'Giải thích', aliases: ['explanation'] },
    { key: 'imageUrl', header: 'Ảnh câu hỏi', aliases: ['imageurl'] },
    { key: 'answerJson', header: 'Đáp án theo dạng (JSON)', aliases: ['answerjson'] },
  ],
};

const REQUIRED_SHEETS = ['HuongDan', 'ChuDe', 'BaiHoc', 'HoatDong', 'CauHoi'];

const CANONICAL_TOPIC_COLORS = ['red', 'blue', 'green', 'orange', 'purple', 'teal', 'pink', 'amber', 'sky', 'slate'];

const TOPIC_COLOR_ANCHORS = {
  red: '#EF4444',
  blue: '#3B82F6',
  green: '#16A34A',
  orange: '#F97316',
  purple: '#8B5CF6',
  teal: '#0D9488',
  pink: '#EC4899',
  amber: '#D97706',
  sky: '#0EA5E9',
  slate: '#64748B',
};

const TOPIC_COLOR_ALIASES = {
  red: 'red',
  do: 'red',
  blue: 'blue',
  xanhduong: 'blue',
  xanhlam: 'blue',
  xanh: 'blue',
  green: 'green',
  xanhla: 'green',
  xanhluc: 'green',
  la: 'green',
  orange: 'orange',
  cam: 'orange',
  purple: 'purple',
  tim: 'purple',
  violet: 'purple',
  teal: 'teal',
  xanhngoc: 'teal',
  ngoc: 'teal',
  cyan: 'teal',
  pink: 'pink',
  hong: 'pink',
  amber: 'amber',
  vang: 'amber',
  yellow: 'amber',
  gold: 'amber',
  sky: 'sky',
  xanhtroi: 'sky',
  xanhnhat: 'sky',
  slate: 'slate',
  xam: 'slate',
  gray: 'slate',
  grey: 'slate',
};

const CANONICAL_TOPIC_ICONS = ['book', 'monitor', 'file-text', 'sheet', 'presentation', 'globe', 'keyboard', 'shield', 'cpu', 'mail', 'image', 'code'];

const TOPIC_ICON_ALIASES = {
  book: 'book',
  bookopen: 'book',
  study: 'book',
  notebook: 'book',
  library: 'book',
  graduationcap: 'book',
  monitor: 'monitor',
  computer: 'monitor',
  laptop: 'monitor',
  desktop: 'monitor',
  pc: 'monitor',
  screen: 'monitor',
  display: 'monitor',
  tv: 'monitor',
  filetext: 'file-text',
  folder: 'file-text',
  foldersearch: 'file-text',
  folderopen: 'file-text',
  file: 'file-text',
  document: 'file-text',
  doc: 'file-text',
  word: 'file-text',
  search: 'file-text',
  sheet: 'sheet',
  table: 'sheet',
  spreadsheet: 'sheet',
  excel: 'sheet',
  grid: 'sheet',
  calculator: 'sheet',
  chart: 'sheet',
  presentation: 'presentation',
  slides: 'presentation',
  slide: 'presentation',
  powerpoint: 'presentation',
  projector: 'presentation',
  globe: 'globe',
  internet: 'globe',
  network: 'globe',
  wifi: 'globe',
  web: 'globe',
  earth: 'globe',
  world: 'globe',
  keyboard: 'keyboard',
  typing: 'keyboard',
  type: 'keyboard',
  mouse: 'keyboard',
  mousepointer: 'keyboard',
  shield: 'shield',
  shieldcheck: 'shield',
  shieldalert: 'shield',
  lock: 'shield',
  security: 'shield',
  safe: 'shield',
  scale: 'shield',
  cpu: 'cpu',
  chip: 'cpu',
  hardware: 'cpu',
  microchip: 'cpu',
  circuit: 'cpu',
  settings: 'cpu',
  cog: 'cpu',
  mail: 'mail',
  email: 'mail',
  inbox: 'mail',
  send: 'mail',
  message: 'mail',
  image: 'image',
  photo: 'image',
  picture: 'image',
  camera: 'image',
  video: 'image',
  film: 'image',
  multimedia: 'image',
  palette: 'image',
  code: 'code',
  terminal: 'code',
  braces: 'code',
  blocks: 'code',
  puzzle: 'code',
  bot: 'code',
  scratch: 'code',
  programming: 'code',
  algorithm: 'code',
};

const CANONICAL_NODE_ICONS = ['book', 'clipboard', 'dumbbell', 'flame', 'crown'];

const NODE_ICON_ALIASES = {
  book: 'book',
  bookopen: 'book',
  study: 'book',
  read: 'book',
  lesson: 'book',
  notebook: 'book',
  theory: 'book',
  hocbai: 'book',
  lythuyet: 'book',
  clipboard: 'clipboard',
  clipboardcheck: 'clipboard',
  clipboardlist: 'clipboard',
  laptop: 'clipboard',
  computer: 'clipboard',
  monitor: 'clipboard',
  keyboard: 'clipboard',
  assignment: 'clipboard',
  task: 'clipboard',
  homework: 'clipboard',
  exercise: 'clipboard',
  baitap: 'clipboard',
  thuchanh: 'clipboard',
  dumbbell: 'dumbbell',
  mousepointer: 'dumbbell',
  mouse: 'dumbbell',
  gamepad: 'dumbbell',
  gamepad2: 'dumbbell',
  practice: 'dumbbell',
  quiz: 'dumbbell',
  luyentap: 'dumbbell',
  target: 'dumbbell',
  wrench: 'dumbbell',
  play: 'dumbbell',
  activity: 'dumbbell',
  flame: 'flame',
  fire: 'flame',
  zap: 'flame',
  bolt: 'flame',
  rocket: 'flame',
  challenge: 'flame',
  thuthach: 'flame',
  star: 'flame',
  crown: 'crown',
  trophy: 'crown',
  award: 'crown',
  medal: 'crown',
  flag: 'crown',
  checkcircle: 'crown',
  hoanthanh: 'crown',
  complete: 'crown',
  milestone: 'crown',
};

const LOCK_MODE_ALIASES = {
  sequential: 'sequential',
  tuantu: 'sequential',
  theothutu: 'sequential',
  unlocked: 'unlocked',
  mo: 'unlocked',
  open: 'unlocked',
  tudo: 'unlocked',
  locked: 'locked',
  khoa: 'locked',
  dong: 'locked',
};

const STEP_VIDEO_KEY_ALIASES = {
  learn: 'learn',
  easy: 'learn',
  de: 'learn',
  practice: 'practice',
  medium: 'practice',
  vua: 'practice',
  trungbinh: 'practice',
  challenge: 'challenge',
  hard: 'challenge',
  kho: 'challenge',
};

const LEVEL_CONFIG_KEY_ALIASES = {
  easy: 'easy',
  de: 'easy',
  coban: 'easy',
  learn: 'easy',
  medium: 'medium',
  vua: 'medium',
  trungbinh: 'medium',
  practice: 'medium',
  hard: 'hard',
  kho: 'hard',
  nangcao: 'hard',
  challenge: 'hard',
};

const CANONICAL_LEVEL_KEYS = ['easy', 'medium', 'hard'];
const CANONICAL_LEVEL_CONFIG_FIELDS = new Set([
  'sectionOrder',
  'hiddenSections',
  'sequentialSections',
  'sectionLocks',
  'content',
  'files',
  'video',
  'practice',
]);

const QUESTION_TYPE_ALIASES = {
  mcq: 'mcq',
  multiplechoice: 'mcq',
  tracnghiem: 'mcq',
  choice: 'mcq',
  singlechoice: 'mcq',
  chon1: 'mcq',
  chondapan: 'mcq',
  truefalse: 'truefalse',
  tf: 'truefalse',
  dungsai: 'truefalse',
  bool: 'truefalse',
  boolean: 'truefalse',
  yesno: 'truefalse',
  order: 'order',
  ordering: 'order',
  sapxep: 'order',
  sequence: 'order',
  sortorder: 'order',
  arrange: 'order',
  match: 'match',
  matching: 'match',
  ghepcap: 'match',
  ghep: 'match',
  pair: 'match',
  pairs: 'match',
  noi: 'match',
  fill: 'fill',
  fillblank: 'fill',
  fillintheblank: 'fill',
  dienkhuyet: 'fill',
  dientu: 'fill',
  dien: 'fill',
  blank: 'fill',
  cloze: 'fill',
  sort: 'sort',
  sorting: 'sort',
  phanloai: 'sort',
  classify: 'sort',
  category: 'sort',
  categorize: 'sort',
  group: 'sort',
  grouping: 'sort',
  ribbonsim: 'ribbon_sim',
  ribbon: 'ribbon_sim',
  mophong: 'ribbon_sim',
  mophongribbon: 'ribbon_sim',
  simulation: 'ribbon_sim',
};

const QUESTION_DIFFICULTY_ALIASES = {
  easy: 'easy',
  de: 'easy',
  coban: 'easy',
  nhanbiet: 'easy',
  basic: 'easy',
  beginner: 'easy',
  low: 'easy',
  1: 'easy',
  muc1: 'easy',
  cap1: 'easy',
  medium: 'medium',
  med: 'medium',
  vua: 'medium',
  trungbinh: 'medium',
  thonghieu: 'medium',
  normal: 'medium',
  intermediate: 'medium',
  moderate: 'medium',
  2: 'medium',
  muc2: 'medium',
  cap2: 'medium',
  hard: 'hard',
  kho: 'hard',
  vandung: 'hard',
  vandungcao: 'hard',
  nangcao: 'hard',
  advanced: 'hard',
  difficult: 'hard',
  high: 'hard',
  3: 'hard',
  muc3: 'hard',
  cap3: 'hard',
};

const QUESTION_STATUS_ALIASES = {
  draft: 'draft',
  nhap: 'draft',
  published: 'published',
  daxuatban: 'published',
  xuatban: 'published',
};

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseHexToRgb(hex) {
  const raw = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    const r = parseInt(raw[0] + raw[0], 16);
    const g = parseInt(raw[1] + raw[1], 16);
    const b = parseInt(raw[2] + raw[2], 16);
    return { r, g, b, hex: `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`.toUpperCase() };
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) {
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return { r, g, b, hex: `#${raw.toUpperCase()}` };
  }
  return null;
}

function nearestTopicColor(rgb) {
  let best = 'red';
  let bestDist = Infinity;
  for (const key of CANONICAL_TOPIC_COLORS) {
    const anchor = parseHexToRgb(TOPIC_COLOR_ANCHORS[key]);
    const dr = rgb.r - anchor.r;
    const dg = rgb.g - anchor.g;
    const db = rgb.b - anchor.b;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = key;
    }
  }
  return best;
}

function normalizeTopicColor(raw) {
  const text = String(raw || '').trim();
  if (!text) return { value: '', fixed: false };
  if (CANONICAL_TOPIC_COLORS.includes(text)) return { value: text, fixed: false };
  const lowered = text.toLowerCase();
  if (CANONICAL_TOPIC_COLORS.includes(lowered)) return { value: lowered, fixed: true };
  const alias = TOPIC_COLOR_ALIASES[normalizeHeader(text)];
  if (alias) return { value: alias, fixed: true };
  const rgb = parseHexToRgb(text);
  if (rgb) return { value: nearestTopicColor(rgb), fixed: true };
  return { value: 'red', fixed: true };
}

function normalizeTopicIcon(raw) {
  const text = String(raw || '').trim();
  if (!text) return { value: '', fixed: false };
  if (CANONICAL_TOPIC_ICONS.includes(text)) return { value: text, fixed: false };
  const alias = TOPIC_ICON_ALIASES[normalizeHeader(text)];
  if (alias) return { value: alias, fixed: true };
  return { value: 'book', fixed: true };
}

function normalizeNodeIcon(raw) {
  const text = String(raw || '').trim();
  if (!text) return { value: '', fixed: false };
  if (CANONICAL_NODE_ICONS.includes(text)) return { value: text, fixed: false };
  const alias = NODE_ICON_ALIASES[normalizeHeader(text)];
  if (alias) return { value: alias, fixed: true };
  return { value: 'dumbbell', fixed: true };
}

function normalizeBannerColor(raw) {
  const text = String(raw || '').trim();
  if (!text) return { value: '', fixed: false };
  if (/^#[0-9A-F]{6}$/.test(text)) return { value: text, fixed: false };
  const rgb = parseHexToRgb(text);
  if (rgb) return { value: rgb.hex, fixed: text !== rgb.hex };
  const alias = TOPIC_COLOR_ALIASES[normalizeHeader(text)];
  if (alias && TOPIC_COLOR_ANCHORS[alias]) return { value: TOPIC_COLOR_ANCHORS[alias], fixed: true };
  return { value: '', fixed: true };
}

function normalizeLockMode(raw) {
  const text = String(raw || '').trim();
  if (!text) return { value: '', fixed: false };
  if (['sequential', 'unlocked', 'locked'].includes(text)) return { value: text, fixed: false };
  const alias = LOCK_MODE_ALIASES[normalizeHeader(text)];
  if (alias) return { value: alias, fixed: true };
  return { value: 'sequential', fixed: true };
}

function slugifyActivityKey(raw, fallbackNumber) {
  const base = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  if (base && /^[a-z0-9]/i.test(base)) return base;
  return `activity-${fallbackNumber}`;
}

function normalizeStepVideos(raw, label, rowNumber) {
  if (raw === undefined) return { value: undefined, fixed: false };
  if (Array.isArray(raw)) {
    if (raw.length === 0) return { value: {}, fixed: true };
    if (raw.every((item) => isPlainObject(item))) return { value: { learn: raw }, fixed: true };
    throw new Error(`Sheet "${label}", dòng ${rowNumber}: Video theo bước (JSON) phải là một đối tượng.`);
  }
  if (!isPlainObject(raw)) {
    throw new Error(`Sheet "${label}", dòng ${rowNumber}: Video theo bước (JSON) phải là một đối tượng.`);
  }
  let fixed = false;
  const out = {};
  for (const [key, val] of Object.entries(raw)) {
    const mapped = STEP_VIDEO_KEY_ALIASES[normalizeHeader(key)];
    if (mapped) {
      if (mapped !== key) fixed = true;
      if (Array.isArray(out[mapped]) && Array.isArray(val)) out[mapped] = [...out[mapped], ...val];
      else out[mapped] = val;
    } else {
      out[key] = val;
    }
  }
  return { value: out, fixed };
}

function normalizeStringList(raw) {
  if (raw === undefined || raw === null || raw === '') return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => (typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item || '').trim())).filter(Boolean);
  }
  const text = String(raw).trim();
  return text ? [text] : [];
}

function firstNonEmptyText(obj, keys) {
  for (const key of keys) {
    const val = obj?.[key];
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      const joined = normalizeStringList(val).join(' ');
      if (joined) return joined;
    } else if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function isCanonicalLevelConfigEntry(val) {
  if (!isPlainObject(val)) return false;
  const keys = Object.keys(val);
  if (!keys.length) return true;
  return keys.every((key) => CANONICAL_LEVEL_CONFIG_FIELDS.has(key));
}

function formatFlatStudyContent(raw, fallbackTitle = '') {
  if (typeof raw === 'string') {
    const text = raw.trim().slice(0, 15000);
    return {
      content: {
        title: String(fallbackTitle || '').trim().slice(0, 160),
        description: text.slice(0, 320),
        body: text,
      },
    };
  }
  const handled = new Set();
  const pickValues = (keys) => {
    const items = [];
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(raw, key)) {
        handled.add(key);
        items.push(...normalizeStringList(raw[key]));
      }
    }
    return items;
  };

  const title = (firstNonEmptyText(raw, ['title', 'tieuDe']) || String(fallbackTitle || '').trim()).slice(0, 160);
  if (Object.prototype.hasOwnProperty.call(raw, 'title')) handled.add('title');
  if (Object.prototype.hasOwnProperty.call(raw, 'tieuDe')) handled.add('tieuDe');

  const description = firstNonEmptyText(raw, ['description', 'moTa', 'mucTieu', 'objective', 'goal', 'tomTat', 'summary']).slice(0, 320);
  if (Object.prototype.hasOwnProperty.call(raw, 'description')) handled.add('description');
  if (Object.prototype.hasOwnProperty.call(raw, 'moTa')) handled.add('moTa');

  const goals = pickValues(['mucTieu', 'objective', 'goal']);
  const knowledge = pickValues(['kienThuc', 'knowledge', 'noiDung', 'body', 'content', 'summary', 'tomTat']);
  const steps = pickValues(['huongDan', 'steps', 'guide', 'instructions']);
  const practices = pickValues(['thucHanh', 'practice', 'task']);
  const notes = pickValues(['luuY', 'note', 'notes', 'ghiChu']);

  const sections = [];
  const normGoal = goals.length === 1 ? normalizeName(goals[0]) : '';
  if (goals.length) {
    sections.push(goals.length === 1 ? `Mục tiêu: ${goals[0]}` : `Mục tiêu:\n${goals.map((g) => `- ${g}`).join('\n')}`);
  }
  const filteredKnowledge = (knowledge.length === 1 && normGoal && normalizeName(knowledge[0]) === normGoal)
    ? []
    : knowledge;
  if (filteredKnowledge.length) {
    sections.push(`Kiến thức trọng tâm:\n${filteredKnowledge.map((k) => `- ${k}`).join('\n')}`);
  }
  if (steps.length) {
    sections.push(`Hướng dẫn thực hiện:\n${steps.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}`);
  }
  if (practices.length) {
    sections.push(practices.length === 1 ? `Thực hành: ${practices[0]}` : `Thực hành:\n${practices.map((p) => `- ${p}`).join('\n')}`);
  }
  if (notes.length) {
    sections.push(notes.length === 1 ? `Lưu ý: ${notes[0]}` : `Lưu ý:\n${notes.map((n) => `- ${n}`).join('\n')}`);
  }

  for (const [key, val] of Object.entries(raw)) {
    if (handled.has(key) || val === undefined || val === null || val === '') continue;
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      sections.push(`${key}: ${String(val).trim()}`);
    } else if (Array.isArray(val) && val.every((item) => typeof item !== 'object' || item === null)) {
      const list = normalizeStringList(val);
      if (list.length) sections.push(`${key}: ${list.join('; ')}`);
    }
  }

  const body = sections.join('\n\n').slice(0, 15000);
  return {
    content: {
      title,
      description,
      body,
    },
  };
}

function normalizeLevelConfigs(raw, fallbackTitle, label, rowNumber) {
  if (raw === undefined) return { value: undefined, fixed: false };
  if (Array.isArray(raw)) {
    if (raw.length === 0) return { value: {}, fixed: true };
    throw new Error(`Sheet "${label}", dòng ${rowNumber}: Nội dung theo mức (JSON) phải là một đối tượng.`);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { value: undefined, fixed: false };
    return { value: { easy: formatFlatStudyContent(trimmed, fallbackTitle) }, fixed: true };
  }
  if (!isPlainObject(raw)) {
    throw new Error(`Sheet "${label}", dòng ${rowNumber}: Nội dung theo mức (JSON) phải là một đối tượng.`);
  }
  const keys = Object.keys(raw);
  if (!keys.length) return { value: {}, fixed: false };

  const allCanonicalLevelKeys = keys.every((key) => CANONICAL_LEVEL_KEYS.includes(key));
  if (allCanonicalLevelKeys && keys.every((key) => isCanonicalLevelConfigEntry(raw[key]))) {
    return { value: raw, fixed: false };
  }

  const hasAnyMappedLevelKey = keys.some((key) => Boolean(LEVEL_CONFIG_KEY_ALIASES[normalizeHeader(key)]));
  if (hasAnyMappedLevelKey && keys.every((key) => Boolean(LEVEL_CONFIG_KEY_ALIASES[normalizeHeader(key)]))) {
    const out = {};
    for (const [key, val] of Object.entries(raw)) {
      const mapped = LEVEL_CONFIG_KEY_ALIASES[normalizeHeader(key)];
      if (isCanonicalLevelConfigEntry(val)) {
        out[mapped] = val;
      } else if (isPlainObject(val) || typeof val === 'string') {
        out[mapped] = formatFlatStudyContent(val, fallbackTitle);
      }
    }
    return { value: out, fixed: true };
  }

  if (isCanonicalLevelConfigEntry(raw) && keys.some((key) => CANONICAL_LEVEL_CONFIG_FIELDS.has(key))) {
    return { value: { easy: raw }, fixed: true };
  }

  return { value: { easy: formatFlatStudyContent(raw, fallbackTitle) }, fixed: true };
}

function normalizeExercises(raw, fallbackLabel, label, rowNumber) {
  if (raw === undefined) return { value: undefined, fixed: false };
  let items;
  let fixed = false;
  if (Array.isArray(raw)) {
    items = raw;
  } else if (isPlainObject(raw)) {
    if (!Object.keys(raw).length) return { value: [], fixed: true };
    items = [raw];
    fixed = true;
  } else if (typeof raw === 'string' && raw.trim()) {
    items = [raw.trim()];
    fixed = true;
  } else {
    throw new Error(`Sheet "${label}", dòng ${rowNumber}: Bài tập tự nhập (JSON) phải là một danh sách.`);
  }

  const out = items.map((item, idx) => {
    if (typeof item === 'string') {
      const prompt = item.trim().slice(0, 5000);
      if (!prompt) {
        throw new Error(`Sheet "${label}", dòng ${rowNumber}: Bài tập tự nhập ${idx + 1} thiếu đề bài (prompt / instruction).`);
      }
      fixed = true;
      return {
        title: String(fallbackLabel || `Bài tập ${idx + 1}`).trim().slice(0, 180),
        prompt,
        expectedAnswers: [],
        gradingMode: 'hybrid',
        aiCriteria: '',
        xpReward: 10,
      };
    }
    if (!isPlainObject(item)) {
      throw new Error(`Sheet "${label}", dòng ${rowNumber}: Bài tập tự nhập ${idx + 1} không hợp lệ.`);
    }

    const rawPrompt = String(item.prompt || '').trim();
    const rawExpected = Array.isArray(item.expectedAnswers)
      ? item.expectedAnswers.map((v) => String(v || '').trim()).filter(Boolean)
      : (typeof item.expectedAnswers === 'string' ? item.expectedAnswers.split('\n').map((v) => v.trim()).filter(Boolean) : []);
    const rawMode = item.gradingMode;
    const rawModeValid = !rawMode || ['auto', 'ai', 'hybrid'].includes(rawMode);
    const satisfiesBackendMode = rawMode === 'auto'
      ? rawExpected.length > 0
      : rawMode === 'ai'
        ? (rawExpected.length > 0 || Boolean(String(item.aiCriteria || '').trim()))
        : true;
    if (rawPrompt && rawModeValid && satisfiesBackendMode) {
      return item;
    }

    fixed = true;
    let prompt = rawPrompt || firstNonEmptyText(item, [
      'instruction', 'task', 'question', 'deBai', 'yeuCau', 'thucHanh', 'description', 'content',
    ]);
    const submission = firstNonEmptyText(item, ['submission', 'cachNop', 'hinhThucNop', 'nopBai']);
    if (prompt && submission && !prompt.includes(submission)) {
      prompt = `${prompt}\nHình thức thực hiện: ${submission}`;
    }
    prompt = String(prompt || '').trim().slice(0, 5000);
    if (!prompt) {
      throw new Error(`Sheet "${label}", dòng ${rowNumber}: Bài tập tự nhập ${idx + 1} thiếu đề bài (prompt / instruction).`);
    }

    const title = String(item.title || item.tieuDe || fallbackLabel || `Bài tập ${idx + 1}`).trim().slice(0, 180);
    const aiCriteria = String(
      item.aiCriteria || item.expectedOutcome || item.criteria || item.rubric || item.ketQuaMongDoi || item.tieuChi || '',
    ).trim().slice(0, 1000);

    const answerSource = item.expectedAnswers ?? item.answers ?? item.answer ?? item.dapAn;
    const expectedAnswers = (Array.isArray(answerSource)
      ? answerSource
      : (typeof answerSource === 'string' ? answerSource.split('\n') : []))
      .map((v) => String(v || '').trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 20);

    let gradingMode = ['auto', 'ai', 'hybrid'].includes(rawMode) ? rawMode : '';
    const modeSatisfied = gradingMode === 'auto'
      ? expectedAnswers.length > 0
      : gradingMode === 'ai'
        ? (expectedAnswers.length > 0 || Boolean(aiCriteria))
        : Boolean(gradingMode);
    if (!modeSatisfied) {
      if (expectedAnswers.length > 0) gradingMode = 'hybrid';
      else if (aiCriteria) gradingMode = 'ai';
      else gradingMode = 'hybrid';
    }

    const next = {
      title,
      prompt,
      expectedAnswers,
      gradingMode,
      aiCriteria,
      xpReward: Number.isFinite(Number(item.xpReward)) ? Math.max(0, Math.min(50, Math.round(Number(item.xpReward)))) : 10,
    };
    if (item.id !== undefined) next.id = item.id;
    if (item.attachmentUrl !== undefined) next.attachmentUrl = item.attachmentUrl;
    if (item.attachmentName !== undefined) next.attachmentName = item.attachmentName;
    if (item.matchOptions !== undefined) next.matchOptions = item.matchOptions;
    if (item.hint !== undefined) next.hint = item.hint;
    if (item.explanation !== undefined) next.explanation = item.explanation;
    return next;
  });

  return { value: out, fixed };
}

function normalizeQuestionAnswer(type, rawAnswer) {
  if (!isPlainObject(rawAnswer)) return { value: rawAnswer, fixed: false };
  let fixed = false;
  const answer = { ...rawAnswer };

  if (type === 'mcq') {
    if (!Array.isArray(answer.options) && Array.isArray(answer.choices)) {
      answer.options = answer.choices;
      fixed = true;
    }
    if (typeof answer.correctIndex === 'string' && /^\d+$/.test(answer.correctIndex.trim())) {
      answer.correctIndex = Number(answer.correctIndex.trim());
      fixed = true;
    } else if (answer.correctIndex === undefined) {
      const candidate = answer.correctAnswer ?? answer.answer;
      if (candidate !== undefined && candidate !== null && Array.isArray(answer.options)) {
        if (typeof candidate === 'number' && Number.isInteger(candidate)) {
          answer.correctIndex = candidate;
          fixed = true;
        } else {
          const text = String(candidate).trim();
          if (/^[A-Fa-f]$/.test(text)) {
            const idx = text.toUpperCase().charCodeAt(0) - 65;
            if (idx >= 0 && idx < answer.options.length) {
              answer.correctIndex = idx;
              fixed = true;
            }
          } else if (/^\d+$/.test(text)) {
            answer.correctIndex = Number(text);
            fixed = true;
          } else {
            const matchedIdx = answer.options.findIndex((opt) => normalizeName(opt) === normalizeName(text));
            if (matchedIdx >= 0) {
              answer.correctIndex = matchedIdx;
              fixed = true;
            }
          }
        }
      }
    }
  } else if (type === 'truefalse') {
    if (typeof answer.answerBool !== 'boolean') {
      const candidate = answer.answerBool ?? answer.answer ?? answer.correct ?? answer.isTrue;
      if (typeof candidate === 'boolean') {
        answer.answerBool = candidate;
        fixed = true;
      } else if (candidate === 1 || candidate === 0) {
        answer.answerBool = Boolean(candidate);
        fixed = true;
      } else if (typeof candidate === 'string') {
        const norm = normalizeHeader(candidate);
        if (['true', '1', 'yes', 'co', 'dung'].includes(norm)) {
          answer.answerBool = true;
          fixed = true;
        } else if (['false', '0', 'no', 'khong', 'sai'].includes(norm)) {
          answer.answerBool = false;
          fixed = true;
        }
      }
    }
  } else if (type === 'order') {
    if (!Array.isArray(answer.items)) {
      if (Array.isArray(answer.steps)) {
        answer.items = answer.steps;
        fixed = true;
      } else if (Array.isArray(answer.sequence)) {
        answer.items = answer.sequence;
        fixed = true;
      }
    }
  } else if (type === 'match') {
    if (Array.isArray(answer.pairs)) {
      const nextPairs = answer.pairs.map((pair) => {
        if (Array.isArray(pair) && pair.length >= 2) {
          fixed = true;
          return { left: String(pair[0] ?? '').trim(), right: String(pair[1] ?? '').trim() };
        }
        if (isPlainObject(pair) && (pair.left === undefined || pair.right === undefined)) {
          const left = pair.left ?? pair.term ?? pair.a;
          const right = pair.right ?? pair.definition ?? pair.b;
          if (left !== undefined && right !== undefined) {
            fixed = true;
            return { left: String(left).trim(), right: String(right).trim() };
          }
        }
        return pair;
      });
      if (fixed) answer.pairs = nextPairs;
    }
  } else if (type === 'fill') {
    if (typeof answer.text !== 'string') {
      if (typeof answer.sentence === 'string') {
        answer.text = answer.sentence;
        fixed = true;
      } else if (typeof answer.template === 'string') {
        answer.text = answer.template;
        fixed = true;
      }
    }
  } else if (type === 'sort') {
    const rawGroups = Array.isArray(answer.groups)
      ? answer.groups
      : (Array.isArray(answer.categories) ? answer.categories : (Array.isArray(answer.buckets) ? answer.buckets : null));
    if (rawGroups) {
      if (!Array.isArray(answer.groups)) fixed = true;
      const nextGroups = rawGroups.map((group) => {
        if (isPlainObject(group) && !group.name && (group.label || group.title)) {
          fixed = true;
          return { ...group, name: String(group.label || group.title).trim(), items: group.items };
        }
        return group;
      });
      answer.groups = nextGroups;
    }
  }

  return { value: answer, fixed };
}

function buildAutoFixSummary(fixStats) {
  const entries = [
    ['topicColor', 'màu chủ đề (hex/tên màu → màu chuẩn)'],
    ['topicIcon', 'biểu tượng chủ đề → biểu tượng chuẩn'],
    ['topicUnitIds', 'mã buổi video JSON ({} → [])'],
    ['lessonBannerColor', 'màu banner bài học → #RRGGBB'],
    ['lessonLockMode', 'chế độ mở khóa bài học'],
    ['lessonVideos', 'Video bài (JSON) ({} → [])'],
    ['lessonStepVideos', 'Video theo bước bài học ([] → {})'],
    ['activityKey', 'mã hoạt động → slug hợp lệ'],
    ['activityIcon', 'biểu tượng hoạt động → biểu tượng chuẩn'],
    ['activityLockMode', 'chế độ mở khóa hoạt động'],
    ['activityLevelConfigs', 'nội dung theo mức → easy.content'],
    ['activityStepVideos', 'Video theo bước hoạt động ([] → {})'],
    ['activityExercises', 'bài tập tự nhập → định dạng chuẩn'],
    ['questionType', 'dạng câu hỏi → mã chuẩn'],
    ['questionDifficulty', 'độ khó → easy/medium/hard'],
    ['questionStatus', 'trạng thái câu hỏi → draft/published'],
    ['questionAnswer', 'đáp án JSON → khóa chuẩn'],
  ];
  return entries
    .filter(([key]) => Number(fixStats[key]) > 0)
    .map(([key, label]) => `${fixStats[key]} ${label}`);
}

function resolveSheetName(workbook, canonicalName) {
  const names = workbook?.SheetNames || [];
  if (names.includes(canonicalName)) return canonicalName;
  const target = normalizeHeader(canonicalName);
  return names.find((name) => normalizeHeader(name) === target) || '';
}

function normalizeHeader(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

function toJsonCell(value) {
  if (value === undefined || value === null || value === '') return '';
  return JSON.stringify(value);
}

function parseJsonCell(value, label, rowNumber) {
  if (value === '' || value === null || value === undefined) return undefined;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(String(value));
  } catch {
    throw new Error(`Sheet "${label}", dòng ${rowNumber}: nội dung JSON không hợp lệ.`);
  }
}

function parseNumber(value, label, rowNumber) {
  if (value === '' || value === null || value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`Sheet "${label}", dòng ${rowNumber}: "${value}" không phải số hợp lệ.`);
  }
  return number;
}

function parseBoolean(value, label, rowNumber) {
  if (value === '' || value === null || value === undefined) return undefined;
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return Boolean(value);
  const normalized = normalizeHeader(value);
  if (['true', '1', 'yes', 'co', 'danghienthi'].includes(normalized)) return true;
  if (['false', '0', 'no', 'khong', 'an'].includes(normalized)) return false;
  throw new Error(`Sheet "${label}", dòng ${rowNumber}: chỉ nhận TRUE/FALSE hoặc Có/Không.`);
}

function rowIsBlank(row) {
  return !row.some((cell) => String(cell ?? '').trim() !== '');
}

function readRows(XLSX, workbook, sheetName, columns) {
  const actualSheetName = resolveSheetName(workbook, sheetName);
  const sheet = actualSheetName ? workbook.Sheets[actualSheetName] : null;
  if (!sheet) throw new Error(`File thiếu sheet "${sheetName}". Hãy tải mẫu chuẩn rồi điền dữ liệu vào đó.`);
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });
  if (!rows.length) throw new Error(`Sheet "${sheetName}" đang trống, thiếu dòng tiêu đề.`);

  const headerIndexes = new Map();
  (rows[0] || []).forEach((header, index) => {
    const normalized = normalizeHeader(header);
    if (normalized) headerIndexes.set(normalized, index);
  });
  const fieldIndexes = new Map();
  for (const column of columns) {
    const aliases = [normalizeHeader(column.header), ...(column.aliases || [])];
    const index = aliases.map((alias) => headerIndexes.get(alias)).find((candidate) => candidate !== undefined);
    if (index !== undefined) fieldIndexes.set(column.key, index);
  }

  const dataRows = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index] || [];
    if (rowIsBlank(row)) continue;
    const result = { rowNumber: index + 1 };
    for (const column of columns) {
      const cellIndex = fieldIndexes.get(column.key);
      result[column.key] = cellIndex === undefined ? '' : row[cellIndex] ?? '';
    }
    dataRows.push(result);
  }
  return dataRows;
}

function guideRows(className = '') {
  return [
    ['Mục', 'Hướng dẫn'],
    ['Phiên bản', FORMAT_VERSION],
    ['Lớp đích', className],
    ['Phạm vi', 'Chủ đề → bài → hoạt động/nội dung/bài tập → ngân hàng câu hỏi.'],
    ['Cách nhập', 'Gộp/cập nhật theo mã; dữ liệu không có trong file không bị xóa. Không có thao tác thay toàn bộ lớp.'],
    ['Ô trống', 'Ô tùy chọn để trống sẽ giữ nguyên dữ liệu hiện có; với mục mới, hệ thống dùng giá trị mặc định. JSON để trống cũng giữ cấu hình cũ.'],
    ['Câu hỏi', 'Mọi câu hỏi trong file được lưu ở trạng thái Nháp để admin duyệt trước khi xuất bản.'],
    ['Mã chủ đề', 'Chủ đề mới tự đặt mã duy nhất, ví dụ T1. Dòng bài, hoạt động và câu hỏi dùng đúng mã này.'],
    ['Mã bài', 'Bài mới tự đặt mã duy nhất trong chủ đề, ví dụ L1. Hoạt động và câu hỏi cần bài dùng đúng mã này.'],
    ['Mã hoạt động', 'Đặt mã chữ/số/-/_ duy nhất trong bài, ví dụ hoc-bai-1. Câu hỏi gắn vào hoạt động dùng mã này.'],
    ['Mã câu hỏi', 'Để nguyên mã khi xuất rồi nhập lại để cập nhật đúng câu. Nếu để trống, hệ thống dò theo chủ đề + dạng + độ khó + nội dung câu hỏi.'],
    ['JSON', 'Các cột có hậu tố (JSON) phải là JSON hợp lệ. Khi chỉ sửa tên/mô tả, để nguyên các ô JSON đã xuất.'],
    ['Đáp án JSON', 'MCQ: {"options":["A","B"],"correctIndex":0}; Đúng/Sai: {"answerBool":true}; Sắp xếp: {"items":["Bước 1","Bước 2","Bước 3"]}.'],
    ['Đáp án JSON (tiếp)', 'Ghép: {"pairs":[{"left":"A","right":"B"},{"left":"C","right":"D"}]}; Điền: {"text":"{{đáp án}}","distractors":[]}; Phân loại: {"groups":[{"name":"Nhóm 1","items":["Mục 1"]},{"name":"Nhóm 2","items":["Mục 2"]}]}.'],
    ['Đáp án Ribbon', '{"app":"word","tabs":[{"id":"home","label":"Trang đầu","commands":[{"id":"save","label":"Lưu"}]},{"id":"insert","label":"Chèn","commands":[{"id":"table","label":"Bảng"}]}],"correctTabId":"home","correctCommandId":"save","xpReward":10}.'],
    ['Tiến độ học viên', 'Không xuất/nhập tiến độ, lượt làm bài, XP hoặc tài khoản học viên.'],
    ['Lưu ý', 'Chủ đề có thể được nhiều lớp dùng chung; cập nhật một chủ đề dùng chung sẽ ảnh hưởng các lớp đó.'],
    ['Chuẩn hóa thông minh', 'Khi nhập, hệ thống tự chuẩn hóa các biến thể phổ biến (MCQ/TRUE_FALSE/ORDERING, Dễ/Trung bình/Khó, màu hex chủ đề, {}↔[] rỗng, nội dung phẳng mục tiêu/kiến thức/hướng dẫn, bài tập có instruction/expectedOutcome) và liệt kê trước khi xác nhận.'],
  ];
}

function makeWorksheet(XLSX, sheetName, columns, rows = []) {
  const data = [
    columns.map((column) => column.header),
    ...rows.map((row) => columns.map((column) => row[column.key] ?? '')),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(data);
  worksheet['!cols'] = columns.map((column) => ({
    wch: Math.min(60, Math.max(14, column.header.length + (column.key.endsWith('Json') ? 28 : 4))),
  }));
  if (data.length > 1) {
    worksheet['!autofilter'] = {
      ref: `A1:${XLSX.utils.encode_col(columns.length - 1)}${data.length}`,
    };
  }
  return worksheet;
}

function appendWorksheet(XLSX, workbook, sheetName, columns, rows = []) {
  const worksheet = makeWorksheet(XLSX, sheetName, columns, rows);
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
}

function createGuideWorksheet(XLSX, workbook, className) {
  const worksheet = XLSX.utils.aoa_to_sheet(guideRows(className));
  worksheet['!cols'] = [{ wch: 28 }, { wch: 110 }];
  XLSX.utils.book_append_sheet(workbook, worksheet, 'HuongDan');
}

function createClassTemplateWorkbook(XLSX, className = '') {
  const workbook = XLSX.utils.book_new();
  createGuideWorksheet(XLSX, workbook, className);
  appendWorksheet(XLSX, workbook, 'ChuDe', SHEET_COLUMNS.topics);
  appendWorksheet(XLSX, workbook, 'BaiHoc', SHEET_COLUMNS.lessons);
  appendWorksheet(XLSX, workbook, 'HoatDong', SHEET_COLUMNS.activities);
  appendWorksheet(XLSX, workbook, 'CauHoi', SHEET_COLUMNS.questions);
  return workbook;
}

function answerData(question) {
  return Object.fromEntries(ANSWER_KEYS
    .filter((key) => question?.[key] !== undefined)
    .map((key) => [key, question[key]]));
}

function createClassExportWorkbook(XLSX, { className, topics, unitsByTopic, questionsByTopic } = {}) {
  const workbook = XLSX.utils.book_new();
  createGuideWorksheet(XLSX, workbook, className);

  const topicRows = (topics || []).map((topic) => ({
    topicKey: String(topic.id || topic._id || ''),
    topicName: topic.name || '',
    description: topic.description || '',
    icon: topic.icon || 'book',
    color: topic.color || 'red',
    sortOrder: Number(topic.sortOrder) || 0,
    active: topic.active !== false,
    requireSubscription: Boolean(topic.requireSubscription),
    lessonSubjectId: topic.lessonSubjectId || '',
    lessonUnitIdsJson: toJsonCell(topic.lessonUnitIds || []),
  }));

  const lessonRows = [];
  const activityRows = [];
  const questionRows = [];
  for (const topic of topics || []) {
    const topicKey = String(topic.id || topic._id || '');
    const units = unitsByTopic?.[topicKey] || [];
    for (const unit of units) {
      const lessonKey = String(unit.id || unit._id || '');
      lessonRows.push({
        topicKey,
        topicName: topic.name || '',
        lessonKey,
        title: unit.title || '',
        description: unit.description || '',
        sortOrder: Number(unit.sortOrder) || 0,
        active: unit.active !== false,
        imageUrl: unit.imageUrl || '',
        bannerColor: unit.bannerColor || '',
        bannerMascot: unit.bannerMascot || '',
        lockMode: unit.lockMode || 'sequential',
        lessonUnitId: unit.lessonUnitId || '',
        videosJson: toJsonCell(unit.videos || []),
        stepVideosJson: toJsonCell(unit.stepVideos || {}),
      });
      for (const node of unit.pathNodes || []) {
        activityRows.push({
          topicKey,
          topicName: topic.name || '',
          lessonKey,
          lessonTitle: unit.title || '',
          activityKey: node.key || '',
          label: node.label || '',
          icon: node.icon || 'dumbbell',
          sortOrder: Number(node.sortOrder) || 0,
          active: node.active !== false,
          lockMode: node.lockMode || 'sequential',
          levelConfigsJson: toJsonCell(node.levelConfigs || {}),
          stepVideosJson: toJsonCell(node.stepVideos || {}),
          exercisesJson: toJsonCell(node.exercises || []),
        });
      }
    }

    for (const question of questionsByTopic?.[topicKey] || []) {
      questionRows.push({
        topicKey,
        topicName: topic.name || '',
        questionKey: String(question.id || question._id || ''),
        lessonKey: question.unitId || '',
        nodeKey: question.nodeKey || '',
        forTestOut: Boolean(question.forTestOut),
        type: question.type || '',
        difficulty: question.difficulty || '',
        status: question.status || '',
        prompt: question.prompt || '',
        hint: question.hint || '',
        explanation: question.explanation || '',
        imageUrl: question.imageUrl || '',
        answerJson: toJsonCell(answerData(question)),
      });
    }
  }

  appendWorksheet(XLSX, workbook, 'ChuDe', SHEET_COLUMNS.topics, topicRows);
  appendWorksheet(XLSX, workbook, 'BaiHoc', SHEET_COLUMNS.lessons, lessonRows);
  appendWorksheet(XLSX, workbook, 'HoatDong', SHEET_COLUMNS.activities, activityRows);
  appendWorksheet(XLSX, workbook, 'CauHoi', SHEET_COLUMNS.questions, questionRows);
  return workbook;
}

function readGuideVersion(XLSX, workbook) {
  const actualSheetName = resolveSheetName(workbook, 'HuongDan');
  const guide = actualSheetName ? workbook.Sheets[actualSheetName] : null;
  if (!guide) throw new Error('File thiếu sheet "HuongDan". Hãy dùng file mẫu chuẩn.');
  const rows = XLSX.utils.sheet_to_json(guide, { header: 1, defval: '', raw: true });
  const versionRow = rows.find((row) => normalizeHeader(row?.[0]) === normalizeHeader('Phiên bản'));
  return String(versionRow?.[1] || '').trim();
}

function readGuideValue(XLSX, workbook, label) {
  const actualSheetName = resolveSheetName(workbook, 'HuongDan');
  const guide = actualSheetName ? workbook.Sheets[actualSheetName] : null;
  if (!guide) return '';
  const rows = XLSX.utils.sheet_to_json(guide, { header: 1, defval: '', raw: true });
  const valueRow = rows.find((row) => normalizeHeader(row?.[0]) === normalizeHeader(label));
  return String(valueRow?.[1] || '').trim();
}

function readSheetRows(XLSX, workbook, sheetName, kind) {
  if (!resolveSheetName(workbook, sheetName)) {
    throw new Error(`File thiếu sheet "${sheetName}". Hãy dùng file mẫu chuẩn.`);
  }
  const rows = readRows(XLSX, workbook, sheetName, SHEET_COLUMNS[kind]);
  return rows.map((row) => {
    const topicKey = String(row.topicKey || '').trim();
    const topicName = String(row.topicName || '').trim();
    return {
      ...row,
      topicKey,
      topicName,
      topicRef: topicKey || (topicName ? `name:${normalizeName(topicName)}` : ''),
    };
  });
}

function parseClassWorkbook(XLSX, workbook) {
  const missingSheets = REQUIRED_SHEETS.filter((name) => !resolveSheetName(workbook, name));
  if (missingSheets.length) throw new Error(`File thiếu sheet: ${missingSheets.join(', ')}. Hãy tải mẫu chuẩn.`);
  if (readGuideVersion(XLSX, workbook).toLowerCase() !== FORMAT_VERSION.toLowerCase()) {
    throw new Error('Phiên bản file không đúng. Hãy tải file mẫu chuẩn mới nhất rồi dán dữ liệu vào.');
  }

  const fixStats = {
    topicColor: 0,
    topicIcon: 0,
    topicUnitIds: 0,
    lessonBannerColor: 0,
    lessonLockMode: 0,
    lessonVideos: 0,
    lessonStepVideos: 0,
    activityKey: 0,
    activityIcon: 0,
    activityLockMode: 0,
    activityLevelConfigs: 0,
    activityStepVideos: 0,
    activityExercises: 0,
    questionType: 0,
    questionDifficulty: 0,
    questionStatus: 0,
    questionAnswer: 0,
  };

  const topics = readSheetRows(XLSX, workbook, 'ChuDe', 'topics');
  const lessons = readSheetRows(XLSX, workbook, 'BaiHoc', 'lessons');
  const activities = readSheetRows(XLSX, workbook, 'HoatDong', 'activities');
  const questions = readSheetRows(XLSX, workbook, 'CauHoi', 'questions');
  if (!topics.length && !lessons.length && !activities.length && !questions.length) {
    throw new Error('File chưa có dữ liệu để nhập.');
  }

  const topicKeys = new Set();
  const topicNames = new Map();
  for (const [index, topic] of topics.entries()) {
    if (!topic.topicName) throw new Error(`Sheet "ChuDe", dòng ${topic.rowNumber}: thiếu Tên chủ đề.`);
    const rowRef = topic.topicRef || `name:${normalizeName(topic.topicName)}`;
    if (topicKeys.has(rowRef)) throw new Error(`Sheet "ChuDe", dòng ${topic.rowNumber}: mã/tên chủ đề bị trùng.`);
    topicKeys.add(rowRef);
    const normalizedName = normalizeName(topic.topicName);
    const names = topicNames.get(normalizedName) || [];
    names.push(index);
    topicNames.set(normalizedName, names);
    topic.rowRef = rowRef;
    topic.description = String(topic.description || '').trim();
    const normIcon = normalizeTopicIcon(topic.icon);
    if (normIcon.fixed) fixStats.topicIcon += 1;
    topic.icon = normIcon.value;
    const normColor = normalizeTopicColor(topic.color);
    if (normColor.fixed) fixStats.topicColor += 1;
    topic.color = normColor.value;
    topic.sortOrder = parseNumber(topic.sortOrder, 'ChuDe', topic.rowNumber);
    topic.active = parseBoolean(topic.active, 'ChuDe', topic.rowNumber);
    topic.requireSubscription = parseBoolean(topic.requireSubscription, 'ChuDe', topic.rowNumber);
    topic.lessonSubjectId = String(topic.lessonSubjectId || '').trim();
    const rawUnitIds = parseJsonCell(topic.lessonUnitIdsJson, 'ChuDe', topic.rowNumber);
    if (isPlainObject(rawUnitIds) && Object.keys(rawUnitIds).length === 0) {
      topic.lessonUnitIds = [];
      fixStats.topicUnitIds += 1;
    } else {
      topic.lessonUnitIds = rawUnitIds;
    }
    if (topic.lessonUnitIds !== undefined && !Array.isArray(topic.lessonUnitIds)) {
      throw new Error(`Sheet "ChuDe", dòng ${topic.rowNumber}: Mã buổi video (JSON) phải là một danh sách.`);
    }
  }

  const resolveTopicRef = (row, sheetName) => {
    if (row.topicRef) {
      if (topicKeys.has(row.topicRef)) return row.topicRef;
      if (row.topicKey) {
        throw new Error(`Sheet "${sheetName}", dòng ${row.rowNumber}: không tìm thấy mã chủ đề "${row.topicKey}" trong sheet ChuDe.`);
      }
    }
    const nameMatches = topicNames.get(normalizeName(row.topicName)) || [];
    if (nameMatches.length === 1) return topics[nameMatches[0]].rowRef;
    if (nameMatches.length > 1) {
      throw new Error(`Sheet "${sheetName}", dòng ${row.rowNumber}: tên chủ đề bị trùng, hãy điền Mã chủ đề.`);
    }
    throw new Error(`Sheet "${sheetName}", dòng ${row.rowNumber}: không khớp được chủ đề trong sheet ChuDe.`);
  };

  const lessonKeys = new Set();
  for (const lesson of lessons) {
    lesson.topicRef = resolveTopicRef(lesson, 'BaiHoc');
    lesson.title = String(lesson.title || '').trim();
    if (!lesson.title) throw new Error(`Sheet "BaiHoc", dòng ${lesson.rowNumber}: thiếu Tên bài.`);
    const requestedKey = String(lesson.lessonKey || '').trim();
    const compoundKey = `${lesson.topicRef}|${requestedKey || `__lesson_row_${lesson.rowNumber}`}`;
    if (lessonKeys.has(compoundKey)) throw new Error(`Sheet "BaiHoc", dòng ${lesson.rowNumber}: mã bài bị trùng trong chủ đề.`);
    lessonKeys.add(compoundKey);
    lesson.lessonKey = requestedKey;
    lesson.rowRef = compoundKey;
    lesson.description = String(lesson.description || '').trim();
    lesson.sortOrder = parseNumber(lesson.sortOrder, 'BaiHoc', lesson.rowNumber);
    lesson.active = parseBoolean(lesson.active, 'BaiHoc', lesson.rowNumber);
    lesson.imageUrl = String(lesson.imageUrl || '').trim();
    const normBanner = normalizeBannerColor(lesson.bannerColor);
    if (normBanner.fixed) fixStats.lessonBannerColor += 1;
    lesson.bannerColor = normBanner.value;
    lesson.bannerMascot = String(lesson.bannerMascot || '').trim();
    const normLock = normalizeLockMode(lesson.lockMode);
    if (normLock.fixed) fixStats.lessonLockMode += 1;
    lesson.lockMode = normLock.value;
    lesson.lessonUnitId = String(lesson.lessonUnitId || '').trim();

    const rawVideos = parseJsonCell(lesson.videosJson, 'BaiHoc', lesson.rowNumber);
    if (isPlainObject(rawVideos)) {
      if (Object.keys(rawVideos).length === 0) {
        lesson.videos = [];
        fixStats.lessonVideos += 1;
      } else if (rawVideos.title || rawVideos.url) {
        lesson.videos = [rawVideos];
        fixStats.lessonVideos += 1;
      } else {
        lesson.videos = rawVideos;
      }
    } else {
      lesson.videos = rawVideos;
    }
    if (lesson.videos !== undefined && !Array.isArray(lesson.videos)) {
      throw new Error(`Sheet "BaiHoc", dòng ${lesson.rowNumber}: Video bài (JSON) phải là một danh sách.`);
    }

    const rawStepVideos = parseJsonCell(lesson.stepVideosJson, 'BaiHoc', lesson.rowNumber);
    const normStepVideos = normalizeStepVideos(rawStepVideos, 'BaiHoc', lesson.rowNumber);
    if (normStepVideos.fixed) fixStats.lessonStepVideos += 1;
    lesson.stepVideos = normStepVideos.value;
  }

  const lessonMap = new Map();
  for (const lesson of lessons) {
    if (lesson.lessonKey) lessonMap.set(`${lesson.topicRef}|${lesson.lessonKey}`, lesson);
  }
  const activityKeysByLesson = new Map();
  const activityKeyAliasesByLesson = new Map();
  for (const activity of activities) {
    activity.topicRef = resolveTopicRef(activity, 'HoatDong');
    activity.lessonKey = String(activity.lessonKey || '').trim();
    if (!activity.lessonKey) throw new Error(`Sheet "HoatDong", dòng ${activity.rowNumber}: thiếu Mã bài.`);
    const lesson = lessonMap.get(`${activity.topicRef}|${activity.lessonKey}`);
    if (!lesson) throw new Error(`Sheet "HoatDong", dòng ${activity.rowNumber}: không tìm thấy Mã bài "${activity.lessonKey}" trong sheet BaiHoc.`);
    activity.lessonRef = lesson.rowRef;
    activity.label = String(activity.label || '').trim();
    if (!activity.label) throw new Error(`Sheet "HoatDong", dòng ${activity.rowNumber}: thiếu Tên hoạt động.`);

    const activityKeys = activityKeysByLesson.get(activity.lessonRef) || new Set();
    const keyAliases = activityKeyAliasesByLesson.get(activity.lessonRef) || new Map();
    const rawActivityKey = String(activity.activityKey || '').trim();
    let finalActivityKey = rawActivityKey || `activity-${activity.rowNumber}`;
    if (rawActivityKey && (!/^[a-z0-9][a-z0-9-_]*$/i.test(rawActivityKey) || rawActivityKey.length > 40)) {
      const baseSlug = slugifyActivityKey(rawActivityKey, activity.rowNumber);
      let candidate = baseSlug;
      let suffix = 2;
      while (activityKeys.has(candidate)) {
        const tail = `-${suffix}`;
        candidate = `${baseSlug.slice(0, 40 - tail.length)}${tail}`;
        suffix += 1;
      }
      finalActivityKey = candidate;
      keyAliases.set(rawActivityKey, finalActivityKey);
      fixStats.activityKey += 1;
    }
    if (activityKeys.has(finalActivityKey)) {
      throw new Error(`Sheet "HoatDong", dòng ${activity.rowNumber}: mã hoạt động bị trùng trong bài.`);
    }
    activityKeys.add(finalActivityKey);
    activityKeysByLesson.set(activity.lessonRef, activityKeys);
    activityKeyAliasesByLesson.set(activity.lessonRef, keyAliases);
    activity.activityKey = finalActivityKey;

    const normIcon = normalizeNodeIcon(activity.icon);
    if (normIcon.fixed) fixStats.activityIcon += 1;
    activity.icon = normIcon.value;
    activity.sortOrder = parseNumber(activity.sortOrder, 'HoatDong', activity.rowNumber);
    activity.active = parseBoolean(activity.active, 'HoatDong', activity.rowNumber);
    const normLock = normalizeLockMode(activity.lockMode);
    if (normLock.fixed) fixStats.activityLockMode += 1;
    activity.lockMode = normLock.value;

    const rawLevelConfigs = parseJsonCell(activity.levelConfigsJson, 'HoatDong', activity.rowNumber);
    const normLevelConfigs = normalizeLevelConfigs(rawLevelConfigs, activity.label, 'HoatDong', activity.rowNumber);
    if (normLevelConfigs.fixed) fixStats.activityLevelConfigs += 1;
    activity.levelConfigs = normLevelConfigs.value;

    const rawStepVideos = parseJsonCell(activity.stepVideosJson, 'HoatDong', activity.rowNumber);
    const normStepVideos = normalizeStepVideos(rawStepVideos, 'HoatDong', activity.rowNumber);
    if (normStepVideos.fixed) fixStats.activityStepVideos += 1;
    activity.stepVideos = normStepVideos.value;

    const rawExercises = parseJsonCell(activity.exercisesJson, 'HoatDong', activity.rowNumber);
    const normExercises = normalizeExercises(rawExercises, activity.label, 'HoatDong', activity.rowNumber);
    if (normExercises.fixed) fixStats.activityExercises += 1;
    activity.exercises = normExercises.value;
  }

  const questionKeys = new Set();
  for (const question of questions) {
    question.topicRef = resolveTopicRef(question, 'CauHoi');
    question.questionKey = String(question.questionKey || '').trim();
    if (question.questionKey && questionKeys.has(`${question.topicRef}|${question.questionKey}`)) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: Mã câu hỏi bị trùng.`);
    }
    if (question.questionKey) questionKeys.add(`${question.topicRef}|${question.questionKey}`);
    question.lessonKey = String(question.lessonKey || '').trim();
    question.nodeKey = String(question.nodeKey || '').trim();
    question.forTestOut = parseBoolean(question.forTestOut, 'CauHoi', question.rowNumber);
    if (question.lessonKey) {
      const lesson = lessonMap.get(`${question.topicRef}|${question.lessonKey}`);
      if (!lesson) {
        throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: không tìm thấy Mã bài "${question.lessonKey}" trong sheet BaiHoc.`);
      }
      question.lessonRef = lesson.rowRef;
      const keyAliases = activityKeyAliasesByLesson.get(question.lessonRef);
      if (question.nodeKey && keyAliases?.has(question.nodeKey)) {
        question.nodeKey = keyAliases.get(question.nodeKey);
      }
    }
    if (question.forTestOut === true && !question.lessonKey) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: câu kiểm tra vượt cần có Mã bài.`);
    }
    if (question.nodeKey && !question.lessonKey) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: cần có Mã bài khi gắn câu hỏi vào hoạt động.`);
    }
    const rawType = String(question.type || '').trim();
    const mappedType = QUESTION_TYPE_ALIASES[normalizeHeader(rawType)] || rawType;
    if (rawType && mappedType !== rawType) fixStats.questionType += 1;
    question.type = mappedType;

    const rawDifficulty = String(question.difficulty || '').trim();
    const mappedDifficulty = QUESTION_DIFFICULTY_ALIASES[normalizeHeader(rawDifficulty)] || rawDifficulty;
    if (rawDifficulty && mappedDifficulty !== rawDifficulty) fixStats.questionDifficulty += 1;
    question.difficulty = mappedDifficulty;

    const rawStatus = String(question.status || '').trim();
    const mappedStatus = QUESTION_STATUS_ALIASES[normalizeHeader(rawStatus)] || rawStatus;
    if (rawStatus && mappedStatus !== rawStatus) fixStats.questionStatus += 1;
    question.status = mappedStatus;

    question.prompt = String(question.prompt || '').trim();
    question.hint = String(question.hint || '').trim();
    question.explanation = String(question.explanation || '').trim();
    question.imageUrl = String(question.imageUrl || '').trim();
    const parsedAnswer = parseJsonCell(question.answerJson, 'CauHoi', question.rowNumber);
    if (!question.prompt) throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: thiếu Câu hỏi.`);
    if (!question.type || !question.difficulty) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: cần có Dạng câu và Độ khó.`);
    }
    if (!['mcq', 'truefalse', 'order', 'match', 'fill', 'sort', 'ribbon_sim'].includes(question.type)) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: dạng câu "${rawType}" không được hỗ trợ.`);
    }
    if (!['easy', 'medium', 'hard'].includes(question.difficulty)) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: độ khó "${rawDifficulty}" không hợp lệ.`);
    }
    if (parsedAnswer !== undefined && (!parsedAnswer || Array.isArray(parsedAnswer) || typeof parsedAnswer !== 'object')) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: Đáp án theo dạng (JSON) phải là một đối tượng.`);
    }
    const normAnswer = normalizeQuestionAnswer(question.type, parsedAnswer);
    if (normAnswer.fixed) fixStats.questionAnswer += 1;
    question.answer = normAnswer.value;
    const answer = question.answer;
    const invalidAnswer = !answer
      ? !question.questionKey
      : question.type === 'mcq'
      ? !Array.isArray(answer.options) || answer.options.length < 2 || !Number.isInteger(Number(answer.correctIndex))
        || Number(answer.correctIndex) < 0 || Number(answer.correctIndex) >= answer.options.length
      : question.type === 'truefalse'
        ? typeof answer.answerBool !== 'boolean'
        : question.type === 'order'
          ? !Array.isArray(answer.items) || answer.items.length < 3
          : question.type === 'match'
            ? !Array.isArray(answer.pairs) || answer.pairs.length < 2
            : question.type === 'fill'
              ? typeof answer.text !== 'string' || !/\{\{[^{}]+\}\}/.test(answer.text)
              : question.type === 'sort'
                ? !Array.isArray(answer.groups) || answer.groups.length < 2
                : !['word', 'excel', 'powerpoint'].includes(answer.app)
                  || !Array.isArray(answer.tabs)
                  || !answer.correctTabId
                  || !answer.correctCommandId;
    if (invalidAnswer) {
      throw new Error(`Sheet "CauHoi", dòng ${question.rowNumber}: Đáp án JSON không đủ hoặc không hợp lệ cho dạng "${question.type}".`);
    }
  }

  return {
    className: readGuideValue(XLSX, workbook, 'Lớp đích'),
    topics,
    lessons,
    activities,
    questions,
    autoFixes: buildAutoFixSummary(fixStats),
  };
}

function safeWorkbookFilename(name, suffix) {
  const safe = String(name || 'lop')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'lop';
  return `${suffix}-${safe}.xlsx`;
}

export {
  FORMAT_VERSION,
  SHEET_COLUMNS,
  createClassExportWorkbook,
  createClassTemplateWorkbook,
  parseClassWorkbook,
  safeWorkbookFilename,
};
