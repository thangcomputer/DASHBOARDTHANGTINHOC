import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const WEB_ICON = path.join(rootDir, 'client', 'src', 'components', 'giasutinhoc24h', 'RankBadgeIcon.jsx');
const MOBILE_ICON = path.join(rootDir, 'thang-tin-hoc-mobile', 'src', 'components', 'giasutinhoc24h', 'RankBadgeIcon.tsx');
const WEB_CARD = path.join(rootDir, 'client', 'src', 'components', 'student', 'LearningLeaderboardCard.jsx');
const MOBILE_CARD = path.join(rootDir, 'thang-tin-hoc-mobile', 'src', 'components', 'LearningLeaderboardCard.tsx');

test('Web and Mobile RankBadgeIcon define all 5 metallic/crystal SVG tiers with unique useId defs', () => {
  for (const [label, filePath] of [['Web', WEB_ICON], ['Mobile', MOBILE_ICON]]) {
    assert.ok(fs.existsSync(filePath), `Missing ${label} RankBadgeIcon`);
    const src = fs.readFileSync(filePath, 'utf8');
    assert.match(src, /useId\(/, `${label} RankBadgeIcon must use useId() for unique SVG gradient IDs`);
    for (const tier of ['bronze', 'silver', 'gold', 'platinum', 'diamond']) {
      assert.match(src, new RegExp(`['"]${tier}['"]`), `${label} RankBadgeIcon missing tier ${tier}`);
    }
    // Check key gradient stops from spec
    for (const hex of ['#F59E0B', '#B45309', '#78350F', '#F8FAFC', '#CBD5E1', '#64748B', '#FEF08A', '#E0F2FE', '#67E8F9', '#A5B4FC', '#7DD3FC', '#6366F1', '#A855F7']) {
      assert.ok(src.includes(hex), `${label} RankBadgeIcon missing metallic/crystal stop ${hex}`);
    }
  }
});

test('Web and Mobile LearningLeaderboardCard render unified RankBadgeIcon and non-overflowing layout for both GiaSuTinHoc24h and Center students', () => {
  const webCard = fs.readFileSync(WEB_CARD, 'utf8');
  assert.match(webCard, /import RankBadgeIcon from '\.\.\/giasutinhoc24h\/RankBadgeIcon'/, 'Web card must import RankBadgeIcon');
  assert.doesNotMatch(webCard, /isGiaSuTinHoc24h\s*\?/, 'Web card must share unified RankBadgeIcon layout for both DewSkill and Center students');
  assert.match(webCard, /ring-2 ring-amber-400\/80/, 'Web card must style active tier with golden halo');
  assert.match(webCard, /opacity-75 hover:opacity-100/, 'Web card must keep real color at 75% opacity for locked tiers');
  assert.match(webCard, /border-dashed/, 'Web card must use dashed connector for upcoming tiers');
  assert.match(webCard, /overflow-hidden/, 'Web card must prevent horizontal overflow');

  const mobileCard = fs.readFileSync(MOBILE_CARD, 'utf8');
  assert.match(mobileCard, /import \{ RankBadgeIcon \} from '\.\/giasutinhoc24h\/RankBadgeIcon'/, 'Mobile card must import RankBadgeIcon');
  assert.doesNotMatch(mobileCard, /isGiaSuTinHoc24h\s*\?/, 'Mobile card must share unified RankBadgeIcon layout for both DewSkill and Center students');
  assert.match(mobileCard, /strokeDasharray="4,3"/, 'Mobile card must use dashed connector for upcoming tiers');
});
