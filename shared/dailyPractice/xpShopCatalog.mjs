import XP_SHOP_CATALOG from './xpShopCatalog.json' with { type: 'json' };

export const DEFAULT_MASCOT_ID = 'graduation';

export const LEGACY_MASCOT_ID_MAP = Object.freeze({
  dev_glasses: 'coder',
  astronaut_helmet: 'astronaut',
  'mos-crown': 'mos_crown',
});

export const XP_SHOP_ITEMS = XP_SHOP_CATALOG;
export const XP_SHOP_BOOST_ITEMS = XP_SHOP_ITEMS.filter((item) => item.category === 'boost');
export const XP_SHOP_ACCESSORY_ITEMS = XP_SHOP_ITEMS.filter((item) => item.category === 'accessory');

const VALID_MASCOT_IDS = new Set(XP_SHOP_ACCESSORY_ITEMS.map((item) => item.id));

export function normalizeMascotId(id) {
  const raw = String(id || '').trim();
  if (!raw) return DEFAULT_MASCOT_ID;
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return VALID_MASCOT_IDS.has(mapped) ? mapped : DEFAULT_MASCOT_ID;
}

export function normalizeOwnedMascotIds(list = []) {
  const result = [DEFAULT_MASCOT_ID];
  const seen = new Set(result);
  for (const entry of Array.isArray(list) ? list : []) {
    const normalized = normalizeMascotId(entry);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function getXpShopItem(itemId) {
  const raw = String(itemId || '').trim();
  if (!raw) return null;
  const direct = XP_SHOP_ITEMS.find((item) => item.id === raw);
  if (direct) return direct;
  const mapped = LEGACY_MASCOT_ID_MAP[raw];
  return mapped ? (XP_SHOP_ITEMS.find((item) => item.id === mapped) || null) : null;
}

export function getDoubleXpRemainingSeconds(doubleXpUntil, nowMs = Date.now()) {
  if (!doubleXpUntil) return 0;
  const endMs = typeof doubleXpUntil === 'number' ? doubleXpUntil : Date.parse(String(doubleXpUntil));
  if (!Number.isFinite(endMs) || endMs <= nowMs) return 0;
  return Math.max(0, Math.ceil((endMs - nowMs) / 1000));
}

export function isDoubleXpActive(doubleXpUntil, nowMs = Date.now()) {
  return getDoubleXpRemainingSeconds(doubleXpUntil, nowMs) > 0;
}

export function canAffordShopItem(userXP, item) {
  const xp = Math.max(0, Number(userXP) || 0);
  const price = Math.max(0, Number(item?.xpCost ?? item?.price) || 0);
  return Boolean(item) && xp >= price;
}
