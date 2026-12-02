import rawCatalog from '../../../shared/dailyPractice/xpShopCatalog.json';

export type XpShopBoostItem = {
  id: 'ice_shield' | 'double_xp_15m' | 'streak_recovery' | string;
  category: 'boost';
  name: string;
  price: number;
  accent: 'ice' | 'amber' | 'emerald' | string;
  durationMinutes?: number;
  description: string;
  effectLabel: string;
};

const CATALOG_ROWS = (Array.isArray(rawCatalog) ? rawCatalog : []) as Array<Record<string, unknown>>;

export const XP_SHOP_BOOST_ITEMS: XpShopBoostItem[] = CATALOG_ROWS
  .filter((item) => item && item.category === 'boost')
  .map((item) => ({
    id: String(item.id || ''),
    category: 'boost' as const,
    name: String(item.name || ''),
    price: Number(item.price) || 0,
    accent: String(item.accent || 'ice'),
    ...(typeof item.durationMinutes === 'number' ? { durationMinutes: item.durationMinutes } : {}),
    description: String(item.description || ''),
    effectLabel: String(item.effectLabel || ''),
  }));

export function getDoubleXpRemainingSeconds(
  doubleXpUntil?: string | number | null,
  nowMs = Date.now(),
): number {
  if (!doubleXpUntil) return 0;
  const endMs = typeof doubleXpUntil === 'number' ? doubleXpUntil : Date.parse(String(doubleXpUntil));
  if (!Number.isFinite(endMs) || endMs <= nowMs) return 0;
  return Math.max(0, Math.ceil((endMs - nowMs) / 1000));
}

export function canAffordShopItem(userXP: number, item?: { xpCost?: number; price?: number } | null): boolean {
  const xp = Math.max(0, Number(userXP) || 0);
  const price = Math.max(0, Number(item?.xpCost ?? item?.price) || 0);
  return Boolean(item) && xp >= price;
}

export function formatBoostCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
