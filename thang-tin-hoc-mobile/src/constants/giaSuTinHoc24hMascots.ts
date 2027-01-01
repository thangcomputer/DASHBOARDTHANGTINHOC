import type { ImageSourcePropType } from 'react-native';

export const DEFAULT_GIASUTINHOC24H_MASCOT_ID = 'graduation';

export const LEGACY_MASCOT_ID_MAP: Record<string, string> = {
  dev_glasses: 'coder',
  astronaut_helmet: 'astronaut',
  'mos-crown': 'mos_crown',
};

export interface GiaSuTinHoc24hMascotMouth {
  cx: number;
  cy: number;
  w: number;
  h: number;
  skin: string;
}

export interface GiaSuTinHoc24hMascotItem {
  id: string;
  name: string;
  category: 'Phụ kiện Mascot';
  xpCost: number;
  source: ImageSourcePropType;
  isDefault: boolean;
  mouth: GiaSuTinHoc24hMascotMouth;
}

export const GIASUTINHOC24H_MASCOTS: GiaSuTinHoc24hMascotItem[] = [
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

const MASCOT_BY_ID = new Map(GIASUTINHOC24H_MASCOTS.map((item) => [item.id, item]));

export function normalizeGiaSuTinHoc24hMascotId(id?: string | null): string {
  const raw = String(id || '').trim();
  if (!raw) return DEFAULT_GIASUTINHOC24H_MASCOT_ID;
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return MASCOT_BY_ID.has(mapped) ? mapped : DEFAULT_GIASUTINHOC24H_MASCOT_ID;
}

export function normalizeOwnedGiaSuTinHoc24hMascotIds(list?: unknown): string[] {
  const result = [DEFAULT_GIASUTINHOC24H_MASCOT_ID];
  const seen = new Set(result);
  for (const entry of Array.isArray(list) ? list : []) {
    const normalized = normalizeGiaSuTinHoc24hMascotId(typeof entry === 'string' ? entry : '');
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function getGiaSuTinHoc24hMascotById(id?: string | null): GiaSuTinHoc24hMascotItem {
  const raw = String(id || '').trim();
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return MASCOT_BY_ID.get(mapped) || GIASUTINHOC24H_MASCOTS[0];
}

export const STAGE_BANNER_SEASONAL_MASCOT_SOURCES: Record<string, ImageSourcePropType> = {
  'seasonal:normal': require('../assets/mascots/seasonal/mascot-normal.png'),
  'seasonal:tet': require('../assets/mascots/seasonal/mascot-tet.png'),
  'seasonal:new-year': require('../assets/mascots/seasonal/mascot-new-year.png'),
  'seasonal:8-3': require('../assets/mascots/seasonal/mascot-8-3.png'),
  'seasonal:30-4': require('../assets/mascots/seasonal/mascot-flag.png'),
  'seasonal:2-9': require('../assets/mascots/seasonal/mascot-2-9.png'),
  'seasonal:trung-thu': require('../assets/mascots/seasonal/mascot-trung-thu.png'),
  'seasonal:19-11': require('../assets/mascots/seasonal/mascot-19-11.png'),
  'seasonal:20-11': require('../assets/mascots/seasonal/mascot-20-11.png'),
  'seasonal:noel': require('../assets/mascots/seasonal/mascot-noel.png'),
  'seasonal:van-hoa': require('../assets/mascots/seasonal/mascot-van-hoa.png'),
};

export function getStageBannerMascotSource(id?: string | null): ImageSourcePropType | null {
  const clean = String(id || '').trim();
  if (!clean) return null;
  if (STAGE_BANNER_SEASONAL_MASCOT_SOURCES[clean]) {
    return STAGE_BANNER_SEASONAL_MASCOT_SOURCES[clean];
  }
  const mapped = LEGACY_MASCOT_ID_MAP[clean] || clean;
  return MASCOT_BY_ID.get(mapped)?.source || null;
}
