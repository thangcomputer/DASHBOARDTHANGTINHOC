'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');

test('persistent footer preserves the selected tab while navigating to secondary screens', () => {
  const navigator = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'),
    'utf8',
  );
  const rootListener = navigator.match(/export function RootNavigator\(\) \{[\s\S]*?navigationRef\.addListener\('state', \(\) => \{([\s\S]*?)\n    \}\);/);

  assert.ok(rootListener, 'root navigator should retain footer selection across screen changes');
  assert.ok(rootListener[1].includes("if (currentRouteName === 'Students')"));
  assert.ok(rootListener[1].includes("if (currentRouteName !== 'MainTabs') {"));
  assert.ok(rootListener[1].indexOf("if (currentRouteName !== 'MainTabs') {") < rootListener[1].indexOf('const mainTabsRoute'));
  assert.ok(rootListener[1].includes("Conversation: 'Messages'"), 'stack screens keep their parent tab highlighted');
  assert.ok(rootListener[1].includes('setActiveTab(tabState.routes[tabState.index ?? 0]?.name ?? \'Home\')'));
  assert.ok(navigator.includes('<PersistentTabBar'));
  assert.ok(navigator.includes('role={user.role}'));
  assert.ok(navigator.includes('activeTab={activeTab}'));
  const teacherFooter = navigator.match(/function getTeacherFiveTabItems\(\)[\s\S]*?return centerHomeTab\(\[([\s\S]*?)\]\);/);
  assert.ok(teacherFooter, 'teacher footer items should be defined');
  assert.ok(teacherFooter[1].includes("name: 'Finance'"));
  assert.ok(teacherFooter[1].includes("label: 'Tài chính'"));
  assert.ok(teacherFooter[1].includes('icon: DollarSign'));
  assert.ok(!teacherFooter[1].includes("name: 'Students'"));
});

test('persistent footer shows the same schedule and message badge counts as main tabs', () => {
  const navigator = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'),
    'utf8',
  );
  const persistentStart = navigator.indexOf('function PersistentTabBar(');
  const persistentEnd = navigator.indexOf('\ntype MenuDestination', persistentStart);
  const fiveTabStart = navigator.indexOf('function StudentFiveTabBar(');
  const mainTabsStart = navigator.indexOf('function MainTabs()');
  const mainTabsEnd = navigator.indexOf('<Tab.Navigator', mainTabsStart);
  const persistentBar = persistentStart >= 0 && persistentEnd > persistentStart
    ? navigator.slice(persistentStart, persistentEnd)
    : '';
  const studentFiveTabBar = fiveTabStart >= 0 && persistentStart > fiveTabStart
    ? navigator.slice(fiveTabStart, persistentStart)
    : '';
  const mainTabs = mainTabsStart >= 0 && mainTabsEnd > mainTabsStart
    ? navigator.slice(mainTabsStart, mainTabsEnd)
    : '';

  assert.ok(persistentBar, 'persistent footer should be present');
  assert.ok(studentFiveTabBar, 'shared five-tab bar should be present');
  assert.ok(mainTabs, 'main tabs should publish badge state');
  assert.ok(navigator.includes('mobile:tab-badge-messages'));
  assert.ok(navigator.includes('mobile:tab-badge-schedule'));
  assert.ok(persistentBar.includes('<StudentFiveTabBar'));
  assert.ok(persistentBar.includes('unreadConversationCount={unreadConversationCount}'));
  assert.ok(persistentBar.includes('todayScheduleCount={todayScheduleCount}'));
  assert.ok(studentFiveTabBar.includes("name === 'Messages'"));
  assert.ok(studentFiveTabBar.includes("name === 'Schedule'"));
  assert.ok(studentFiveTabBar.includes('styles.studentCapsuleBadge'));
  const navTabContent = navigator.slice(navigator.indexOf('function NavTabContent('), persistentStart);
  assert.ok(navTabContent.includes('badgeCount > 99 ? \'99+\' : badgeCount'));
  assert.ok(navTabContent.includes('styles.persistentTabBadge'));
  assert.ok(mainTabs.includes("DeviceEventEmitter.emit('mobile:tab-badge-messages', unreadConversationCount)"));
  assert.ok(mainTabs.includes("DeviceEventEmitter.emit('mobile:tab-badge-schedule', todayScheduleCount)"));
});
