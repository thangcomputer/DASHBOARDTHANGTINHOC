'use strict';

/** Tài khoản miễn phí: nhắn được chuyên viên hỗ trợ và AI, không nhắn được giảng viên hay nhóm. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const Group = require('../../models/Group');
const { canSendMessage } = require('../../services/messagingPolicy');
const { listDiscoverableContacts } = require('../../services/messagingContactsService');
const { sendCanonicalMessage } = require('../../services/directMessageService');
const { isFreePortalRequestBlocked, isAllowedWhenExpired } = require('../../middleware/auth');

process.env.AI_SUPPORT_ENABLED = '1';
const uri = process.env.TEST_DATABASE_URI || '';
const skip = !/\/test_/.test(uri) && 'cần TEST_DATABASE_URI trỏ tới database test_*';
const ids = {};
const tag = `FREESUP${Date.now()}`;

const student = async (key, extra) => {
  const doc = {
    _id: new mongoose.Types.ObjectId(), name: `${tag}_${key}`, phone: `09${String(Date.now()).slice(-7)}${Object.keys(ids).length}`,
    role: 'student', status: 'Active', accountType: 'dewskill', freePortal: true, freeUnlocked: false,
    teacherId: ids.teacher, enrollments: [], ...extra,
  };
  await Student.collection.insertOne(doc);
  ids[key] = doc._id;
  return { id: String(doc._id), role: 'student', name: doc.name };
};
const staff = async (key, extra) => {
  const doc = { _id: new mongoose.Types.ObjectId(), name: `${tag}_${key}`, phone: `08${String(Date.now()).slice(-7)}${Object.keys(ids).length}`, status: 'Active', ...extra };
  await Teacher.collection.insertOne(doc);
  ids[key] = doc._id;
};

before(async () => {
  if (skip) return;
  await mongoose.connect(uri);
  await staff('teacher', { role: 'teacher' });
  await staff('support', { role: 'staff', adminRole: 'SUPPORT' });
});

after(async () => {
  if (skip) return;
  await Student.collection.deleteMany({ name: { $regex: `^${tag}` } });
  await Teacher.collection.deleteMany({ name: { $regex: `^${tag}` } });
  await Group.collection.deleteMany({ name: tag });
  await mongoose.disconnect();
});

test('tài khoản miễn phí: chỉ nhắn được chuyên viên hỗ trợ và AI', { skip }, async () => {
  const free = await student('free', {});
  const expired = await student('expired', { freeUnlocked: true, subscription: { plan: 'monthly', expiresAt: new Date(Date.now() - 864e5) } });
  for (const actor of [free, expired]) {
    const toSupport = await canSendMessage(actor, String(ids.support), 'staff');
    assert.equal(toSupport.allowed, true, toSupport.reason);
    assert.equal((await canSendMessage(actor, 'ai_support', 'system')).allowed, true);
    const toTeacher = await canSendMessage(actor, String(ids.teacher), 'teacher');
    assert.equal(toTeacher.allowed, false);
    assert.equal(toTeacher.policy, 'FREE_SUPPORT_ONLY');
    const contacts = (await listDiscoverableContacts(actor)).map((c) => c.id);
    assert.ok(contacts.includes(String(ids.support)));
    assert.ok(!contacts.includes(String(ids.teacher)));
  }
  const group = await Group.collection.insertOne({ name: tag, participants: [{ userId: free.id, role: 'student' }] });
  const sent = await sendCanonicalMessage({ sender: free, isGroup: true, groupId: String(group.insertedId), content: 'x' });
  assert.equal(sent.code, 'FREE_PORTAL_LOCKED');
});

test('tài khoản đã có gói vẫn nhắn được giảng viên của mình', { skip }, async () => {
  const paid = await student('paid', { freeUnlocked: true });
  assert.equal((await canSendMessage(paid, String(ids.teacher), 'teacher')).allowed, true);
  assert.ok((await listDiscoverableContacts(paid)).some((c) => c.id === String(ids.teacher)));
});

test('cổng máy chủ: mở tin nhắn và chat AI, vẫn khóa cuộc gọi', () => {
  const free = { freePortal: true, freeUnlocked: false, enrollments: [] };
  const blocked = (originalUrl) => isFreePortalRequestBlocked({ originalUrl }, free);
  for (const url of ['/api/messages/contacts', '/api/ai-support/open', '/api/ai-support/message']) assert.equal(blocked(url), false, url);
  for (const url of ['/api/calls/history', '/api/assignments', '/api/quizzes', '/api/proctor']) assert.equal(blocked(url), true, url);
  assert.equal(isAllowedWhenExpired({ originalUrl: '/api/ai-support/open' }, free), true);
});
