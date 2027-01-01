import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const HAS_LANDING = fs.existsSync(path.join(ROOT, 'giasutinhoc24h/package.json'));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function walkFiles(dirRel) {
  const results = [];
  const abs = path.join(ROOT, dirRel);
  if (!fs.existsSync(abs)) return results;
  for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.join(dirRel, ent.name);
    if (ent.isDirectory()) {
      results.push(...walkFiles(rel));
    } else if (/\.(js|jsx|ts|tsx)$/.test(ent.name)) {
      results.push(rel);
    }
  }
  return results;
}

test('site.json disables disruptive popup and removes mismatched banner & placeholder store URLs', { skip: !HAS_LANDING }, () => {
  const site = JSON.parse(read('giasutinhoc24h/data/site.json'));
  assert.equal(site.popup.enabled, false, 'popup must be disabled by default to avoid blocking paid ad clicks');
  assert.ok(!String(site.popup.imageUrl || '').includes('1794286314601-3024f6f9.png'), 'mismatched thangcomputer.com banner must be removed');
  assert.ok(Number(site.popup.delaySeconds) >= 20, 'popup delaySeconds should be >= 20s even if re-enabled');
  assert.equal(site.appStoreUrl, '', 'placeholder bare apps.apple.com URL must be removed');
  assert.equal(site.googlePlayUrl, '', 'placeholder bare play.google.com URL must be removed');
  assert.ok(!String(site.popup.linkUrl || '').includes('thangcomputer'), 'no thangcomputer reference allowed');
  assert.ok(!String(site.popup.buttonLink || '').includes('0935758462'), 'no mismatched 0935758462 reference allowed');

  const posters = JSON.parse(read('giasutinhoc24h/data/posters.json'));
  for (const sampleId of ['poster-sample-1', 'poster-sample-2']) {
    const found = posters.find((p) => p.id === sampleId);
    if (found) assert.equal(found.published, false, `${sampleId} placeholder must be unpublished`);
  }
});

test('useAutoRotateTabs defaults enabled to false so mobile tabs never jump unexpectedly', { skip: !HAS_LANDING }, () => {
  const src = read('giasutinhoc24h/src/lib/useAutoRotateTabs.js');
  assert.ok(src.includes('enabled = false'), 'useAutoRotateTabs must default enabled = false');
  assert.ok(src.includes('if (!enabled'), 'useAutoRotateTabs must guard timer & observer when disabled');
});

test('Footer validates real App Store / Google Play URLs and falls back to coming soon', { skip: !HAS_LANDING }, () => {
  const src = read('giasutinhoc24h/src/components/landing/Footer.js');
  assert.ok(src.includes('isRealStoreUrl'), 'Footer must validate real store URLs');
  assert.ok(src.includes('Sắp ra mắt'), 'Footer must show "Sắp ra mắt" when no real store link exists');
  assert.ok(!src.includes("|| 'https://play.google.com'"), 'Footer must not fall back to bare play.google.com');
  assert.ok(!src.includes("|| 'https://apps.apple.com'"), 'Footer must not fall back to bare apps.apple.com');
});

test('layout.js defines OpenGraph and Twitter metadata pointing to existing 1200x630 image', { skip: !HAS_LANDING }, () => {
  const layout = read('giasutinhoc24h/src/app/layout.js');
  assert.ok(layout.includes('openGraph:'), 'layout.js must define openGraph metadata');
  assert.ok(layout.includes('twitter:'), 'layout.js must define twitter metadata');
  assert.ok(layout.includes('/brand/og-giasutinhoc24h.png'), 'layout.js must reference og-giasutinhoc24h.png');
  assert.ok(layout.includes('<TrackingScripts'), 'layout.js must mount TrackingScripts');

  const ogPath = path.join(ROOT, 'giasutinhoc24h/public/brand/og-giasutinhoc24h.png');
  assert.ok(fs.existsSync(ogPath), 'og-giasutinhoc24h.png must exist on disk');
  assert.ok(fs.statSync(ogPath).size > 5000, 'og-giasutinhoc24h.png must be a valid non-empty image');
});

