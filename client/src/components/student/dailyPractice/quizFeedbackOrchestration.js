import { COMBO_CELEBRATION_TIERS } from '../../../../../shared/dailyPractice/comboCelebration.mjs';

/** Combo milestones - celebration overlay, không lặp mỗi 3 câu. */
export { COMBO_CELEBRATION_TIERS };

export function shouldShowComboCelebration(nextCombo) {
  return COMBO_CELEBRATION_TIERS.includes(nextCombo);
}

/**
 * Map trạng thái mascot theo đúng/sai và số lần sai trên cùng câu (official + ôn lại).
 */
export function resolveFeedbackMascotEmotion({ isCorrect, wrongTryCount = 0 }) {
  if (isCorrect) return 'correct';
  if (wrongTryCount >= 4) return 'learning';
  if (wrongTryCount >= 3) return 'learning';
  if (wrongTryCount >= 2) return 'thinking';
  if (wrongTryCount >= 1) return 'incorrect';
  return 'incorrect';
}

export { resolveWrongEncouragement, shouldNudgeHintButton } from '../../../../../shared/dailyPractice/quizWrongEncouragement.mjs';

export function shouldSuppressWrongShake(wrongTryCount) {
  return wrongTryCount >= 4;
}
