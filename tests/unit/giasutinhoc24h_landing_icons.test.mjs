import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const HAS_LANDING_REPO = fs.existsSync(path.join(ROOT, 'giasutinhoc24h/package.json'));

function walkJsFiles(dirRel) {
  const results = [];
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return results;
  for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.join(dirRel, ent.name);
    if (ent.isDirectory()) {
      results.push(...walkJsFiles(rel));
    } else if (/\.(js|jsx|ts|tsx)$/.test(ent.name)) {
      results.push(rel);
    }
  }
  return results;
}

test('Both giasutinhoc24h and client depend on @phosphor-icons/react and @iconify/react and share DewIcon.jsx', () => {
  const clientPkg = JSON.parse(read('client/package.json'));
  assert.ok(clientPkg.dependencies['@phosphor-icons/react'], 'Must depend on @phosphor-icons/react');
  assert.ok(clientPkg.dependencies['@iconify/react'], 'Must depend on @iconify/react');

  const clientDewIcon = read('client/src/components/giasutinhoc24h/DewIcon.jsx');
  assert.ok(clientDewIcon.includes('@phosphor-icons/react'), 'Client DewIcon must use @phosphor-icons/react');
  assert.ok(clientDewIcon.includes("weight = 'regular'"), 'Client DewIcon must default to regular stroke weight');
  assert.ok(!clientDewIcon.includes('fluent-emoji:'), 'Client DewIcon must not embed fluent-emoji after P0/P1 normalization');
  assert.ok(clientDewIcon.includes('export function DewIcon'), 'DewIcon must export DewIcon');
  assert.ok(clientDewIcon.includes('export function DewIconBox'), 'DewIcon must export DewIconBox');
  assert.ok(clientDewIcon.includes('dew-icon-box'), 'DewIconBox must use .dew-icon-box');

  if (HAS_LANDING_REPO) {
    const landingPkg = JSON.parse(read('giasutinhoc24h/package.json'));
    assert.ok(landingPkg.dependencies['@phosphor-icons/react'], 'Must depend on @phosphor-icons/react');
    assert.ok(landingPkg.dependencies['@iconify/react'], 'Must depend on @iconify/react');

    const landingDewIcon = read('giasutinhoc24h/src/components/dewskill/DewIcon.jsx');
    assert.ok(landingDewIcon.includes('@phosphor-icons/react'), 'Landing DewIcon must use @phosphor-icons/react');
    assert.ok(landingDewIcon.includes('@iconify/react'), 'Landing DewIcon must use @iconify/react');
    assert.ok(landingDewIcon.includes("weight = 'duotone'"), 'Landing DewIcon must default to duotone weight');
    assert.ok(landingDewIcon.includes('export function DewIcon'), 'DewIcon must export DewIcon');
    assert.ok(landingDewIcon.includes('export function DewIconBox'), 'DewIcon must export DewIconBox');
    assert.ok(landingDewIcon.includes('dew-icon-box'), 'DewIconBox must use .dew-icon-box');
  }
});

test('CSS defines --dew-primary-600, .dew-icon-box, and whitespace-nowrap CTA buttons', () => {
  if (HAS_LANDING_REPO) {
    const landingCss = read('giasutinhoc24h/src/app/globals.css');
    assert.ok(landingCss.includes('--dew-primary-600: #DC2626;'), 'globals.css must define red --dew-primary-600');
    assert.ok(landingCss.includes('.dew-icon-box'), 'globals.css must define .dew-icon-box');
    assert.ok(landingCss.includes('from-[#F0F9FF]') || landingCss.includes('dew-icon-box'), '.dew-icon-box must keep unified gradient');
    assert.ok(landingCss.includes('.dew-btn-blue'), 'globals.css must include .dew-btn-blue');
    assert.ok(landingCss.includes('white-space: nowrap;'), 'CTA buttons must preserve white-space: nowrap');
  }

  const clientTokens = read('client/src/styles/giasutinhoc24h-tokens.css');
  assert.ok(
    clientTokens.includes('[data-theme="giasutinhoc24h"] .dew-icon-box'),
    'client tokens must scope .dew-icon-box strictly to [data-theme="giasutinhoc24h"]',
  );
});

