'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('student and teacher navigation expose feed/support in sidebar while teacher footer uses 5-tab capsule without feed/support', () => {
  const navigator = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  const supportScreen = read('thang-tin-hoc-mobile/src/screens/SupportEntryScreen.tsx');
  const types = read('thang-tin-hoc-mobile/src/navigation/types.ts');

  const teacherBarMatch = navigator.match(/function getTeacherFiveTabItems\(\)[\s\S]*?return centerHomeTab\(\[([\s\S]*?)\]\);\s*\}/);
  assert.ok(teacherBarMatch, 'getTeacherFiveTabItems must exist in RootNavigator.tsx');
  const teacherBarBody = teacherBarMatch[1];
  for (const tabName of ['Home', 'Schedule', 'Finance', 'Messages', 'Profile']) {
    assert.ok(teacherBarBody.includes(`name: '${tabName}'`), `Teacher capsule bar missing ${tabName}`);
  }
  assert.equal((navigator.match(/return centerHomeTab\(\[/g) || []).length, 2, 'Student and teacher tabs must center Home');
  assert.ok(navigator.includes('const centerIndex = Math.floor(otherTabs.length / 2)'));
  assert.ok(navigator.includes("const isHome = name === 'Home';"));
  assert.ok(navigator.includes('isHome && styles.studentCapsuleHome'), 'Home stays visually highlighted in the center');
  assert.ok(!teacherBarBody.includes("name: 'Feed'"), 'Teacher footer must exclude Feed (Bảng tin)');
  assert.ok(!teacherBarBody.includes("name: 'Support'"), 'Teacher footer must exclude Support (Hỗ trợ)');

  const sidebarMatch = navigator.match(/isTeacher\s*\?\s*\[([\s\S]*?)\]\s*:\s*\[/);
  assert.ok(sidebarMatch, 'Teacher menuSections must exist in FloatingNavigationMenu');
  assert.ok(sidebarMatch[1].includes("destination: 'Feed'"), 'Teacher sidebar must keep Feed (Bảng tin)');
  assert.ok(sidebarMatch[1].includes("destination: 'Support'"), 'Teacher sidebar must keep Support (Hỗ trợ)');

  assert.ok(navigator.includes('tabBar={renderCapsuleTabBar}'), 'Tab.Navigator must use renderCapsuleTabBar for both roles');
  assert.ok((navigator.match(/name="Feed"[\s\S]*?component=\{?(?:Synced)?FeedScreen\}?/g) || []).length >= 2);
  assert.equal((navigator.match(/name="Support"[\s\S]*?component=\{?(?:Synced)?SupportEntryScreen\}?/g) || []).length, 2);
  assert.ok(supportScreen.includes('openAiSupportConversation()'));
  assert.ok(supportScreen.includes("navigation.navigate('Conversation'"));
  assert.ok(types.includes('Support: undefined;'));
});
