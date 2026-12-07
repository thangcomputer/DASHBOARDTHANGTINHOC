import { useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_DEWSKILL_MASCOT_ID,
  getDewSkillMascotById,
  normalizeDewSkillMascotId,
  normalizeOwnedDewSkillMascotIds,
  type DewSkillMascotItem,
} from '../constants/dewskillMascots';

export const DEWSKILL_MASCOT_STATE_CHANGED_EVENT = 'dewskill:mascot-state-changed';
const STORAGE_PREFIX = 'dewskill_mascot_state_';

export type DewSkillMascotState = {
  ownedMascotIds: string[];
  equippedMascotId: string;
};

let activeUserId = 'default';
let memoryState: DewSkillMascotState = {
  ownedMascotIds: [DEFAULT_DEWSKILL_MASCOT_ID],
  equippedMascotId: DEFAULT_DEWSKILL_MASCOT_ID,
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
}): DewSkillMascotState {
  const rawOwned = Array.isArray(patch.ownedMascotIds)
    ? patch.ownedMascotIds
    : Array.isArray(patch.ownedMascotAccessories)
      ? patch.ownedMascotAccessories
      : memoryState.ownedMascotIds;
  const ownedMascotIds = normalizeOwnedDewSkillMascotIds(rawOwned);

  const hasEquippedPatch = typeof patch.equippedMascotId === 'string'
    || typeof patch.equippedMascotAccessory === 'string';
  const rawEquipped = typeof patch.equippedMascotId === 'string'
    ? patch.equippedMascotId
    : typeof patch.equippedMascotAccessory === 'string'
      ? patch.equippedMascotAccessory
      : memoryState.equippedMascotId;
  const candidate = normalizeDewSkillMascotId(hasEquippedPatch ? rawEquipped : memoryState.equippedMascotId);
  const equippedMascotId = ownedMascotIds.includes(candidate)
    ? candidate
    : DEFAULT_DEWSKILL_MASCOT_ID;

  return { ownedMascotIds, equippedMascotId };
}

let hydratedUserId: string | null = null;

export async function hydrateDewSkillMascotCache(userId?: string | null): Promise<DewSkillMascotState> {
  const key = resolveUserKey(userId);
  if (hydratedUserId === key) return memoryState;
  hydratedUserId = key;
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DewSkillMascotState>;
      memoryState = sanitizeState(parsed);
      DeviceEventEmitter.emit(DEWSKILL_MASCOT_STATE_CHANGED_EVENT, memoryState);
    }
  } catch {
    hydratedUserId = null;
    /* ignore cache read error */
  }
  return memoryState;
}

export function setDewSkillMascotState(
  patch: {
    ownedMascotIds?: unknown;
    ownedMascotAccessories?: unknown;
    equippedMascotId?: unknown;
    equippedMascotAccessory?: unknown;
  },
  userId?: string | null,
): DewSkillMascotState {
  const next = sanitizeState(patch);
  memoryState = next;
  const key = resolveUserKey(userId);
  hydratedUserId = key;
  void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  DeviceEventEmitter.emit(DEWSKILL_MASCOT_STATE_CHANGED_EVENT, next);
  return next;
}

export function getDewSkillMascotState(): DewSkillMascotState {
  return memoryState;
}

export function useDewSkillMascotState(userId?: string | null): DewSkillMascotState & { mascot: DewSkillMascotItem } {
  const [state, setState] = useState<DewSkillMascotState>(() => memoryState);

  useEffect(() => {
    if (userId) {
      void hydrateDewSkillMascotCache(userId);
    }
    setState(memoryState);
    const sub = DeviceEventEmitter.addListener(
      DEWSKILL_MASCOT_STATE_CHANGED_EVENT,
      (next: DewSkillMascotState) => {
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
    mascot: getDewSkillMascotById(state.equippedMascotId),
  };
}