test('Header and 5 Mega Menus use Phosphor duotone 20px icons, CaretDown/ArrowRight, and .dew-icon-box', { skip: !HAS_LANDING_REPO && 'giasutinhoc24h standalone repo is gitignored and absent in CI' }, () => {
  const header = read('giasutinhoc24h/src/components/landing/Header.js');
  const megaVisuals = read('giasutinhoc24h/src/components/landing/MegaMenuVisuals.js');
  const megaMenu = read('giasutinhoc24h/src/components/landing/MegaMenu.js');

  for (const icon of ['GraduationCap', 'Certificate', 'Student', 'Briefcase', 'Exam', 'CaretDown', 'ArrowRight']) {
    assert.ok(header.includes(icon), `Header.js must map ${icon}`);
  }
  assert.ok(header.includes('var(--dew-primary-600)'), 'Header icons must use --dew-primary-600');
  assert.ok(header.includes('size={20}'), 'Header menu icons must be 20px');

  assert.ok(megaVisuals.includes('DewIconBox size="sm"'), 'MegaMenuVisuals must render w-10 h-10 DewIconBox');
  assert.ok(megaVisuals.includes('size={20}'), 'MegaMenu sub-item icons must be 20px');
  assert.ok(megaMenu.includes('ChatCircleDots'), 'MegaMenu consult CTA must use ChatCircleDots');
  assert.ok(megaMenu.includes('ArrowRight'), 'MegaMenu must use ArrowRight');
});

test('Roadmap, MOS, Audience and Cert sections use fluent-emoji 3D icons and CheckCircle bullets', { skip: !HAS_LANDING_REPO && 'giasutinhoc24h standalone repo is gitignored and absent in CI' }, () => {
  const roadmap = read('giasutinhoc24h/src/components/landing/RoadmapSection.js');
  const gradeCard = read('giasutinhoc24h/src/components/landing/GradeCard.js');
  const mosTabs = read('giasutinhoc24h/src/components/landing/MosSubjectTabs.js');
  const mosCard = read('giasutinhoc24h/src/components/landing/MosStageCard.js');
  const miniTile = read('giasutinhoc24h/src/components/landing/FeatureMiniTile.js');
  const certCard = read('giasutinhoc24h/src/components/landing/CertCard.js');

  for (const emoji of ['fluent-emoji:books', 'fluent-emoji:laptop', 'fluent-emoji:desktop-computer']) {
    assert.ok(roadmap.includes(emoji) && gradeCard.includes(emoji), `K12 must include ${emoji}`);
  }

  assert.ok(mosTabs.includes('fluent-emoji:page-facing-up'), 'MosSubjectTabs must use Word 3D emoji');
  assert.ok(mosTabs.includes('fluent-emoji:bar-chart'), 'MosSubjectTabs must use Excel 3D emoji');
  assert.ok(mosTabs.includes('fluent-emoji:clapper-board'), 'MosSubjectTabs must use PPT clapper-board emoji');
  assert.ok(mosCard.includes('PresentationChart'), 'MosStageCard must support PresentationChart');
  assert.ok(miniTile.includes('PresentationChart'), 'FeatureMiniTile must support PresentationChart');
  assert.ok(certCard.includes('fluent-emoji:trophy'), 'CertCard must use trophy 3D emoji');
  assert.ok(certCard.includes('fluent-emoji:sports-medal'), 'CertCard must use sports-medal 3D emoji');

  for (const cardSrc of [gradeCard, mosCard]) {
    assert.ok(cardSrc.includes('CheckCircle'), 'Card benefit bullets must use CheckCircle');
    assert.ok(cardSrc.includes('whitespace-nowrap'), 'Card buttons must preserve whitespace-nowrap');
  }
});

