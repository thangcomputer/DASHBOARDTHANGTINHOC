export const DEFAULT_GIASUTINHOC24H_MASCOT_ID = 'graduation';
export const DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE = '/assets/mascots/mascot-graduation.png';

export const LEGACY_MASCOT_ID_MAP = Object.freeze({
  dev_glasses: 'coder',
  astronaut_helmet: 'astronaut',
  'mos-crown': 'mos_crown',
});

export const GIASUTINHOC24H_MASCOTS = [
  {
    id: 'graduation',
    name: 'Mũ Tốt nghiệp',
    category: 'Phụ kiện Mascot',
    xpCost: 0,
    image: '/assets/mascots/mascot-graduation.png',
    isDefault: true,
    mouth: { cx: 49.8, cy: 63.9, w: 10.2, h: 6.2, skin: '#B0E038' },
  },
  {
    id: 'coder',
    name: 'Kính Lập trình viên',
    category: 'Phụ kiện Mascot',
    xpCost: 150,
    image: '/assets/mascots/mascot-coder.png',
    isDefault: false,
    mouth: { cx: 47.2, cy: 60.6, w: 12.8, h: 8.6, skin: '#52B218' },
  },
  {
    id: 'astronaut',
    name: 'Mũ Phi hành gia',
    category: 'Phụ kiện Mascot',
    xpCost: 200,
    image: '/assets/mascots/mascot-astronaut.png',
    isDefault: false,
    mouth: { cx: 41.2, cy: 51.5, w: 9.8, h: 5.4, skin: '#A4D672' },
  },
  {
    id: 'gaming',
    name: 'Tai nghe Gaming',
    category: 'Phụ kiện Mascot',
    xpCost: 250,
    image: '/assets/mascots/mascot-gaming.png',
    isDefault: false,
    mouth: { cx: 50.0, cy: 62.9, w: 10.4, h: 6.4, skin: '#9ED838' },
  },
  {
    id: 'superhero',
    name: 'Áo choàng Siêu anh hùng',
    category: 'Phụ kiện Mascot',
    xpCost: 350,
    image: '/assets/mascots/mascot-superhero.png',
    isDefault: false,
    mouth: { cx: 50.0, cy: 53.7, w: 10.2, h: 5.4, skin: '#81C030' },
  },
  {
    id: 'mos_crown',
    name: 'Vương miện Cao thủ MOS',
    category: 'Phụ kiện Mascot',
    xpCost: 400,
    image: '/assets/mascots/mascot-mos-crown.png',
    isDefault: false,
    mouth: { cx: 50.0, cy: 62.5, w: 14.4, h: 8.8, skin: '#82C83E' },
  },
];

const MASCOT_BY_ID = new Map(GIASUTINHOC24H_MASCOTS.map((item) => [item.id, item]));

export function normalizeGiaSuTinHoc24hMascotId(id) {
  const raw = String(id || '').trim();
  if (!raw) return DEFAULT_GIASUTINHOC24H_MASCOT_ID;
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return MASCOT_BY_ID.has(mapped) ? mapped : DEFAULT_GIASUTINHOC24H_MASCOT_ID;
}

export function normalizeOwnedGiaSuTinHoc24hMascotIds(list = []) {
  const result = [DEFAULT_GIASUTINHOC24H_MASCOT_ID];
  const seen = new Set(result);
  for (const entry of Array.isArray(list) ? list : []) {
    const normalized = normalizeGiaSuTinHoc24hMascotId(entry);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function getGiaSuTinHoc24hMascotById(id) {
  const raw = String(id || '').trim();
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return MASCOT_BY_ID.get(mapped) || GIASUTINHOC24H_MASCOTS[0];
}
