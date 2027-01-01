'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '../..');
const readUtf8 = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('vnScheduleClock & isMeetJoinWindow are invariant across foreign OS timezones and trigger at exact VN start time', () => {
  const zones = ['America/New_York', 'America/Los_Angeles', 'Europe/London', 'Asia/Tokyo', 'Australia/Sydney'];
  const moduleUrl = require('node:url').pathToFileURL(path.join(ROOT, 'client/src/utils/meetJoin.js')).href;

  const script = `
    import(${JSON.stringify(moduleUrl)}).then((m) => {
      const before = Date.parse('2026-12-28T11:59:59Z'); // 18:59:59 VN
      const exact  = Date.parse('2026-12-28T12:00:00Z'); // 19:00:00 VN
      const during = Date.parse('2026-12-28T13:59:59Z'); // 20:59:59 VN
      const ended  = Date.parse('2026-12-28T14:00:00Z'); // 21:00:00 VN

      const cBefore = m.vnScheduleClock(before);
      const cExact  = m.vnScheduleClock(exact);
      const cDuring = m.vnScheduleClock(during);
      const cEnded  = m.vnScheduleClock(ended);

      const out = {
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        slotStartMs: m.vnSlotStartMs('2026-12-28', '19:00'),
        expectedExact: exact,
        beforeDay: cBefore.day,
        beforeMin: cBefore.minutes,
        beforeOpen: m.isMeetJoinWindow({ day: '2026-12-28', startTime: '19:00', endTime: '21:00', nowDay: cBefore.day, nowMinutes: cBefore.minutes }),
        exactDay: cExact.day,
        exactMin: cExact.minutes,
        exactOpen: m.isMeetJoinWindow({ day: '2026-12-28', startTime: '19:00', endTime: '21:00', nowDay: cExact.day, nowMinutes: cExact.minutes }),
        duringOpen: m.isMeetJoinWindow({ day: '2026-12-28', startTime: '19:00', endTime: '21:00', nowDay: cDuring.day, nowMinutes: cDuring.minutes }),
        endedOpen: m.isMeetJoinWindow({ day: '2026-12-28', startTime: '19:00', endTime: '21:00', nowDay: cEnded.day, nowMinutes: cEnded.minutes }),
        weekday: m.vnWeekdayLabel('2026-12-28'),
        dateKeyFromUtcLate: m.vnDateKeyFromInput('2026-12-27T18:30:00Z'), // 2026-12-28 01:30 VN
      };
      console.log(JSON.stringify(out));
    });
  `;

  for (const tz of zones) {
    const raw = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    }).trim();
    const res = JSON.parse(raw);
    assert.equal(res.slotStartMs, res.expectedExact, `${tz}: vnSlotStartMs matches 19:00 VN UTC epoch`);
    assert.equal(res.beforeDay, '2026-12-28', `${tz}: 18:59:59 VN date`);
    assert.equal(res.beforeMin, 18 * 60 + 59, `${tz}: 18:59:59 VN minutes`);
    assert.equal(res.beforeOpen, false, `${tz}: 18:59:59 VN must NOT pop early`);
    assert.equal(res.exactDay, '2026-12-28', `${tz}: 19:00:00 VN date`);
    assert.equal(res.exactMin, 19 * 60, `${tz}: 19:00:00 VN minutes`);
    assert.equal(res.exactOpen, true, `${tz}: 19:00:00 VN must pop exactly on time`);
    assert.equal(res.duringOpen, true, `${tz}: 20:59:59 VN still live`);
    assert.equal(res.endedOpen, false, `${tz}: 21:00:00 VN ended`);
    assert.equal(res.weekday, 'Thứ Hai', `${tz}: weekday label matches VN calendar`);
    assert.equal(res.dateKeyFromUtcLate, '2026-12-28', `${tz}: UTC 18:30 rolls over to next VN day`);
  }
});

test('syncServerClock compensates client clock drift cleanly', async () => {
  const { syncServerClock, getServerNowMs, resetServerClockOffset } = await import('../../client/src/utils/meetJoin.js');
  try {
    resetServerClockOffset();
    const fakeServerBehind = Date.now() - 3 * 60 * 1000;
    syncServerClock(fakeServerBehind, 0);
    const diffBehind = getServerNowMs() - fakeServerBehind;
    assert.ok(Math.abs(diffBehind) < 1000, '3-min fast device clock snaps back to server time');

    const fakeServerAhead = Date.now() + 3 * 60 * 1000;
    syncServerClock(fakeServerAhead, 200);
    const diffAhead = getServerNowMs() - (fakeServerAhead + 100);
    assert.ok(Math.abs(diffAhead) < 1000, '3-min slow device clock snaps forward with half-RTT');

    // Invalid timestamp ignored
    const beforeInvalid = getServerNowMs();
    syncServerClock(1000, 0);
    assert.ok(Math.abs(getServerNowMs() - beforeInvalid) < 500, 'pre-2020 bogus timestamp ignored');
  } finally {
    resetServerClockOffset();
  }
});

