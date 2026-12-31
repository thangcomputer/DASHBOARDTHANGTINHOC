/** "Để sau" cho thẻ đánh giá: ẩn vài ngày rồi nhắc lại, chỉ lưu trên máy này. */
export const MILESTONE_SNOOZE_DAYS = 3;

const snoozeKey = (studentId, milestone) => `thvp_milestoneSnooze_${String(studentId || 'unknown')}_${milestone}`;

export function isMilestoneSnoozed(studentId, milestone, now = Date.now(), storage = globalThis.localStorage) {
  try {
    return Number(storage?.getItem(snoozeKey(studentId, milestone)) || 0) > now;
  } catch {
    return false;
  }
}

export function snoozeMilestone(studentId, milestone, now = Date.now(), storage = globalThis.localStorage) {
  try {
    storage?.setItem(snoozeKey(studentId, milestone), String(now + MILESTONE_SNOOZE_DAYS * 86_400_000));
  } catch { /* bỏ qua: máy không cho lưu thì lần sau nhắc lại */ }
}