test('Homepage wires concise 6-block reference architecture & showcase assets exist', { skip: !HAS_LANDING }, () => {
  const page = read('giasutinhoc24h/src/app/page.js');
  for (const comp of [
    'WarmTutorHeader',
    'Hero',
    'FeaturedCoursesSection',
    'InstructorTrustSection',
    'LatestArticlesSection',
    'TestimonialsSection',
    'ConsultCtaBanner',
    'Footer',
  ]) {
    assert.ok(page.includes(comp), `page.js must render ${comp}`);
  }

  for (const movedOut of ['UnifiedProgramsSection', 'PricingAndModesSection', 'LeadForm']) {
    assert.ok(!page.includes(movedOut), `page.js must move ${movedOut} to its dedicated subpage`);
  }

  for (const img of [
    'hero-tutor-student.png',
    'team-group-green.png',
    'why-choose-laptop.png',
    'course-tieuhoc.png',
    'course-trunghoc.png',
    'course-nguoidilam.png',
    'course-mos-ic3.png',
    'blog-excel.png',
    'blog-word.png',
    'blog-ai.png',
    'blog-ppt.png',
  ]) {
    const p = path.join(ROOT, 'giasutinhoc24h/public/showcase', img);
    assert.ok(fs.existsSync(p), `Missing showcase asset: ${img}`);
  }

  const faq = read('giasutinhoc24h/src/components/landing/FaqSection.js');
  assert.ok(faq.includes('application/ld+json') && faq.includes('FAQPage'), 'FaqSection must include FAQPage JSON-LD schema');

  const leadForm = read('giasutinhoc24h/src/components/landing/LeadForm.js');
  assert.ok(leadForm.includes('preferredTime') && leadForm.includes('BOOKING_TIME_SLOTS'), 'LeadForm must support time-slot booking');

  const store = read('giasutinhoc24h/src/lib/store.js');
  assert.ok(store.includes('preferredTime'), 'store.js addLead must persist preferredTime');
});

test('All dedicated multi-page routes exist and are registered in sitemap.js', { skip: !HAS_LANDING }, () => {
  const sitemap = read('giasutinhoc24h/src/app/sitemap.js');
  for (const route of [
    '/gioi-thieu',
    '/khoa-hoc',
    '/faq',
    '/lien-he',
    '/nguoi-di-lam',
    '/luyen-thi-mos',
    '/tin-hoc-lop-1-12',
    '/bai-viet',
  ]) {
    const file = path.join(ROOT, `giasutinhoc24h/src/app${route}/page.js`);
    assert.ok(fs.existsSync(file), `Route file missing for ${route}`);
    assert.ok(sitemap.includes(route), `sitemap.js must register ${route}`);
  }
});

test('platformPreviewData removes SaaS-translated credit card copy', { skip: !HAS_LANDING }, () => {
  const preview = read('giasutinhoc24h/src/lib/platformPreviewData.js');
  assert.ok(!preview.includes('thẻ tín dụng'), 'platformPreviewData.js should not contain "thẻ tín dụng"');
});

test('UTM tracking helper and store.js support lead attribution safely', { skip: !HAS_LANDING }, () => {
  const tracking = read('giasutinhoc24h/src/lib/tracking.js');
  for (const key of ['utm_source', 'utm_campaign', 'fbclid', 'gclid', 'ttclid']) {
    assert.ok(tracking.includes(key), `tracking.js must capture ${key}`);
  }
  const store = read('giasutinhoc24h/src/lib/store.js');
  assert.ok(store.includes('sourcePage'), 'store.js addLead must persist sourcePage');
  assert.ok(store.includes('sanitizeLeadUtm'), 'store.js addLead must sanitize utm attribution');
});

test('All new landing files contain zero raw Unicode emojis', { skip: !HAS_LANDING }, () => {
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u2713\u2714\u2B50\u26A1\u2728\u2705\u274C\u27A1]/u;
  const dirs = [
    'giasutinhoc24h/src/app/gioi-thieu',
    'giasutinhoc24h/src/app/khoa-hoc',
    'giasutinhoc24h/src/app/faq',
    'giasutinhoc24h/src/app/lien-he',
    'giasutinhoc24h/src/app/nguoi-di-lam',
    'giasutinhoc24h/src/app/luyen-thi-mos',
    'giasutinhoc24h/src/app/tin-hoc-lop-1-12',
    'giasutinhoc24h/src/app/bai-viet',
    'giasutinhoc24h/src/components/landing',
    'giasutinhoc24h/src/lib',
  ];
  for (const dir of dirs) {
    for (const rel of walkFiles(dir)) {
      const content = read(rel);
      content.split(/\r?\n/).forEach((line, idx) => {
        if (rel.endsWith('AiChatWidget.js') && line.includes('.replace(/[➔→]/g')) return;
        assert.ok(!emojiRegex.test(line), `Found raw emoji in ${rel}:${idx + 1} -> ${line.trim()}`);
      });
    }
  }
});