test('Messaging flow audit fixes are wired across Backend, Web, and Mobile', () => {
  const messageModel = readUtf8('models/Message.js');
  assert.ok(messageModel.includes('readBy:'), 'Message schema stores per-user readBy array');

  const directSvc = readUtf8('services/directMessageService.js');
  const groupEmitIdx = directSvc.indexOf("emitToRooms(io, targetRooms, 'message:receive', clientMessage);");
  assert.ok(groupEmitIdx > 0);
  assert.ok(
    directSvc.slice(groupEmitIdx, groupEmitIdx + 220).includes("notifyUser(senderRole, senderId, 'message:sent', clientMessage);"),
    'directMessageService emits message:sent to sender for group messages',
  );

  const server = readUtf8('server.js');
  const typingStopIdx = server.indexOf("socket.on('typing:stop'");
  assert.ok(typingStopIdx > 0);
  assert.ok(
    server.slice(typingStopIdx, typingStopIdx + 600).includes("socket.to(`group_${gid}`).emit('typing:hide'"),
    'server typing:stop emits typing:hide to group room',
  );
  assert.ok(server.includes("exposedHeaders: ['X-Server-Time', 'Date']"), 'CORS exposes X-Server-Time header');
  assert.ok(server.includes("socket.emit('server:time'"), 'server emits server:time on socket register');

  const msgRoutes = readUtf8('routes/messageRoutes.js');
  assert.ok(msgRoutes.includes('function resolveViewerReadState('), 'messageRoutes computes per-user read state for groups');
  assert.ok(msgRoutes.includes('isGroup: { $ne: true },'), 'GET /conversations excludes raw group documents');
  assert.ok(msgRoutes.includes('hiddenFor: { $nin: viewerTargetIds },'), 'GET /conversations excludes soft-deleted messages');
  assert.ok(msgRoutes.includes('viewerTargetSet.has(String(lm.receiverId'), 'GET /conversations handles ObjectId admin mailbox');
  assert.ok(msgRoutes.includes('$addToSet: { readBy: { $each: receiverTargets } }'), 'PUT /read updates readBy per member');
  assert.ok(msgRoutes.includes('selfSync: true'), 'PUT /read syncs read_ack to reader other sessions');
  assert.ok(msgRoutes.includes("readBy: { $nin: targetIds }"), 'GET /groups/user computes per-user unread');
  assert.ok(msgRoutes.includes('recipientRejected: { $ne: true },'), 'GET /unread excludes rejected messages');
  assert.ok(msgRoutes.includes('conversationId: message.conversationId,'), 'group message:recall includes conversationId');

  const useMsg = readUtf8('client/src/context/useDataMessaging.js');
  assert.ok(useMsg.includes('joinGroupChat?.(newGroupId)'), 'Web useDataMessaging joins new group room immediately');
  assert.ok(useMsg.includes('readerIsSelf'), 'Web useDataMessaging distinguishes selfSync vs peer read_ack');

  const mobileMsg = readUtf8('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
  assert.ok(
    mobileMsg.includes('event.selfSync === true || (event.readerId && String(event.readerId) === String(user.id))'),
    'Mobile Conversation ignores own read_ack so outgoing messages stay unread until peer reads',
  );
});

test('Schedule routes dayRange and mobile/web schedule helpers use pure VN UTC+7', () => {
  const schedRoutes = readUtf8('routes/scheduleRoutes.js');
  assert.ok(schedRoutes.includes('T00:00:00+07:00') && schedRoutes.includes('T23:59:59.999+07:00'), 'dayRange uses VN +07:00 bounds');

  const features = readUtf8('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(features.includes("Date.UTC(vnYear, vnMonth - 1, vnDayNum"), 'Mobile schedule week grid uses VN UTC date math');
  assert.ok(features.includes("item.date === todayKey || item.dateLabel === 'Hôm nay'"), 'Mobile Hôm nay filter compares YYYY-MM-DD');

  const webAlert = readUtf8('client/src/components/student/MeetStartAlert.jsx');
  assert.ok(webAlert.includes('hasRealCourseEnrollment(session)'), 'Web MeetStartAlert does not skip /schedules for upgraded DewSkill accounts');
  assert.ok(webAlert.includes('nextStartTimerRef'), 'Web MeetStartAlert schedules exact HH:mm:00 timeout');

  const mobileAlert = readUtf8('thang-tin-hoc-mobile/src/components/MeetStartAlert.tsx');
  assert.ok(mobileAlert.includes('hasRealCourseEnrollment(currentUser)'), 'Mobile MeetStartAlert does not skip /schedules for upgraded DewSkill accounts');
  assert.ok(mobileAlert.includes('nextStartTimerRef'), 'Mobile MeetStartAlert schedules exact HH:mm:00 timeout');
});