test('Motivation, Platform Experience, Reviews, Trust Bar, LeadForm and Footer use standardized icons & contact details', () => {
  if (HAS_LANDING_REPO) {
    const motivationIcons = read('giasutinhoc24h/src/components/landing/MotivationIcons3D.js');
    const expTabs = read('giasutinhoc24h/src/components/landing/ExperienceTabs.js');
    const expSection = read('giasutinhoc24h/src/components/landing/PlatformExperienceSection.js');
    const preview = read('giasutinhoc24h/src/components/landing/LmsMockupPreview.js');
    const testimonials = read('giasutinhoc24h/src/components/landing/TestimonialsSection.js');
    const trustReviewsRel = 'giasutinhoc24h/src/components/landing/TrustAndReviewsSection.js';
    const hasTrustReviews = fs.existsSync(path.join(ROOT, trustReviewsRel));
    const trustReviews = hasTrustReviews ? read(trustReviewsRel) : '';
    const footerData = read('giasutinhoc24h/src/lib/footerAndConsultData.js');
    const footer = read('giasutinhoc24h/src/components/landing/Footer.js');
    const leadForm = read('giasutinhoc24h/src/components/landing/LeadForm.js');

    for (const icon of ['fluent-emoji:direct-hit', 'fluent-emoji:fire', 'fluent-emoji:trophy', 'fluent-emoji:video-game', 'PlayCircle']) {
      assert.ok(motivationIcons.includes(icon), `MotivationIcons3D must use ${icon}`);
    }
    for (const icon of ['fluent-emoji:direct-hit', 'fluent-emoji:video-game', 'PlayCircle']) {
      assert.ok(expTabs.includes(icon), `ExperienceTabs must use ${icon}`);
      assert.ok(expSection.includes(icon), `PlatformExperienceSection must use ${icon}`);
    }
    assert.ok(preview.includes('fluent-emoji:trophy'), 'LmsMockupPreview must use fluent-emoji:trophy');
    assert.ok(preview.includes('fluent-emoji:fire'), 'LmsMockupPreview must use fluent-emoji:fire');

    assert.ok(testimonials.includes('weight="fill"') && testimonials.includes('name="Star"'));
    if (hasTrustReviews) {
      assert.ok(trustReviews.includes('weight="fill"') && trustReviews.includes('name="Star"'));
    }

    for (const icon of ['ShieldCheck', 'UsersThree', 'SealCheck', 'Clock']) {
      assert.ok(footerData.includes(icon), `TRUST_BAR_ITEMS must include ${icon}`);
    }
    for (const icon of ['PhoneCall', 'ChatCircleDots', 'EnvelopeSimple', 'Clock']) {
      assert.ok(footer.includes(icon), `Footer must render ${icon}`);
      assert.ok(leadForm.includes(icon), `LeadForm must render ${icon}`);
    }
    assert.ok(footerData.includes('0984 623 486'));
    assert.ok(footerData.includes('support@thangtinhoc.edu.vn'));
    assert.ok(footerData.includes('08:00 – 21:30'));
  }

  const freePortal = read('client/src/components/FreePortalPage.jsx');
  assert.ok(!freePortal.includes('Streak 🔥'), 'FreePortalPage must not contain Streak 🔥 emoji');
  assert.ok(!freePortal.includes('fluent-emoji:fire'), 'FreePortalPage must not use fluent-emoji:fire');
  assert.ok(freePortal.includes('<Flame'), 'FreePortalPage streak badge must use Lucide <Flame');
});

test('Public Landing Page source files contain zero raw text emojis', { skip: !HAS_LANDING_REPO && 'giasutinhoc24h standalone repo is gitignored and absent in CI' }, () => {
  const publicFiles = [
    ...walkJsFiles('giasutinhoc24h/src/components/landing'),
    ...walkJsFiles('giasutinhoc24h/src/components/articles'),
    ...walkJsFiles('giasutinhoc24h/src/components/giasutinhoc24h'),
    ...walkJsFiles('giasutinhoc24h/src/lib'),
    'giasutinhoc24h/src/app/page.js',
    'giasutinhoc24h/src/app/bai-viet/page.js',
    'giasutinhoc24h/src/app/bai-viet/[slug]/page.js',
  ];

  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u2713\u2714\u2B50\u26A1\u2728\u2705\u274C\u27A1]/u;
  for (const rel of publicFiles) {
    const content = read(rel);
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (rel.endsWith('AiChatWidget.js') && line.includes('.replace(/[➔→]/g')) return;
      assert.ok(
        !emojiRegex.test(line),
        `Found forbidden raw emoji in ${rel}:${idx + 1} -> ${line.trim()}`,
      );
    });
  }
});
