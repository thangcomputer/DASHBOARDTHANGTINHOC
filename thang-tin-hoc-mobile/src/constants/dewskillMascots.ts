import type { ImageSourcePropType } from 'react-native';

export const DEFAULT_DEWSKILL_MASCOT_ID = 'graduation';

export const LEGACY_MASCOT_ID_MAP: Record<string, string> = {
  dev_glasses: 'coder',
  astronaut_helmet: 'astronaut',
  'mos-crown': 'mos_crown',
};

export interface DewSkillMascotMouth {
  cx: number;
  cy: number;
  w: number;
  h: number;
  skin: string;
}

export interface DewSkillMascotItem {
  id: string;
  name: string;
  category: 'Phụ kiện Mascot';
  xpCost: number;
  source: ImageSourcePropType;
  isDefault: boolean;
  mouth: DewSkillMascotMouth;
}

export const DEWSKILL_MASCOTS: DewSkillMascotItem[] = [
  {
    id: 'graduation',
    name: 'Mũ Tốt nghiệp',
    category: 'Phụ kiện Mascot',
    xpCost: 0,
    source: require('../assets/mascots/mascot-graduation.png'),
    isDefault: true,
    mouth: { cx: 49.8, cy: 63.9, w: 10.2, h: 6.2, skin: '#B0E038' },
  },
  {
    id: 'coder',
    name: 'Kính Lập trình viên',
    category: 'Phụ kiện Mascot',
    xpCost: 150,
    source: require('../assets/mascots/mascot-coder.png'),
    isDefault: false,
    mouth: { cx: 47.2, cy: 60.6, w: 12.8, h: 8.6, skin: '#52B218' },
  },
  {
    id: 'astronaut',
    name: 'Mũ Phi hành gia',
    category: 'Phụ kiện Mascot',
    xpCost: 200,
    source: require('../assets/mascots/mascot-astronaut.png'),
    isDefault: false,
    mouth: { cx: 41.2, cy: 51.5, w: 9.8, h: 5.4, skin: '#A4D672' },
  },
  {
    id: 'gaming',
    name: 'Tai nghe Gaming',
    category: 'Phụ kiện Mascot',
    xpCost: 250,
    source: require('../assets/mascots/mascot-gaming.png'),
    isDefault: false,
    mouth: { cx: 50.0, cy: 62.9, w: 10.4, h: 6.4, skin: '#9ED838' },
  },
  {
    id: 'superhero',
    name: 'Áo choàng Siêu anh hùng',
    category: 'Phụ kiện Mascot',
    xpCost: 350,
    source: require('../assets/mascots/mascot-superhero.png'),
    isDefault: false,
    mouth: { cx: 50.0, cy: 53.7, w: 10.2, h: 5.4, skin: '#81C030' },
  },
  {
    id: 'mos_crown',
    name: 'Vương miện Cao thủ MOS',
    category: 'Phụ kiện Mascot',
    xpCost: 400,
    source: require('../assets/mascots/mascot-mos-crown.png'),
    isDefault: false,
    mouth: { cx: 50.0, cy: 62.5, w: 14.4, h: 8.8, skin: '#82C83E' },
  },
];

const MASCOT_BY_ID = new Map(DEWSKILL_MASCOTS.map((item) => [item.id, item]));

export function normalizeDewSkillMascotId(id?: string | null): string {
  const raw = String(id || '').trim();
  if (!raw) return DEFAULT_DEWSKILL_MASCOT_ID;
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return MASCOT_BY_ID.has(mapped) ? mapped : DEFAULT_DEWSKILL_MASCOT_ID;
}

export function normalizeOwnedDewSkillMascotIds(list?: unknown): string[] {
  const result = [DEFAULT_DEWSKILL_MASCOT_ID];
  const seen = new Set(result);
  for (const entry of Array.isArray(list) ? list : []) {
    const normalized = normalizeDewSkillMascotId(typeof entry === 'string' ? entry : '');
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function getDewSkillMascotById(id?: string | null): DewSkillMascotItem {
  const raw = String(id || '').trim();
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return MASCOT_BY_ID.get(mapped) || DEWSKILL_MASCOTS[0];
}
