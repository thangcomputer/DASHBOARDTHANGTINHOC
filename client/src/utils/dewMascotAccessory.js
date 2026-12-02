import { useEffect, useState } from 'react';
import {
  DEFAULT_DEWSKILL_MASCOT_ID,
  getDewSkillMascotById,
  normalizeDewSkillMascotId,
  normalizeOwnedDewSkillMascotIds,
} from '../constants/dewskillMascots';

export const DEWSKILL_MASCOT_ACCESSORY_KEY = 'dewskill_equipped_mascot_accessory';
export const DEWSKILL_MASCOT_STATE_PREFIX = 'dewskill_mascot_state_';
export const DEWSKILL_MASCOT_ACCESSORY_EVENT = 'dewskill:mascot-accessory-changed';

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

export function getDewSkillMascotStorageKey(userId = '') {
  const uid = String(userId || '').trim() || resolveCurrentStudentId();
  return `${DEWSKILL_MASCOT_STATE_PREFIX}${uid}`;
}

export function getDewSkillMascotState(userId = '') {
  const fallback = {
    ownedMascotIds: [DEFAULT_DEWSKILL_MASCOT_ID],
    equippedMascotId: DEFAULT_DEWSKILL_MASCOT_ID,
  };
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(getDewSkillMascotStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      const ownedMascotIds = normalizeOwnedDewSkillMascotIds(parsed?.ownedMascotIds);
      const candidateEquipped = normalizeDewSkillMascotId(parsed?.equippedMascotId);
      const equippedMascotId = ownedMascotIds.includes(candidateEquipped)
        ? candidateEquipped
        : DEFAULT_DEWSKILL_MASCOT_ID;
      return { ownedMascotIds, equippedMascotId };
    }
    const legacyEquipped = String(localStorage.getItem(DEWSKILL_MASCOT_ACCESSORY_KEY) || '').trim();
    if (legacyEquipped) {
      const normalized = normalizeDewSkillMascotId(legacyEquipped);
      return {
        ownedMascotIds: normalizeOwnedDewSkillMascotIds([normalized]),
        equippedMascotId: normalized,
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function setDewSkillMascotState(patch = {}, userId = '') {
  const prev = getDewSkillMascotState(userId);
  const ownedMascotIds = Array.isArray(patch?.ownedMascotIds)
    ? normalizeOwnedDewSkillMascotIds(patch.ownedMascotIds)
    : Array.isArray(patch?.ownedMascotAccessories)
      ? normalizeOwnedDewSkillMascotIds(patch.ownedMascotAccessories)
      : prev.ownedMascotIds;

  const hasEquippedPatch = typeof patch?.equippedMascotId === 'string'
    || typeof patch?.equippedMascotAccessory === 'string';
  const rawEquipped = typeof patch?.equippedMascotId === 'string'
    ? patch.equippedMascotId
    : typeof patch?.equippedMascotAccessory === 'string'
      ? patch.equippedMascotAccessory
      : prev.equippedMascotId;
  const candidateEquipped = normalizeDewSkillMascotId(hasEquippedPatch ? rawEquipped : prev.equippedMascotId);
  const equippedMascotId = ownedMascotIds.includes(candidateEquipped)
    ? candidateEquipped
    : DEFAULT_DEWSKILL_MASCOT_ID;

  const next = { ownedMascotIds, equippedMascotId };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getDewSkillMascotStorageKey(userId), JSON.stringify(next));
      localStorage.setItem(DEWSKILL_MASCOT_ACCESSORY_KEY, equippedMascotId);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEWSKILL_MASCOT_ACCESSORY_EVENT, {
        detail: { ...next, accessoryId: equippedMascotId },
      }));
    }
  } catch {
    /* ignore storage error */
  }
  return next;
}

export function getOwnedMascotIds(userId = '') {
  return getDewSkillMascotState(userId).ownedMascotIds;
}

export function getEquippedMascotId(userId = '') {
  return getDewSkillMascotState(userId).equippedMascotId;
}

export function getEquippedMascotAccessory() {
  return getEquippedMascotId();
}

export function setEquippedMascotAccessory(accessoryId = '') {
  const next = setDewSkillMascotState({ equippedMascotId: accessoryId || DEFAULT_DEWSKILL_MASCOT_ID });
  return next.equippedMascotId;
}

export function useDewSkillMascotState(userId = '') {
  const [state, setState] = useState(() => getDewSkillMascotState(userId));

  useEffect(() => {
    setState(getDewSkillMascotState(userId));
    const sync = (event) => {
      if (event?.detail && typeof event.detail.equippedMascotId === 'string') {
        setState({
          ownedMascotIds: normalizeOwnedDewSkillMascotIds(event.detail.ownedMascotIds),
          equippedMascotId: normalizeDewSkillMascotId(event.detail.equippedMascotId),
        });
        return;
      }
      setState(getDewSkillMascotState(userId));
    };
    window.addEventListener(DEWSKILL_MASCOT_ACCESSORY_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DEWSKILL_MASCOT_ACCESSORY_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [userId]);

  return {
    ...state,
    mascot: getDewSkillMascotById(state.equippedMascotId),
  };
}

export function useDewMascotAccessory() {
  return useDewSkillMascotState().equippedMascotId;
}