test('Hybrid 1-on-1 Meet + LMS model and 5 instructor images exist', { skip: !HAS_LANDING }, () => {
  const requiredImages = [
    'gv-thay-thang.png',
    'gv-mos-nu.png',
    'gv-van-phong-nu.png',
    'gv-k12-nam.png',
    'meet-1on1-studio.png',
  ];
  for (const name of requiredImages) {
    const filePath = path.join(ROOT, 'giasutinhoc24h/public/instructors', name);
    assert.ok(fs.existsSync(filePath), `Instructor asset missing: ${name}`);
    assert.ok(fs.statSync(filePath).size > 20000, `Instructor asset looks too small: ${name}`);
  }

  const instructorSrc = read('giasutinhoc24h/src/components/landing/InstructorTrustSection.js');
  assert.ok(instructorSrc.includes('INSTRUCTOR_TEAM'), 'InstructorTrustSection must render INSTRUCTOR_TEAM');
  assert.ok(instructorSrc.includes('/instructors/meet-1on1-studio.png'), 'InstructorTrustSection must show meet-1on1-studio.png');
  assert.ok(instructorSrc.includes('Google Meet'), 'InstructorTrustSection must highlight Google Meet 1-1');

  const heroSrc = read('giasutinhoc24h/src/components/landing/Hero.js');
  assert.ok(heroSrc.includes('1 kèm 1') && heroSrc.includes('Google Meet'), 'Hero must highlight 1-on-1 Google Meet model');
});

test('FloatingContactDock renders animated Phone, Zalo, and Messenger buttons on public pages', { skip: !HAS_LANDING }, () => {
  const dock = read('giasutinhoc24h/src/components/landing/FloatingContactDock.js');
  assert.ok(dock.includes("startsWith('/admin')"), 'FloatingContactDock must hide on /admin routes');
  assert.ok(dock.includes('tel:'), 'FloatingContactDock must include tel: link');
  assert.ok(dock.includes('zalo'), 'FloatingContactDock must include Zalo link');
  assert.ok(dock.includes('m.me'), 'FloatingContactDock must include Messenger m.me link');
  assert.ok(dock.includes('contact-sonar-ring') && dock.includes('contact-phone-ring'), 'FloatingContactDock must use animated sonar and phone ring classes');

  const layout = read('giasutinhoc24h/src/app/layout.js');
  assert.ok(layout.includes('<FloatingContactDock'), 'layout.js must mount FloatingContactDock globally');
  assert.ok(layout.includes('messengerUrl={site.messengerUrl}'), 'layout.js must pass messengerUrl to FloatingContactDock');

  const css = read('giasutinhoc24h/src/app/globals.css');
  assert.ok(css.includes('@keyframes contactSonarRing'), 'globals.css must define contactSonarRing');
  assert.ok(css.includes('@keyframes contactPhoneRing'), 'globals.css must define contactPhoneRing');
  assert.ok(css.includes('.edu-btn-fire') && css.includes('--edu-fire-500'), 'globals.css must define Moc-Duong-Hoa Fire CTA tokens');
});

test('Subpage hero showcase images and articleThumbnail helper exist', { skip: !HAS_LANDING }, () => {
  for (const name of [
    'hero-about-studio.png',
    'hero-blog-library.png',
    'hero-faq-support.png',
    'hero-contact-booking.png',
    'blog-word.png',
  ]) {
    const filePath = path.join(ROOT, 'giasutinhoc24h/public/showcase', name);
    assert.ok(fs.existsSync(filePath), `Showcase asset missing: ${name}`);
    assert.ok(fs.statSync(filePath).size > 200000, `Showcase asset looks too small or placeholder: ${name}`);
  }

  const helper = read('giasutinhoc24h/src/lib/articleThumbnail.js');
  assert.ok(helper.includes('1794286314601-3024f6f9.png'), 'articleThumbnail.js must filter out legacy mismatched banner');
});
