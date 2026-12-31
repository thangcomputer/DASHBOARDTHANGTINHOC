import { useEffect, useState } from 'react';
import {
  DEFAULT_GIASUTINHOC24H_MASCOT_ID,
  getGiaSuTinHoc24hMascotById,
  normalizeGiaSuTinHoc24hMascotId,
  normalizeOwnedGiaSuTinHoc24hMascotIds,
} from '../constants/giaSuTinHoc24hMascots';

export const GIASUTINHOC24H_MASCOT_ACCESSORY_KEY = 'dewskill_equipped_mascot_accessory';
export const GIASUTINHOC24H_MASCOT_STATE_PREFIX = 'dewskill_mascot_state_';
export const GIASUTINHOC24H_MASCOT_ACCESSORY_EVENT = 'dewskill:mascot-accessory-changed';

function resolveCurrentStudentId() {
  try {
    if (typeof localStorage === 'undefined') return 'default';
    const raw = localStorage.getItem('student_user');
    if (!raw) return 'default';
    const parsed = JSON.parse(raw);
    const id = String(parsed?.id || parsed?._id || parsed?.phone || '').trim();
    return id || 'default';
  } catch {
    return 'default';
  }
}

export function getGiaSuTinHoc24hMascotStorageKey(userId = '') {
  const uid = String(userId || '').trim() || resolveCurrentStudentId();
  return `${GIASUTINHOC24H_MASCOT_STATE_PREFIX}${uid}`;
}

export function getGiaSuTinHoc24hMascotState(userId = '') {
  const fallback = {
    ownedMascotIds: [DEFAULT_GIASUTINHOC24H_MASCOT_ID],
    equippedMascotId: DEFAULT_GIASUTINHOC24H_MASCOT_ID,
  };
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(getGiaSuTinHoc24hMascotStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      const ownedMascotIds = normalizeOwnedGiaSuTinHoc24hMascotIds(parsed?.ownedMascotIds);
      const candidateEquipped = normalizeGiaSuTinHoc24hMascotId(parsed?.equippedMascotId);
      const equippedMascotId = ownedMascotIds.includes(candidateEquipped)
        ? candidateEquipped
        : DEFAULT_GIASUTINHOC24H_MASCOT_ID;
      return { ownedMascotIds, equippedMascotId };
    }
    const legacyEquipped = String(localStorage.getItem(GIASUTINHOC24H_MASCOT_ACCESSORY_KEY) || '').trim();
    if (legacyEquipped) {
      const normalized = normalizeGiaSuTinHoc24hMascotId(legacyEquipped);
      return {
        ownedMascotIds: normalizeOwnedGiaSuTinHoc24hMascotIds([normalized]),
        equippedMascotId: normalized,
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function setGiaSuTinHoc24hMascotState(patch = {}, userId = '') {
  const prev = getGiaSuTinHoc24hMascotState(userId);
  const ownedMascotIds = Array.isArray(patch?.ownedMascotIds)
    ? normalizeOwnedGiaSuTinHoc24hMascotIds(patch.ownedMascotIds)
    : Array.isArray(patch?.ownedMascotAccessories)
      ? normalizeOwnedGiaSuTinHoc24hMascotIds(patch.ownedMascotAccessories)
      : prev.ownedMascotIds;

  const hasEquippedPatch = typeof patch?.equippedMascotId === 'string'
    || typeof patch?.equippedMascotAccessory === 'string';
  const rawEquipped = typeof patch?.equippedMascotId === 'string'
    ? patch.equippedMascotId
    : typeof patch?.equippedMascotAccessory === 'string'
      ? patch.equippedMascotAccessory
      : prev.equippedMascotId;
  const candidateEquipped = normalizeGiaSuTinHoc24hMascotId(hasEquippedPatch ? rawEquipped : prev.equippedMascotId);
  const equippedMascotId = ownedMascotIds.includes(candidateEquipped)
    ? candidateEquipped
    : DEFAULT_GIASUTINHOC24H_MASCOT_ID;

  const next = { ownedMascotIds, equippedMascotId };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getGiaSuTinHoc24hMascotStorageKey(userId), JSON.stringify(next));
      localStorage.setItem(GIASUTINHOC24H_MASCOT_ACCESSORY_KEY, equippedMascotId);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(GIASUTINHOC24H_MASCOT_ACCESSORY_EVENT, {
        detail: { ...next, accessoryId: equippedMascotId },
      }));
    }
  } catch {
    /* ignore storage error */
  }
  return next;
}

export function getOwnedMascotIds(userId = '') {
  return getGiaSuTinHoc24hMascotState(userId).ownedMascotIds;
}

export function getEquippedMascotId(userId = '') {
  return getGiaSuTinHoc24hMascotState(userId).equippedMascotId;
}

export function getEquippedMascotAccessory() {
  return getEquippedMascotId();
}

export function setEquippedMascotAccessory(accessoryId = '') {
  const next = setGiaSuTinHoc24hMascotState({ equippedMascotId: accessoryId || DEFAULT_GIASUTINHOC24H_MASCOT_ID });
  return next.equippedMascotId;
}

export function useGiaSuTinHoc24hMascotState(userId = '') {
  const [state, setState] = useState(() => getGiaSuTinHoc24hMascotState(userId));

  useEffect(() => {
    setState(getGiaSuTinHoc24hMascotState(userId));
    const sync = (event) => {
      if (event?.detail && typeof event.detail.equippedMascotId === 'string') {
        setState({
          ownedMascotIds: normalizeOwnedGiaSuTinHoc24hMascotIds(event.detail.ownedMascotIds),
          equippedMascotId: normalizeGiaSuTinHoc24hMascotId(event.detail.equippedMascotId),
        });
        return;
      }
      setState(getGiaSuTinHoc24hMascotState(userId));
    };
    window.addEventListener(GIASUTINHOC24H_MASCOT_ACCESSORY_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(GIASUTINHOC24H_MASCOT_ACCESSORY_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [userId]);

  return {
    ...state,
    mascot: getGiaSuTinHoc24hMascotById(state.equippedMascotId),
  };
}

export function useDewMascotAccessory() {
  return useGiaSuTinHoc24hMascotState().equippedMascotId;
}
