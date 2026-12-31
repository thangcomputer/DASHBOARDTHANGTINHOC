'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPopupUpdates, resolveLoginPopup } = require('../../services/loginPopup');

const now = new Date('2027-01-10T03:00:00Z');
const base = { popupIsActive: true, popupTitle: 'Chào', popupImageUrl: '/uploads/popup/a.png', popupTargetRole: 'all' };
const free = { id: 'a', role: 'student', freePortal: true, accountType: 'dewskill', freeUnlocked: false, enrollments: [] };
const paid = { ...free, freeUnlocked: true };
const center = { id: 'b', role: 'student', accountType: 'center', enrollments: [] };
const teacher = { id: 'c', role: 'teacher' };
const shown = async (extra, user = center, isApp = false) => (await resolveLoginPopup({ ...base, ...extra }, user, { isApp, now })).isActive;

test('popup chỉ hiện trong khoảng thời gian đã đặt', async () => {
  assert.equal(await shown({}), true);
  assert.equal(await shown({ popupStartAt: '2027-01-10T03:00:00Z', popupEndAt: '2027-01-10T03:00:01Z' }), true);
  assert.equal(await shown({ popupStartAt: '2027-01-10T03:00:01Z' }), false);
  assert.equal(await shown({ popupEndAt: '2027-01-10T03:00:00Z' }), false);
  assert.equal(await shown({ popupIsActive: false }), false);
});

test('popup chỉ tới đúng đối tượng', async () => {
  const table = {
    student: [free, paid, center],
    student_free: [free],
    student_dewskill: [free, paid],
    student_center: [center],
    teacher: [teacher],
    staff: [],
  };
  for (const [popupTargetRole, allowed] of Object.entries(table)) {
    for (const user of [free, paid, center, teacher]) {
      assert.equal(await shown({ popupTargetRole }, user), allowed.includes(user), `${popupTargetRole}/${user.role}/${user.freeUnlocked}`);
    }
  }
});

test('nội dung bán hàng không bao giờ gửi xuống app', async () => {
  assert.equal(await shown({ popupPurpose: 'sale' }, center, true), false);
  assert.equal(await shown({ popupPurpose: 'sale', popupPlatform: 'all' }, center, false), true);
  assert.equal(await shown({ popupPlatform: 'web' }, center, true), false);
  assert.equal(await shown({ popupPlatform: 'app' }, center, false), false);
  assert.equal(await shown({ popupPlatform: 'app' }, center, true), true);
});

test('đổi nội dung thì phiên bản đổi để người đã xem thấy lại', async () => {
  const a = await resolveLoginPopup(base, center, { now });
  const b = await resolveLoginPopup({ ...base, popupTitle: 'Mới' }, center, { now });
  assert.notEqual(a.version, b.version);
  assert.equal(a.targetRole, 'all');
});

test('kiểm tra dữ liệu admin nhập', () => {
  for (const popupLinkUrl of ['javascript:alert(1)', 'http://a.vn', 'zalo.me/x', 'https://a.vn/app.apk', 'https://u:p@a.vn']) {
    assert.ok(buildPopupUpdates({ popupLinkUrl }).error, popupLinkUrl);
  }
  assert.equal(buildPopupUpdates({ popupLinkUrl: ' https://zalo.me/0984 ' }).updates.popupLinkUrl, 'https://zalo.me/0984');
  assert.equal(buildPopupUpdates({ popupLinkUrl: '' }).updates.popupLinkUrl, '');
  assert.ok(buildPopupUpdates({ popupTargetRole: 'x' }).error);
  assert.ok(buildPopupUpdates({ popupStartAt: 'abc' }).error);
  assert.ok(buildPopupUpdates({ popupStartAt: '2027-01-02', popupEndAt: '2027-01-01' }).error);
  assert.ok(buildPopupUpdates({ popupEndAt: '2027-01-01' }, { popupStartAt: '2027-01-02' }).error);
  assert.equal(buildPopupUpdates({ popupEndAt: null }, { popupStartAt: '2027-01-02' }).updates.popupEndAt, null);
  assert.deepEqual(buildPopupUpdates({ centerBankCode: 'X' }).updates, {});
});
