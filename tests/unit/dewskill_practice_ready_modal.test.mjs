import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('Web DewSkill PracticeReadyModal matches countdown ring, balanced copy, and priority CTAs while isolating Center', () => {
  const src = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/PracticeReadyModal.jsx'),
    'utf8',
  );

  // Scoped strictly to DewSkill ([data-theme="dewskill"]) without modifying Center branch
  assert.match(src, /const isDewSkill = isDewSkillAccount\(\)/);
  assert.match(src, /if \(isDewSkill\)/);
  assert.match(src, /data-theme="dewskill"/);

  // Modal container & 3s SVG mascot countdown ring
  assert.match(src, /max-w-\[380px\]/);
  assert.match(src, /rounded-\[28px\]/);
  assert.match(src, /border-green-200\/80/);
  assert.match(src, /h-28 w-28/);
  assert.match(src, /stroke="#22C55E"/);
  assert.match(src, /strokeLinecap="round"/);
  assert.match(src, /strokeDashoffset=\{ringDashOffset\}/);
  assert.match(src, /<DewSkillMascotAvatar/);
  assert.match(src, /mix-blend-multiply/);
  assert.match(src, /-bottom-1\.5.*bg-green-600/);

  // Title, balanced description (no orphan "XP."), and thin progress bar
  assert.match(src, /Ôn lại bài đã qua hoàn toàn miễn phí, không trừ XP\./);
  assert.match(src, /max-w-\[270px\].*\[text-wrap:balance\]/);
  assert.match(src, /Tự động bắt đầu sau \$\{secondsLeft\} giây\.\.\./);
  assert.match(src, /bg-gradient-to-r from-\[#4ADE80\] to-\[#16A34A\] transition-all duration-1000 ease-linear/);

  // Primary CTA button ("Vào ôn ngay →") + lightweight "Để sau" text button
  assert.match(src, /dew-btn-droplet-primary/);
  assert.match(src, /Vào ôn ngay →/);
  assert.match(src, /onClick=\{handleStartNow\}/);
  assert.match(src, /text-slate-500 transition hover:text-slate-800/);
  assert.match(src, /Để sau/);

  // Center modal fallback remains intact
  assert.match(src, /data-theme=\{getDewSkillThemeAttr\(\)\}/);
});

test('Mobile DewSkill StakeSessionConfirm syncs SVG countdown ring, primary CTA, and isolates Center accounts', () => {
  const src = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'),
    'utf8',
  );

  // Isolated strictly via isFreePortalMenu(user)
  assert.match(src, /const isDewSkill = isFreePortalMenu\(user\)/);
  assert.match(src, /if \(isDewSkill\)/);

  // SVG countdown ring around DewSkillMascotAvatar + bottom seconds badge
  assert.match(src, /stroke="#22C55E"/);
  assert.match(src, /strokeLinecap="round"/);
  assert.match(src, /strokeDashoffset=\{ringDashOffset\}/);
  assert.match(src, /<DewSkillMascotAvatar size=\{82\} userId=\{user\?\.id\} \/>/);

  // Balanced review description, thin countdown bar, primary DewButton CTA, lightweight Để sau
  assert.match(src, /Ôn lại bài đã qua hoàn toàn miễn phí,\\nkhông trừ XP\./);
  assert.match(src, /Tự động bắt đầu sau \$\{secLeft\} giây\.\.\./);
  assert.match(src, /colors=\{\['#4ADE80', '#16A34A'\]\}/);
  assert.match(src, /Vào ôn ngay →/);
  assert.match(src, /onPress=\{handleStartNow\}/);
  assert.match(src, /color: '#64748B'.*Để sau/);
});
