import { useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_GIASUTINHOC24H_MASCOT_ID,
  getGiaSuTinHoc24hMascotById,
  normalizeGiaSuTinHoc24hMascotId,
  normalizeOwnedGiaSuTinHoc24hMascotIds,
  type GiaSuTinHoc24hMascotItem,
} from '../constants/giaSuTinHoc24hMascots';

export const GIASUTINHOC24H_MASCOT_STATE_CHANGED_EVENT = 'dewskill:mascot-state-changed';
const STORAGE_PREFIX = 'dewskill_mascot_state_';

export type GiaSuTinHoc24hMascotState = {
  ownedMascotIds: string[];
  equippedMascotId: string;
};

let activeUserId = 'default';
let memoryState: GiaSuTinHoc24hMascotState = {
  ownedMascotIds: [DEFAULT_GIASUTINHOC24H_MASCOT_ID],
  equippedMascotId: DEFAULT_GIASUTINHOC24H_MASCOT_ID,
};

function resolveUserKey(userId?: string | null): string {
  const clean = String(userId || '').trim();
  if (clean) {
    activeUserId = clean;
  }
  return `${STORAGE_PREFIX}${activeUserId || 'default'}`;
}

function sanitizeState(patch: {
  ownedMascotIds?: unknown;
  ownedMascotAccessories?: unknown;
  equippedMascotId?: unknown;
  equippedMascotAccessory?: unknown;
}): GiaSuTinHoc24hMascotState {
  const rawOwned = Array.isArray(patch.ownedMascotIds)
    ? patch.ownedMascotIds
    : Array.isArray(patch.ownedMascotAccessories)
      ? patch.ownedMascotAccessories
      : memoryState.ownedMascotIds;
  const ownedMascotIds = normalizeOwnedGiaSuTinHoc24hMascotIds(rawOwned);

  const hasEquippedPatch = typeof patch.equippedMascotId === 'string'
    || typeof patch.equippedMascotAccessory === 'string';
  const rawEquipped = typeof patch.equippedMascotId === 'string'
    ? patch.equippedMascotId
    : typeof patch.equippedMascotAccessory === 'string'
      ? patch.equippedMascotAccessory
      : memoryState.equippedMascotId;
  const candidate = normalizeGiaSuTinHoc24hMascotId(hasEquippedPatch ? rawEquipped : memoryState.equippedMascotId);
  const equippedMascotId = ownedMascotIds.includes(candidate)
    ? candidate
    : DEFAULT_GIASUTINHOC24H_MASCOT_ID;

  return { ownedMascotIds, equippedMascotId };
}

let hydratedUserId: string | null = null;

export async function hydrateGiaSuTinHoc24hMascotCache(userId?: string | null): Promise<GiaSuTinHoc24hMascotState> {
  const key = resolveUserKey(userId);
  if (hydratedUserId === key) return memoryState;
  hydratedUserId = key;
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GiaSuTinHoc24hMascotState>;
      memoryState = sanitizeState(parsed);
      DeviceEventEmitter.emit(GIASUTINHOC24H_MASCOT_STATE_CHANGED_EVENT, memoryState);
    }
  } catch {
    hydratedUserId = null;
    /* ignore cache read error */
  }
  return memoryState;
}

export function setGiaSuTinHoc24hMascotState(
  patch: {
    ownedMascotIds?: unknown;
    ownedMascotAccessories?: unknown;
    equippedMascotId?: unknown;
    equippedMascotAccessory?: unknown;
  },
  userId?: string | null,
): GiaSuTinHoc24hMascotState {
  const next = sanitizeState(patch);
  memoryState = next;
  const key = resolveUserKey(userId);
  hydratedUserId = key;
  void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  DeviceEventEmitter.emit(GIASUTINHOC24H_MASCOT_STATE_CHANGED_EVENT, next);
  return next;
}

export function getGiaSuTinHoc24hMascotState(): GiaSuTinHoc24hMascotState {
  return memoryState;
}

export function useGiaSuTinHoc24hMascotState(userId?: string | null): GiaSuTinHoc24hMascotState & { mascot: GiaSuTinHoc24hMascotItem } {
  const [state, setState] = useState<GiaSuTinHoc24hMascotState>(() => memoryState);

  useEffect(() => {
    if (userId) {
      void hydrateGiaSuTinHoc24hMascotCache(userId);
    }
    setState(memoryState);
    const sub = DeviceEventEmitter.addListener(
      GIASUTINHOC24H_MASCOT_STATE_CHANGED_EVENT,
      (next: GiaSuTinHoc24hMascotState) => {
        if (next && typeof next.equippedMascotId === 'string') {
          setState(next);
        }
      },
    );
    return () => {
      sub.remove();
    };
  }, [userId]);

  return {
    ...state,
    mascot: getGiaSuTinHoc24hMascotById(state.equippedMascotId),
  };
}
