const express = require('express');
const path = require('path');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const hpp = require('hpp');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const dotenv = require('dotenv');
const mongoSanitize = require('./middleware/mongoSanitize');
const { Server } = require('socket.io');
const cron = require('node-cron');
const pinoHttp = require('pino-http');
const connectDB = require('./config/db');

if (process.env.NODE_ENV !== 'test') dotenv.config();
require('./config/validateEnv')();

const logger = require('./config/logger');
const { buildConversationId } = require('./utils/chatConversationId');
const { getMessagingRole } = require('./utils/messagingRoles');
const { canInitiateCall } = require('./services/callDirectionPolicy');
const { logDelivery } = require('./services/messagingObservability');

const app = express();
const server = http.createServer(app);

const trustProxy = process.env.TRUST_PROXY === '0' ? false : (parseInt(process.env.TRUST_PROXY, 10) || 1);
app.set('trust proxy', trustProxy);

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';
const cookieSecret = process.env.COOKIE_SECRET || process.env.SESSION_SECRET || process.env.JWT_SECRET;

const viteLocalOrigins = [5173, 5174, 5175, 5176, 5177].flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`]);
const extraAllowedOrigins = String(process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.FRONTEND_URL,
  'https://giasutinhoc.com',
  'https://www.giasutinhoc.com',
  'https://giasutinhoc24h.com',
  'https://www.giasutinhoc24h.com',
  'https://dashboard.giasutinhoc24h.com',
  'https://dashboard.thangtinhoc.edu.vn',
  ...extraAllowedOrigins,
  ...(!isProd ? [...viteLocalOrigins, 'http://localhost:3000', 'http://127.0.0.1:3000'] : []),
].filter(Boolean);

const corsOriginFn = (origin, cb) => {
  if (!origin) return cb(null, true);
  if (allowedOrigins.includes(origin)) return cb(null, true);
  if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
  if (!isProd && /^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(origin)) return cb(null, true);
  cb(null, false);
};

const io = new Server(server, {
  cors: {
    origin: corsOriginFn,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

const { attachSocketIoAdapter } = require('./config/socketIoAdapter');
const presenceStore = require('./config/presenceStore');
const {
  extractAssignedTeacherIds,
  buildScopedPresencePayloads,
} = require('./services/presenceScoping');

/** Compat Map-like view cho authRoutes / legacy */
const onlineUsers = {
  has(key) { return Boolean(presenceStore.getPresence(key)); },
  get(key) { return presenceStore.getPresence(key); },
  values() {
    const arr = presenceStore.listPresence();
    return {
      [Symbol.iterator]: function* () { yield* arr; },
    };
  },
  entries() {
    const arr = presenceStore.listPresence();
    return {
      [Symbol.iterator]: function* () {
        for (const u of arr) yield [`${u.role}_${u.userId}`, u];
      },
    };
  },
  get size() { return presenceStore.listPresence().length; },
};

const lastSeenMap = new Map();
const LAST_SEEN_MAX = 5000;

// ==========================================
// MIDDLEWARE
// ==========================================
app.use(compression({ level: 6, threshold: 1024 }));

// Static uploads - không gắn CSP Helmet (tránh header gây nhiễu khi tải file)
function safeDownloadFilename(name) {
  const s = String(name || '').replace(/[/\\?\0\r\n]/g, '_').trim();
  if (!s || s === '.' || s === '..') return '';
  return s.slice(0, 240);
}

const { uploadsAuthMiddleware } = require('./middleware/uploadsAuth');

function applyUploadSecurityHeaders(req, res) {
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox",
  );
  const reqPath = String(req.path || '');
  const isPublicMediaAsset = /^\/(?:favicon|logo|avatars|images|feed|blog|center-info|popup|invoice_logo)\//i.test(reqPath);
  if (isPublicMediaAsset) {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', /^\/(?:favicon|logo)\//i.test(reqPath) ? 'public, max-age=300' : 'public, max-age=3600');
  }
  const forceDownload = req.query?.download === '1' || req.query?.download === 'true' || !!req.query?.downloadAs;
  const isScriptable = /\.(html?|xhtml|svg|xml|js|mjs)$/i.test(reqPath);
  const isArchive = /\.(zip|rar|7z|tar)$/i.test(reqPath);
  const isViewable = /\.(pdf|png|jpe?g|gif|webp|ico|mp4|webm)$/i.test(reqPath);
  const isOffice = /\.(docx?|xlsx?|pptx?)$/i.test(reqPath);

  if (forceDownload || isArchive || isScriptable) {
    const diskName = decodeURIComponent(reqPath.split('/').pop() || 'file');
    const customName = safeDownloadFilename(req.query?.downloadAs);
    const useName = customName || diskName;
    const asciiFallback = useName.replace(/[^\x20-\x7E]/g, '_') || diskName;
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(useName)}`,
    );
  } else if (isViewable || isOffice) {
    res.setHeader('Content-Disposition', 'inline');
  }
}

app.use('/uploads', uploadsAuthMiddleware, (req, res, next) => {
  applyUploadSecurityHeaders(req, res);
  next();
}, express.static(path.join(__dirname, 'uploads')));

app.use('/api/public/email-assets', (_req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  next();
}, express.static(path.join(__dirname, 'assets', 'email')));

app.use(helmet({
  contentSecurityPolicy: isProd ? {
    useDefaults: true,
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  } : false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(cors({ origin: corsOriginFn, credentials: true, exposedHeaders: ['X-Server-Time', 'Date'] }));
app.use('/api', (_req, res, next) => {
  res.setHeader('X-Server-Time', String(Date.now()));
  next();
});
app.use(cookieParser(cookieSecret));

const { csrfProtection } = require('./middleware/csrf');
app.use('/api', csrfProtection);

const sessionOptions = {
  name: 'qcms.sid',
  secret: cookieSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 15 * 60 * 1000,
  },
};

if (isProd && process.env.MONGODB_URI) {
  try {
    const connectMongo = require('connect-mongo');
    const MongoStore = connectMongo?.create
      ? connectMongo
      : (connectMongo?.default || connectMongo?.MongoStore || connectMongo);
    sessionOptions.store = MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      mongoOptions: connectDB.resolveMongoConnectOptions(process.env.MONGODB_URI),
      collectionName: 'sessions',
      ttl: 60 * 60 * 24, // 1 day
      crypto: process.env.SESSION_ENCRYPTION_KEY
        ? { secret: process.env.SESSION_ENCRYPTION_KEY }
        : undefined,
    });
  } catch (e) {
    logger.error({ err: e.message }, 'connect-mongo unavailable in production');
    throw e;
  }
}

app.use(session(sessionOptions));

app.use(pinoHttp({ logger }));
app.use(require('./shared/middleware/requestContext'));

const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || '10mb';
app.use(express.json({
  limit: JSON_BODY_LIMIT,
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: true, limit: JSON_BODY_LIMIT }));
app.use((req, res, next) => {
  const origJson = res.json.bind(res);
  res.json = (body) => {
    if (!res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    return origJson(body);
  };
  next();
});
app.use(mongoSanitize({ replaceWith: '_' }));
app.use(hpp());

app.get('/healthz', (req, res) => {
  // Public probe - nhe, tuong thich cu; chi tiet o /api/monitoring/*
  const monitoring = require('./services/monitoringService');
  const h = monitoring.getHealth();
  res.status(h.ok ? 200 : 503).json({
    ok: h.ok,
    status: h.status,
    db: h.db.status,
    redis: h.redis.status,
    queue: h.queue.mode,
    uptime: h.uptimeSec,
    memory: { rssMb: h.memory.rssMb, heapUsedMb: h.memory.heapUsedMb },
  });
});

// Phase 10 load-test probe - loopback only, gated by PHASE10_LOADTEST=1
if (process.env.PHASE10_LOADTEST === '1') {
  const { monitorEventLoopDelay } = require('perf_hooks');
  const elHistogram = monitorEventLoopDelay({ resolution: 20 });
  elHistogram.enable();
  let lastCpu = process.cpuUsage();
  let lastCpuAt = Date.now();
  app.get('/__phase10/stats', (req, res) => {
    const ra = req.socket.remoteAddress || '';
    const loopback =
      ra === '127.0.0.1' ||
      ra === '::1' ||
      ra === '::ffff:127.0.0.1';
    if (!loopback) return res.status(403).json({ ok: false });
    const now = Date.now();
    const cpu = process.cpuUsage(lastCpu);
    const elapsedMs = Math.max(1, now - lastCpuAt);
    lastCpu = process.cpuUsage();
    lastCpuAt = now;
    const cpuPct = Math.min(100, ((cpu.user + cpu.system) / 1000 / elapsedMs) * 100);
    const mem = process.memoryUsage();
    const nsToMs = (ns) => Math.round((Number(ns) / 1e6) * 1000) / 1000;
    res.json({
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      sockets: typeof io?.engine?.clientsCount === 'number' ? io.engine.clientsCount : null,
      memory: {
        rssMb: Math.round((mem.rss / 1048576) * 10) / 10,
        heapUsedMb: Math.round((mem.heapUsed / 1048576) * 10) / 10,
        heapTotalMb: Math.round((mem.heapTotal / 1048576) * 10) / 10,
        externalMb: Math.round((mem.external / 1048576) * 10) / 10,
      },
      cpuPct: Math.round(cpuPct * 10) / 10,
      eventLoopMs: {
        mean: nsToMs(elHistogram.mean),
        max: nsToMs(elHistogram.max),
        p50: nsToMs(elHistogram.percentile(50)),
        p95: nsToMs(elHistogram.percentile(95)),
        p99: nsToMs(elHistogram.percentile(99)),
      },
    });
    elHistogram.reset();
  });
}

// Phase 8.20C - loopback-only RUNTIME evidence export (NOT under /api public proxy)
app.use('/internal/rbac', require('./routes/internalRbacRoutes'));

// Request metrics (Phase 10) - truoc routes API
app.use(require('./middleware/requestMetrics'));

app.set('io', io);
require('./config/socketHub').setIo(io);
app.set('onlineUsers', onlineUsers);
global.io = io;

const systemLogger = require('./middleware/systemLogger');
app.use(systemLogger);

const { apiRateLimitUnlessAuth } = require('./middleware/apiRateLimit');
app.use('/api', apiRateLimitUnlessAuth);

const dbReady = connectDB();
const outboxWorker = require('./shared/outbox/OutboxWorker');
if (!isTest) outboxWorker.start();

// ==========================================
// SOCKET.IO - REAL-TIME
// ==========================================
const { socketAuthMiddleware } = require('./middleware/socketAuth');
const Group = require('./models/Group');
const CallHistory = require('./models/CallHistory');
const {
  callParticipantKey,
  reserveCallParticipants,
  releaseCallParticipants,
  resolveCallEndStatus,
  getCallDurationSeconds,
  findCallRecipientSockets,
  CALL_RECONNECT_GRACE_MS,
  callSideOf,
  mayControlCall,
} = require('./utils/callSessionRegistry');

function socketUserId(user) {
  return String(user?.id || user?._id || '');
}

function isAdminSocketUser(user) {
  if (!user) return false;
  return user.id === 'admin' || user.role === 'admin' || user.role === 'staff';
}

function trimLastSeenMap() {
  if (lastSeenMap.size <= LAST_SEEN_MAX) return;
  const entries = [...lastSeenMap.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const remove = entries.length - LAST_SEEN_MAX;
  for (let i = 0; i < remove; i++) {
    lastSeenMap.delete(entries[i][0]);
  }
}

/** Presence theo chi nhánh - Super/High/Staff/Support nhận full list qua ALL_*.
 *  Teacher nhận payload qua teacher_<id> gồm GV/nhân sự + các HV được phân công cho mình đang online.
 *  Student nhận list scoped theo presence_<branchId> / presence_none (ẩn hoàn toàn HV khác).
 *  Ops roles must not join presence_* (see register) or the second emit overwrites. */
function broadcastOnlinePresence() {
  const sockets = io?.sockets?.sockets;
  if (sockets) {
    presenceStore.dropOfflineSockets((socketId) => sockets.has(socketId));
  }
  const all = presenceStore.listPresence();
  const { full, byBranchRoom, byTeacherRoom } = buildScopedPresencePayloads(all);

  io.to('ALL_ADMIN').to('ALL_STAFF').to('ALL_SUPPORT').emit('users:online', full);

  for (const [teacherRoom, teacherPayload] of byTeacherRoom.entries()) {
    io.to(teacherRoom).emit('users:online', teacherPayload);
  }

  for (const [room, payload] of byBranchRoom.entries()) {
    io.to(room).emit('users:online', payload);
  }
}

let presenceBroadcastTimer = null;
let lastSeenBroadcastTimer = null;
const PRESENCE_DEBOUNCE_MS = 250;

/** Gộp nhiều thay đổi kết nối/ngắt kết nối trong 250ms thành 1 lần phát users:online để tránh bão sự kiện. */
function scheduleBroadcastOnlinePresence() {
  if (presenceBroadcastTimer) return;
  presenceBroadcastTimer = setTimeout(() => {
    presenceBroadcastTimer = null;
    try { broadcastOnlinePresence(); } catch (err) {
      logger.warn({ err: err.message }, 'broadcastOnlinePresence failed');
    }
  }, PRESENCE_DEBOUNCE_MS);
  if (typeof presenceBroadcastTimer.unref === 'function') presenceBroadcastTimer.unref();
}

function scheduleBroadcastLastSeen() {
  if (lastSeenBroadcastTimer) return;
  lastSeenBroadcastTimer = setTimeout(() => {
    lastSeenBroadcastTimer = null;
    try {
      io.to('ALL_ADMIN').to('ALL_STAFF').to('ALL_SUPPORT').to('ALL_TEACHER').to('ALL_STUDENT')
        .emit('users:lastSeen', Object.fromEntries(lastSeenMap));
    } catch (err) {
      logger.warn({ err: err.message }, 'broadcast lastSeen failed');
    }
  }, PRESENCE_DEBOUNCE_MS);
  if (typeof lastSeenBroadcastTimer.unref === 'function') lastSeenBroadcastTimer.unref();
}

presenceStore.onPresenceChange(() => {
  scheduleBroadcastOnlinePresence();
});

const activeCallSessions = new Map();
const activeCallByParticipant = new Map();
app.set('activeCallSessions', activeCallSessions);

function emitCallHistoryUpdated(callMeta = {}, patch = {}) {
  if (!io) return;
  const rooms = [...new Set([
    callMeta.callerSocketRoom,
    callMeta.callerId,
    callMeta.caller?.id,
    callMeta.peerSocketRoom,
    callMeta.peerId,
    callMeta.peer?.id,
  ].map((value) => String(value || '').trim()).filter(Boolean))];
  if (!rooms.length) return;
  const payload = {
    callId: String(callMeta.callId || ''),
    conversationId: String(callMeta.conversationId || ''),
    ...(patch.status ? { status: patch.status } : {}),
    ...(typeof patch.durationSeconds === 'number' ? { durationSeconds: patch.durationSeconds } : {}),
    ...(patch.endedAt
      ? { endedAt: patch.endedAt instanceof Date ? patch.endedAt.toISOString() : patch.endedAt }
      : {}),
    ...(patch.reason != null ? { reason: String(patch.reason).slice(0, 100) } : {}),
  };
  for (const room of rooms) {
    io.to(room).emit('call:history-updated', payload);
  }
}

function persistCallHistory(entry) {
  return CallHistory.findOneAndUpdate(
    { callId: entry.callId },
    { $setOnInsert: entry },
    { upsert: true, new: true },
  ).exec().catch((error) => {
    logger.error({ err: error.message, callId: entry.callId }, 'Call history write failed');
    return null;
  });
}

function updateCallHistory(call, updates) {
  const pendingUpdate = Promise.resolve(call.historyPromise)
    .then(() => CallHistory.findOneAndUpdate(
      { callId: call.callId },
      { $set: updates },
      { new: true },
    ).exec())
    .catch((error) => {
      logger.error({ err: error.message, callId: call.callId }, 'Call history update failed');
      return null;
    });
  call.historyPromise = pendingUpdate;
  return pendingUpdate;
}

io.use(socketAuthMiddleware);

io.on('connection', (socket) => {
  console.log(`🔌 Socket connected: ${socket.id}`);
  require('./services/classRoomSocket').registerClassRoomSocket(io, socket);

  if (socket.user) {
    const uid = socketUserId(socket.user);
    const mRole = getMessagingRole(socket.user);
    if (uid) socket.join(uid);
    if (socket.sessionId) socket.join(`session:${socket.sessionId}`);
    if (socket.deviceSessionId) socket.join(`dsid:${socket.deviceSessionId}`);
    socket.join('feed_room');
    if (mRole) {
      const uRole = mRole.toUpperCase();
      socket.join(`ALL_${uRole}`);
      if (mRole === 'student') {
        socket.join(`student_${uid}`);
        if (mongoose.Types.ObjectId.isValid(uid)) {
          const Student = require('./models/Student');
          Student.findById(uid).select('accountType freePortal').lean()
            .then((doc) => {
              if (doc && doc.accountType !== 'dewskill' && doc.freePortal !== true) {
                socket.join('CENTER_STUDENTS');
              }
            })
            .catch(() => {});
        }
      }
      if (mRole === 'teacher') socket.join(`teacher_${uid}`);
      if (mRole === 'admin' || mRole === 'staff') socket.join('admin_room');
    }
  }

  // Đăng ký user online - CHẶN SPOOFING: lấy ID/Role từ JWT thay vì tin client 100%
  socket.on('register', async ({ branchId: _clientBranchId, branchCode: _clientBranchCode } = {}) => {
    if (!socket.user) return;

    const userId = socketUserId(socket.user);
    const messagingRole = getMessagingRole(socket.user);
    const name = socket.user.name || 'User';
    const key = `${messagingRole}_${userId}`;
    // Branch chỉ từ JWT - không tin client (chống spoof room)
    const resolvedBranchId = socket.user.branchId || null;
    const resolvedBranchCode = socket.user.branchCode || '';

    let assignedTeacherIds = [];
    if (messagingRole === 'student') {
      if (mongoose.Types.ObjectId.isValid(userId)) {
        const Student = require('./models/Student');
        const Teacher = require('./models/Teacher');
        const [studentDoc, linkedTeachers] = await Promise.all([
          Student.findByIdAndUpdate(userId, { $set: { lastAccessAt: new Date() } })
            .select('accountType freePortal teacherId enrollments.teacherId enrollments.status')
            .lean()
            .catch(() => null),
          Teacher.find({ assignedStudents: userId })
            .select('_id')
            .lean()
            .catch(() => []),
        ]);
        if (studentDoc && studentDoc.accountType !== 'dewskill' && studentDoc.freePortal !== true) {
          socket.join('CENTER_STUDENTS');
        }
        assignedTeacherIds = extractAssignedTeacherIds(
          studentDoc,
          (Array.isArray(linkedTeachers) ? linkedTeachers : []).map((t) => t._id),
        );
      } else if (socket.user.teacherId) {
        assignedTeacherIds = [String(socket.user.teacherId)];
      }
    } else if (messagingRole === 'teacher') {
      socket.join(`teacher_${userId}`);
    }

    const presenceKey = socket.sessionId ? `${key}:mobile:${socket.sessionId}` : key;
    await presenceStore.upsertPresence(presenceKey, {
      socketId: socket.id,
      userId,
      role: messagingRole,
      adminRole: socket.user.adminRole || null,
      name,
      avatar: socket.user.avatar || '',
      branchId: resolvedBranchId,
      branchCode: resolvedBranchCode,
      assignedTeacherIds,
      connectedAt: new Date().toISOString(),
    });

    console.log(`👤 Online (Verified): ${name} (${messagingRole}) - ${key}`);

    // Join rooms for Centralized Notification Service
    socket.join(userId);           // Unique user room
    socket.join('feed_room');       // Bang tin (realtime) - không join GLOBAL data bus
    // Explicit deny: never honor client-requested GLOBAL
    try { socket.leave('GLOBAL'); } catch { /* ignore */ }

    if (messagingRole) {
      const uRole = messagingRole.toUpperCase();
      socket.join(`ALL_${uRole}`);

      if (socket.user.adminRole === 'STAFF') {
        socket.join('ALL_STAFF');
      }
      if (socket.user.adminRole === 'SUPPORT' || messagingRole === 'support') {
        socket.join('ALL_SUPPORT');
      }
      if (userId === 'admin' || socket.user?.adminRole === 'SUPER_ADMIN') {
        socket.join('ALL_ADMIN');
        socket.join('ALL_SUPER_ADMIN');
      } else if (socket.user?.adminRole === 'HIGH_ADMIN') {
        socket.join('ALL_ADMIN');
      }

      // STAFF / SUPPORT / SUPER / HIGH already get the full presence list via ALL_*.
      // Teacher gets scoped list (ops + branch teachers + assigned students) via teacher_<id>.
      // Do NOT also join presence_* for Ops/Teacher - the student branch emit would overwrite FE state.
      const getsFullPresence = (
        userId === 'admin'
        || socket.user?.adminRole === 'SUPER_ADMIN'
        || socket.user?.adminRole === 'HIGH_ADMIN'
        || socket.user?.adminRole === 'STAFF'
        || socket.user?.adminRole === 'SUPPORT'
        || messagingRole === 'staff'
        || messagingRole === 'admin'
      );

      if (resolvedBranchId) {
        const bid = resolvedBranchId;
        socket.join(`ALL_${uRole}_${bid}`);
        // Chỉ STAFF/Admin quản lý chi nhánh mới vào room vận hành branch_<id> (tránh lộ aiPackage:paid & data:refresh cho HV/GV)
        if (getsFullPresence) {
          socket.join(`branch_${bid}`);
        } else if (messagingRole !== 'teacher') {
          socket.join(`presence_${bid}`);
        }
      } else if (!getsFullPresence) {
        if (messagingRole !== 'teacher') {
          socket.join('presence_none');
        }
      }

      if (resolvedBranchCode) {
        const bcode = resolvedBranchCode;
        socket.join(`ALL_${uRole}_${bcode}`);
      }
    }

    // Tự động join các room nhóm chat của user
    try {
      const GroupModel = require('./models/Group');
      const targetUserIds = [...new Set([
        String(userId || ''),
        String(socket.user.id || ''),
        String(socket.user._id || ''),
        ...(socket.user?.adminRole === 'SUPER_ADMIN' || userId === 'admin' ? ['admin'] : []),
      ].filter(Boolean))];
      GroupModel.find({
        'participants.userId': { $in: targetUserIds },
      }).select('_id').lean().then((userGroups) => {
        (userGroups || []).forEach((g) => {
          if (g?._id) socket.join(`group_${g._id}`);
        });
      }).catch(() => { });
    } catch (_) { /* ignore */ }

    // Broadcast danh sách online (scoped, gộp nhịp chống bão kết nối)
    scheduleBroadcastOnlinePresence();
    // Gửi lại lịch sử truy cập gần nhất cho socket mới sau khi reload trang.
    socket.emit('users:lastSeen', Object.fromEntries(lastSeenMap));
    socket.emit('server:time', { nowMs: Date.now() });
  });

  // ── Nhắn tin 1-1 - luôn lấy người gửi từ JWT (socket.user), không tin client ──
  // BUG-13: Simple rate limiting cho socket events (dọn dẹp nội bộ, không tạo setInterval mỗi socket)
  const socketRateMap = new Map();
  const SOCKET_MSG_LIMIT = 30; // max messages per window
  const SOCKET_MSG_WINDOW = 10_000; // 10 seconds

  function checkSocketRate(key) {
    const now = Date.now();
    if (socketRateMap.size > 50) {
      for (const [k, v] of socketRateMap) {
        if (now - v.start > SOCKET_MSG_WINDOW * 2) socketRateMap.delete(k);
      }
    }
    let entry = socketRateMap.get(key);
    if (!entry || now - entry.start > SOCKET_MSG_WINDOW) {
      entry = { start: now, count: 0 };
    }
    entry.count++;
    socketRateMap.set(key, entry);
    return entry.count <= SOCKET_MSG_LIMIT;
  }

  const callInviteAttempts = [];
  function getCallPeer(conversationId) {
    if (!socket.user) return null;
    const { canViewConversation } = require('./services/messagingPolicy');
    if (!canViewConversation(socket.user, conversationId).allowed) return null;
    return require('./utils/callSignalingPolicy').resolveCallPeer(socket.user, conversationId);
  }
  function removeCall(callId) {
    const call = activeCallSessions.get(callId);
    if (!call) return null;
    clearTimeout(call.timeout);
    for (const hold of Object.values(call.lost)) clearTimeout(hold?.timer);
    activeCallSessions.delete(callId);
    releaseCallParticipants(activeCallByParticipant, call);
    return call;
  }
  // Máy khách chỉ nhận tin có đủ callId và conversationId, thiếu một mã là màn hình gọi đứng im
  function sendCallError(code, data) {
    socket.emit('call:error', {
      code,
      callId: String(data?.callId || ''),
      conversationId: String(data?.conversationId || ''),
    });
  }
  function currentCallParticipant() {
    return { id: socketUserId(socket.user), role: getMessagingRole(socket.user) };
  }
  // Tin báo hiệu chỉ gửi tới thiết bị đang gọi; đang rớt mạng thì giữ lại tới khi nối lại
  function sendCallSignal(call, side, eventName, payload) {
    const hold = call.lost[side];
    if (hold) {
      if (hold.queue.length < 200) hold.queue.push([eventName, payload]);
      return;
    }
    io.to(call.sockets[side] || call[side].id).emit(eventName, payload);
  }
  function attachCallDevice(call, side) {
    const hold = call.lost[side];
    call.sockets[side] = socket.id;
    call.lost[side] = null;
    if (!hold) return;
    clearTimeout(hold.timer);
    for (const [eventName, payload] of hold.queue) socket.emit(eventName, payload);
  }
  function endLostCall(call, side) {
    const peerRoom = side === 'caller' ? call.peerSocketRoom : call.callerSocketRoom;
    const status = call.status === 'ringing' ? 'missed' : 'completed';
    return finishCall(call, 'call:ended', 'disconnected', peerRoom, status, call[side].id);
  }
  function holdCallForReconnect(call, side) {
    if (call.lost[side]) return;
    call.lost[side] = {
      queue: [],
      timer: setTimeout(() => { void endLostCall(call, side); }, CALL_RECONNECT_GRACE_MS),
    };
  }
  function callSignalPeer(callId, conversationId) {
    const call = activeCallSessions.get(String(callId || ''));
    if (!call || call.conversationId !== String(conversationId || '')) return null;
    if (!getCallPeer(call.conversationId)) return null;
    const side = callSideOf(call, currentCallParticipant());
    if (!side || !mayControlCall(call, side, socket.id)) return null;
    if (call.lost[side]) attachCallDevice(call, side);
    const peerSide = side === 'caller' ? 'peer' : 'caller';
    return { call, side, peerSide, sender: call[side], peer: call[peerSide] };
  }
  function emitMissedCallToPeer(call, status, endedAt, reason) {
    if (status !== 'missed' && status !== 'cancelled') return;
    io.to(call.peerSocketRoom).emit('call:missed', {
      callId: call.callId,
      conversationId: call.conversationId,
      caller: {
        id: call.caller.id,
        role: call.caller.role,
        name: call.caller.name,
      },
      startedAt: call.startedAt instanceof Date ? call.startedAt.toISOString() : call.startedAt,
      endedAt: endedAt instanceof Date ? endedAt.toISOString() : endedAt,
      status,
      reason: String(reason || '').slice(0, 100),
    });
  }
  function finishCall(call, eventName, reason, recipientRoom, status, endedById = '') {
    const removed = removeCall(call.callId);
    if (!removed) return Promise.resolve();
    const endedAt = new Date();
    const durationSeconds = getCallDurationSeconds(removed.answeredAt, endedAt);
    return updateCallHistory(removed, {
      status,
      endedAt,
      endedById: String(endedById || ''),
      reason: String(reason || '').slice(0, 100),
      durationSeconds,
    }).then(() => {
      io.to(recipientRoom || removed.peerSocketRoom).emit(eventName, {
        callId: removed.callId,
        conversationId: removed.conversationId,
        reason,
      });
      emitMissedCallToPeer(removed, status, endedAt, reason);
      emitCallHistoryUpdated(removed, { status, durationSeconds, endedAt, reason });
    });
  }

  function abandonCall(call, status, reason) {
    const removed = removeCall(call.callId);
    if (!removed) return Promise.resolve();
    const endedAt = new Date();
    const durationSeconds = getCallDurationSeconds(removed.answeredAt, endedAt);
    return updateCallHistory(removed, {
      status,
      endedAt,
      reason: String(reason || '').slice(0, 100),
      durationSeconds,
    }).then(() => {
      emitMissedCallToPeer(removed, status, endedAt, reason);
      emitCallHistoryUpdated(removed, { status, durationSeconds, endedAt, reason });
    });
  }

  function recordRejectedAttempt({ callId, conversationId, caller, peer, status, reason }) {
    const now = new Date();
    return persistCallHistory({
      callId,
      conversationId,
      callerId: caller.id,
      callerRole: caller.role,
      callerName: caller.name,
      peerId: peer.id,
      peerRole: peer.role,
      peerName: peer.name,
      status,
      startedAt: now,
      endedAt: now,
      endedById: '',
      reason: String(reason || '').slice(0, 100),
      durationSeconds: 0,
    }).then((doc) => {
      emitCallHistoryUpdated(
        { callId, conversationId, callerId: caller.id, peerId: peer.id },
        { status, durationSeconds: 0, endedAt: now, reason },
      );
      return doc;
    });
  }

  socket.on('call:invite', async (data = {}) => {
    if (!socket.user || !data || typeof data !== 'object') return;
    const callId = String(data.callId || '');
    const conversationId = String(data.conversationId || '');
    if (!/^[\w-]{8,100}$/.test(callId) || conversationId.length > 200 || data.callType !== 'audio') {
      sendCallError('INVALID_CALL', data);
      return;
    }

    const now = Date.now();
    while (callInviteAttempts.length && now - callInviteAttempts[0] > 60_000) callInviteAttempts.shift();
    if (callInviteAttempts.length >= 5) {
      sendCallError('CALL_RATE_LIMITED', data);
      return;
    }
    callInviteAttempts.push(now);

    const peerToken = getCallPeer(conversationId);
    if (!peerToken || activeCallSessions.has(callId)) {
      sendCallError('CALL_NOT_ALLOWED', data);
      return;
    }
    if (!canInitiateCall(socket.user, peerToken.role)) {
      sendCallError('CALL_NOT_ALLOWED', data);
      return;
    }

    try {
      const { canSendMessage } = require('./services/messagingPolicy');
      const UserBlock = require('./models/UserBlock');
      const callerIdStr = socketUserId(socket.user);
      const [sendDecision, blocked] = await Promise.all([
        canSendMessage(socket.user, peerToken.id, peerToken.role),
        UserBlock.exists({
          $or: [
            { blockerId: callerIdStr, blockedId: String(peerToken.id) },
            { blockerId: String(peerToken.id), blockedId: callerIdStr },
          ],
        }),
      ]);
      if (!sendDecision.allowed || blocked) {
        sendCallError('CALL_NOT_ALLOWED', data);
        return;
      }
    } catch {
      sendCallError('CALL_NOT_ALLOWED', data);
      return;
    }

    const caller = {
      id: socketUserId(socket.user),
      role: getMessagingRole(socket.user),
      name: String(socket.user.name || 'Người gọi').slice(0, 100),
    };
    const peer = {
      id: peerToken.id,
      role: peerToken.role,
      name: String(data.participantName || '').trim().slice(0, 100)
        || (peerToken.role === 'teacher' ? 'Giảng viên' : 'Học viên'),
    };
    const callerKey = callParticipantKey(caller);
    const peerKey = callParticipantKey(peer);
    if (!caller.id) {
      sendCallError('CALL_NOT_ALLOWED', data);
      return;
    }
    // Gọi lại ngay sau khi rớt mạng: kết thúc cuộc gọi cũ thay vì tự báo bận
    const ownCall = activeCallSessions.get(activeCallByParticipant.get(callerKey));
    const ownSide = ownCall ? callSideOf(ownCall, caller) : null;
    if (ownSide && ownCall.lost[ownSide]) void endLostCall(ownCall, ownSide);
    if (activeCallByParticipant.has(callerKey) || activeCallByParticipant.has(peerKey)) {
      void recordRejectedAttempt({ callId, conversationId, caller, peer, status: 'busy', reason: 'busy' })
        .then(() => sendCallError('USER_BUSY', data));
      return;
    }

    if (activeCallSessions.has(callId) || !reserveCallParticipants(activeCallByParticipant, callId, caller, peer)) {
      void recordRejectedAttempt({ callId, conversationId, caller, peer, status: 'busy', reason: 'busy' })
        .then(() => sendCallError('USER_BUSY', data));
      return;
    }

    const startedAt = new Date();
    const call = {
      callId,
      conversationId,
      caller,
      peer,
      peerSocketRoom: peer.id,
      callerSocketRoom: caller.id,
      sockets: { caller: socket.id, peer: null },
      lost: { caller: null, peer: null },
      offered: false,
      status: 'ringing',
      startedAt,
      answeredAt: null,
      historyPromise: null,
      timeout: setTimeout(() => {
        const expired = activeCallSessions.get(callId);
        if (!expired) return;
        void finishCall(expired, 'call:timeout', 'timeout', expired.callerSocketRoom, 'missed')
          .then(() => io.to(expired.peerSocketRoom).emit('call:ended', { callId, conversationId, reason: 'timeout' }));
      }, 45_000),
    };
    activeCallSessions.set(callId, call);
    call.historyPromise = persistCallHistory({
      callId,
      conversationId,
      callerId: caller.id,
      callerRole: caller.role,
      callerName: caller.name,
      peerId: peer.id,
      peerRole: peer.role,
      peerName: peer.name,
      status: 'ringing',
      startedAt,
      answeredAt: null,
      endedAt: null,
      endedById: '',
      reason: '',
      durationSeconds: 0,
    }).then((doc) => {
      if (doc) emitCallHistoryUpdated(call, { status: 'ringing' });
      return doc;
    });

    socket.emit('call:checking', { callId, conversationId });
    (async () => {
      const { getCommunicationPreferences } = require('./services/communicationPreferences');
      const peerPreferences = await getCommunicationPreferences(peer.id, peer.role);
      if (peerPreferences.rejectCalls) {
        await abandonCall(call, 'rejected', 'recipient_rejected_calls');
        sendCallError('CALL_REJECTED_BY_RECIPIENT', data);
        return;
      }

      const peerSockets = await findCallRecipientSockets(() => io.in(peer.id).fetchSockets());

      if (activeCallSessions.get(callId) !== call) return;
      if (!peerSockets.length) {
        const pushScheduled = await require('./services/mobilePushService').dispatchToUser(
          peer.role,
          peer.id,
          'call:incoming',
          {
            callId,
            conversationId,
            caller: { id: caller.id, role: caller.role, name: caller.name },
          },
        );
        if (!pushScheduled) {
          await abandonCall(call, 'missed', 'offline');
          sendCallError('USER_OFFLINE', data);
          return;
        }
        socket.emit('call:ringing', { callId, conversationId });
        return;
      }

      const peerSocket = peerSockets.find((candidate) => (
        candidate.user && socketUserId(candidate.user) === peer.id && getMessagingRole(candidate.user) === peer.role
      ));
      if (peerSocket?.user?.name) peer.name = String(peerSocket.user.name).slice(0, 100);
      try {
        const PeerModel = peer.role === 'teacher' ? require('./models/Teacher') : require('./models/Student');
        const peerProfile = await PeerModel.findById(peer.id).select('name').lean();
        if (peerProfile?.name) peer.name = String(peerProfile.name).slice(0, 100);
      } catch (error) {
        logger.warn({ err: error.message, callId, peerId: peer.id }, 'Call recipient name lookup failed');
      }
      await updateCallHistory(call, { peerName: peer.name });
      if (activeCallSessions.get(callId) !== call) return;

      io.to(peer.id).emit('call:incoming', {
        callId,
        conversationId,
        callType: 'audio',
        caller: { id: caller.id, role: caller.role, name: caller.name },
      });
      void require('./services/mobilePushService').dispatchToUser(
        peer.role,
        peer.id,
        'call:incoming',
        {
          callId,
          conversationId,
          caller: { id: caller.id, role: caller.role, name: caller.name },
        },
      );
      logger.info({
        callId,
        conversationId,
        callerId: caller.id,
        peerId: peer.id,
        recipientSocketCount: peerSockets.length,
      }, 'Call invitation delivered');
      socket.emit('call:ringing', { callId, conversationId });
    })().catch(async (error) => {
      logger.error({ err: error.message, callId, conversationId }, 'Call recipient lookup failed');
      await abandonCall(call, 'failed', 'delivery_failed');
      sendCallError('CALL_DELIVERY_FAILED', data);
    });
  });

  socket.on('call:accept', (data = {}) => {
    const signal = callSignalPeer(data.callId, data.conversationId);
    if (!signal || signal.sender.id !== signal.call.peer.id || signal.call.status !== 'ringing') {
      sendCallError('CALL_NOT_AVAILABLE', data);
      return;
    }
    clearTimeout(signal.call.timeout);
    attachCallDevice(signal.call, 'peer');
    signal.call.status = 'active';
    signal.call.answeredAt = new Date();
    void updateCallHistory(signal.call, { status: 'active', answeredAt: signal.call.answeredAt })
      .then(() => {
        emitCallHistoryUpdated(signal.call, { status: 'active' });
      });
    sendCallSignal(signal.call, 'caller', 'call:accepted', {
      callId: signal.call.callId,
      conversationId: signal.call.conversationId,
    });
    // Các thiết bị khác của người nhận tắt chuông
    io.to(signal.call.peerSocketRoom).except(socket.id).emit('call:ended', {
      callId: signal.call.callId,
      conversationId: signal.call.conversationId,
      reason: 'answered_elsewhere',
    });
  });

  // Thiết bị đang gọi nối lại sau khi rớt mạng
  socket.on('call:resume', (data = {}) => {
    if (!socket.user) return;
    const call = activeCallSessions.get(String(data?.callId || ''));
    const side = call && call.conversationId === String(data.conversationId || '')
      ? callSideOf(call, currentCallParticipant())
      : null;
    if (!side || !call.sockets[side]) {
      sendCallError('CALL_NOT_AVAILABLE', data);
      return;
    }
    attachCallDevice(call, side);
    if (side === 'caller' && call.status === 'active' && !call.offered) {
      sendCallSignal(call, 'caller', 'call:accepted', {
        callId: call.callId,
        conversationId: call.conversationId,
      });
    }
  });

  socket.on('call:reject', (data = {}) => {
    const call = activeCallSessions.get(String(data.callId || ''));
    if (!call || call.conversationId !== String(data.conversationId || '') || call.status !== 'ringing') return;
    const senderId = socketUserId(socket.user);
    if (!senderId || senderId !== call.peer.id) return;
    void finishCall(call, 'call:rejected', 'declined', call.callerSocketRoom, 'rejected', senderId)
      .then(() => {
        // Báo cả người gọi lẫn các thiết bị khác của người nhận để cùng tắt chuông
        io.to([call.callerSocketRoom, call.peerSocketRoom]).emit('call:ended', {
          callId: call.callId,
          conversationId: call.conversationId,
          reason: 'declined',
        });
      });
  });

  for (const eventName of ['call:offer', 'call:answer', 'call:ice']) {
    socket.on(eventName, (data = {}) => {
      if (!data || typeof data !== 'object') return;
      const signal = callSignalPeer(data.callId, data.conversationId);
      if (!signal || signal.call.status !== 'active') {
        sendCallError('CALL_NOT_AVAILABLE', data);
        return;
      }
      if (eventName === 'call:offer' && signal.sender.id !== signal.call.caller.id) return;
      if (eventName === 'call:answer' && signal.sender.id !== signal.call.peer.id) return;
      const signalData = data.description ?? data.candidate;
      if (!signalData || typeof signalData !== 'object') return;
      if (eventName !== 'call:ice' && (typeof signalData.sdp !== 'string' || signalData.sdp.length > 65_536)) return;
      if (eventName === 'call:ice' && typeof signalData.candidate === 'string' && signalData.candidate.length > 4_096) return;
      if (eventName === 'call:offer') signal.call.offered = true;
      sendCallSignal(signal.call, signal.peerSide, eventName, {
        callId: signal.call.callId,
        conversationId: signal.call.conversationId,
        description: eventName === 'call:ice' ? undefined : signalData,
        candidate: eventName === 'call:ice' ? signalData : undefined,
      });
    });
  }

  socket.on('call:end', (data = {}) => {
    const signal = callSignalPeer(data.callId, data.conversationId);
    if (!signal) return;
    const status = resolveCallEndStatus(signal.call.status, signal.sender.id === signal.call.caller.id);
    void finishCall(signal.call, 'call:ended', 'ended', signal.peer.id, status, signal.sender.id);
  });

  socket.on('message:send', async (data) => {
    if (!socket.user) return;
    const u = socket.user;
    const senderId = String(u.id || u._id);

    if (!checkSocketRate(`msg_${senderId}`)) return;

    const rawContent = String(data?.content || '').trim();
    const isBroadcast =
      data?.receiverId === 'ALL_USERS' ||
      data?.receiverId === 'ALL_STUDENTS' ||
      data?.receiverId === 'ALL_TEACHERS' ||
      String(data?.receiverId || '').startsWith('ALL_BRANCH_');
    const isFileMsg = data?.messageType === 'file' || data?.messageType === 'image';
    if (!isFileMsg && !isBroadcast && !rawContent) return;
    if (rawContent.length > 2000) return;

    const {
      runWithMessagingCorrelation,
      newCorrelationId,
      logMessagingEvent,
    } = require('./services/messagingObservability');

    await runWithMessagingCorrelation({
      correlationId: newCorrelationId('sock'),
      channel: 'socket',
    }, async () => {
      // Broadcast stays on role/global rooms (admin/staff only) - not private DM path
      if (isBroadcast) {
        if (!isAdminSocketUser(u)) return;
        const isSuper = u.id === 'admin' || u.adminRole === 'SUPER_ADMIN';
        const isHigh = u.adminRole === 'HIGH_ADMIN';
        const isStaffOrSupport = u.role === 'staff' || u.adminRole === 'STAFF' || u.adminRole === 'SUPPORT';
        if (isHigh && (data.receiverId === 'ALL_STUDENTS' || data.receiverId === 'ALL_USERS')) return;
        if (!isSuper && !isHigh && data.receiverId === 'ALL_USERS') return;
        if (isStaffOrSupport && !isSuper && !isHigh) {
          if (!u.branchCode) return;
          const branchTarget = String(data.receiverId).startsWith('ALL_BRANCH_');
          if (branchTarget && data.receiverId !== `ALL_BRANCH_${u.branchCode}`) return;
        }
        const senderMessagingRole = getMessagingRole(u);
        const convId = buildConversationId(
          senderMessagingRole,
          senderId,
          'system',
          String(data.receiverId).replace(/[^a-zA-Z0-9_]/g, '_'),
        );
        const msgPayload = {
          _id: `msg_${Date.now()}`,
          content: rawContent,
          senderId,
          senderName: u.name || 'User',
          senderRole: senderMessagingRole,
          receiverId: data.receiverId,
          receiverRole: 'system',
          conversationId: convId,
          messageType: ['text', 'image', 'file', 'sticker', 'gif'].includes(data.messageType) ? data.messageType : 'text',
          createdAt: new Date().toISOString(),
          isRead: false,
        };
        if (data.receiverId === 'ALL_USERS') io.emit('message:receive', msgPayload);
        else if (data.receiverId === 'ALL_STUDENTS') {
          if (isStaffOrSupport && u.branchCode) io.to(`ALL_STUDENT_${u.branchCode}`).emit('message:receive', msgPayload);
          else io.to('ALL_STUDENT').emit('message:receive', msgPayload);
        } else if (data.receiverId === 'ALL_TEACHERS') {
          if (isStaffOrSupport && u.branchCode) io.to(`ALL_TEACHER_${u.branchCode}`).emit('message:receive', msgPayload);
          else io.to('ALL_TEACHER').emit('message:receive', msgPayload);
        } else if (String(data.receiverId).startsWith('ALL_BRANCH_')) {
          const bCode = String(data.receiverId).replace('ALL_BRANCH_', '');
          io.to(`ALL_STUDENT_${bCode}`).to(`ALL_TEACHER_${bCode}`).to(`ALL_STAFF_${bCode}`).to(`ALL_SUPPORT_${bCode}`).emit('message:receive', msgPayload);
        }
        socket.emit('message:sent', msgPayload);
        return;
      }

      try {
        const { sendCanonicalMessage } = require('./services/directMessageService');
        const result = await sendCanonicalMessage({
          sender: u,
          receiverId: data.receiverId,
          receiverName: data.receiverName,
          receiverRole: data.receiverRole,
          content: rawContent,
          messageType: data.messageType || 'text',
          fileUrl: data.fileUrl || '',
          fileName: data.fileName || '',
          isGroup: Boolean(data.isGroup),
          groupId: data.groupId || null,
          conversationId: data.conversationId || null,
          payload: data.payload && typeof data.payload === 'object' ? data.payload : null,
          notifyUser: app.notifyUser,
          io,
        });
        if (!result.ok) {
          logMessagingEvent('warn', 'messaging.socket.send_denied', {
            senderId,
            receiverId: data.receiverId ? String(data.receiverId) : null,
            code: result.code || null,
            policy: result.policy || null,
            reason: result.message || null,
            socketId: socket.id,
          });
          socket.emit('message:error', {
            conversationId: result.conversationId || String(data?.conversationId || ''),
            code: result.code || 'MESSAGE_SEND_DENIED',
            message: result.message || 'Không gửi được tin nhắn.',
          });
          return;
        }
        // notifyUser trong directMessageService đã emit 'message:sent' tới đúng người gửi rồi
      } catch (err) {
        logMessagingEvent('error', 'messaging.socket.send_error', {
          senderId,
          socketId: socket.id,
          err: err?.message || 'unknown',
        });
        return;
      }
    });
  });

  // ── Đánh dấu đã đọc ──
  socket.on('message:read', ({ conversationId }) => {
    if (!socket.user) return;
    const readerId = socketUserId(socket.user);
    const {
      listTypingReadPeerTokens,
      resolveTypingReadPeerRooms,
    } = require('./utils/messagingRoles');
    const { canMarkRead } = require('./services/messagingPolicy');
    const cid = String(conversationId || '');
    if (cid.startsWith('group_')) {
      const gid = cid.slice('group_'.length);
      if (!socket.rooms.has(`group_${gid}`)) return;
      socket.to(`group_${gid}`).emit('message:read_ack', { conversationId: cid, readerId });
      return;
    }
    // Phase 4: conversation access via MessagingPolicy (wraps canAccessDirectConversation)
    if (!canMarkRead(socket.user, cid).allowed) return;
    // Phase 8.22: legacy admin_admin → admin + ALL_ADMIN (SUPER/HIGH); never ALL_STAFF/SUPPORT.
    // socket.to excludes sender (ObjectId SUPER in ALL_ADMIN must not echo self).
    for (const t of listTypingReadPeerTokens(cid, readerId)) {
      const rooms = resolveTypingReadPeerRooms(t);
      if (!rooms.length) continue;
      let chain = socket.to(rooms[0]);
      for (let i = 1; i < rooms.length; i += 1) chain = chain.to(rooms[i]);
      chain.emit('message:read_ack', { conversationId: cid, readerId });
    }
  });

  // ── Đánh dấu đang gõ ──
  socket.on('typing:start', async ({ conversationId }) => {
    if (!socket.user) return;
    const userId = socketUserId(socket.user);
    const {
      listTypingReadPeerTokens,
      resolveTypingReadPeerRooms,
      parseDirectConversationTokens,
      getMessagingRole: gmr,
    } = require('./utils/messagingRoles');
    const { canViewConversation, canSendMessage } = require('./services/messagingPolicy');
    const cid = String(conversationId || '');
    if (cid.startsWith('group_')) {
      const gid = cid.slice('group_'.length);
      if (!socket.rooms.has(`group_${gid}`)) return;
      socket.to(`group_${gid}`).emit('typing:show', {
        conversationId: cid,
        userId,
        userName: socket.user.name || 'User',
        userRole: gmr(socket.user),
      });
      return;
    }
    if (!canViewConversation(socket.user, cid).allowed) return;
    if (!cid.includes('system_ai_support')) {
      const tokens = parseDirectConversationTokens(cid) || [];
      const peer = tokens.find((t) => t.id !== userId);
      if (peer && peer.id !== 'ai_support') {
        const sendCheck = await canSendMessage(socket.user, peer.id, peer.role).catch(() => ({ allowed: false }));
        if (!sendCheck.allowed) return;
      }
    }
    const payload = {
      conversationId: cid,
      userId,
      userName: socket.user.name || 'User',
      userRole: gmr(socket.user),
    };
    for (const t of listTypingReadPeerTokens(cid, userId)) {
      const rooms = resolveTypingReadPeerRooms(t);
      if (!rooms.length) continue;
      let chain = socket.to(rooms[0]);
      for (let i = 1; i < rooms.length; i += 1) chain = chain.to(rooms[i]);
      chain.emit('typing:show', payload);
    }
  });
  socket.on('typing:stop', ({ conversationId }) => {
    if (!socket.user) return;
    const userId = socketUserId(socket.user);
    const {
      listTypingReadPeerTokens,
      resolveTypingReadPeerRooms,
    } = require('./utils/messagingRoles');
    const { canViewConversation } = require('./services/messagingPolicy');
    const cid = String(conversationId || '');
    if (cid.startsWith('group_')) {
      const gid = cid.slice('group_'.length);
      if (!socket.rooms.has(`group_${gid}`)) return;
      socket.to(`group_${gid}`).emit('typing:hide', { conversationId: cid, userId });
      return;
    }
    if (!canViewConversation(socket.user, cid).allowed) return;
    for (const t of listTypingReadPeerTokens(cid, userId)) {
      const rooms = resolveTypingReadPeerRooms(t);
      if (!rooms.length) continue;
      let chain = socket.to(rooms[0]);
      for (let i = 1; i < rooms.length; i += 1) chain = chain.to(rooms[i]);
      chain.emit('typing:hide', { conversationId: cid, userId });
    }
  });

  // ── Nhận report vi phạm thi ──
  socket.on('exam:violation', async (data) => {
    if (!socket.user) return;
    const uid = socketUserId(socket.user);
    const role = socket.user.role;

    if (role === 'student') {
      if (String(data?.studentId || '') !== uid) return;
    } else if (role === 'teacher') {
      if (String(data?.teacherId || '') !== uid) return;
    } else if (!isAdminSocketUser(socket.user)) {
      return;
    }

    // data = { studentId, studentName, teacherId, course, reason }
    const notif = {
      type: 'violation',
      title: '🚨 Vi phạm Giám Sát Thi',
      message: `Học viên ${data.studentName} đã vi phạm (${data.reason}) bài thi ${data.course}. Tài khoản đã bị khóa quyền thi.`,
      date: new Date().toISOString()
    };

    const NotificationService = require('./services/NotificationService');
    const receivers = ['ALL_ADMIN'];
    try {
      const Student = require('./models/Student');
      const student = data?.studentId
        ? await Student.findById(data.studentId).select('branchId').lean()
        : null;
      const branchId = student?.branchId ? String(student.branchId) : '';
      if (branchId) {
        receivers.push(`ALL_ADMIN_${branchId}`);
        receivers.push(`ALL_STAFF_${branchId}`);
      }
    } catch { /* thiếu chi nhánh → vẫn báo ALL_ADMIN */ }

    // Super/High (ALL_ADMIN) + admin chi nhánh HV. Không gửi giáo viên.
    NotificationService.send(io, {
      type: 'EXAM',
      title: notif.title,
      content: notif.message,
      receivers,
      payload: data,
      link: '/admin#students'
    });

    const studentId = data?.studentId ? String(data.studentId) : '';
    if (studentId) {
      const courseLabel = data.course ? String(data.course) : 'chứng nhận';
      const reasonTxt = data.reason ? String(data.reason) : 'vi phạm giám sát';
      NotificationService.send(io, {
        type: 'EXAM',
        title: '🚨 Bài thi bị hủy',
        content: `Bài thi ${courseLabel} đã bị hủy (${reasonTxt}). Quyền thi của bạn đã bị khóa.`,
        receivers: studentId,
        payload: { ...data, targetAudience: 'student' },
        link: '/student/exam'
      });
    }
    // (Removed io.emit('exam:locked') to prevent INFINITE LOOP with StudentTest resolving 'exam:locked' by emitting 'exam:violation')
  });

  // ── Giảng viên join room riêng để nhận notify ──
  socket.on('teacher:join', ({ teacherId }) => {
    if (!socket.user || !teacherId) return;
    const uid = socketUserId(socket.user);
    const role = getMessagingRole(socket.user);
    if (role !== 'teacher' && !isAdminSocketUser(socket.user)) return;
    if (uid !== String(teacherId) && socket.user.id !== 'admin' && socket.user.adminRole !== 'SUPER_ADMIN' && socket.user.adminRole !== 'HIGH_ADMIN') return;
    socket.join(`teacher_${teacherId}`);
    console.log(`👨‍🏫 Teacher ${teacherId} joined room teacher_${teacherId}`);
  });

  socket.on('student:join', ({ studentId }) => {
    if (!socket.user || !studentId) return;
    const uid = socketUserId(socket.user);
    const role = getMessagingRole(socket.user);
    if (role !== 'student' && !isAdminSocketUser(socket.user)) return;
    if (uid !== String(studentId) && socket.user.id !== 'admin' && socket.user.adminRole !== 'SUPER_ADMIN' && socket.user.adminRole !== 'HIGH_ADMIN') return;
    socket.join(`student_${studentId}`);
    console.log(`🎓 Student ${studentId} joined room student_${studentId}`);
  });

  socket.on('admin:join', () => {
    if (!socket.user || !isAdminSocketUser(socket.user)) return;
    socket.join('admin_room');
    console.log(`🛡️  Admin joined admin_room`);
  });

  socket.on('feed:join', () => {
    if (!socket.user) return;
    socket.join('feed_room');
  });

  // Reject any attempt to join GLOBAL / spoof branch rooms from client
  socket.on('join', (room) => {
    if (!socket.user) return;
    const r = String(room || '');
    if (r === 'GLOBAL' || r === 'global') {
      logger.warn({ socketId: socket.id, userId: socketUserId(socket.user) }, '[socket] denied join GLOBAL');
      return;
    }
    // Branch rooms only via trusted register() - never via raw join
    if (r.startsWith('branch_') || r.startsWith('presence_') || r.startsWith('ALL_')) {
      logger.warn({ socketId: socket.id, room: r }, '[socket] denied raw join of privileged room');
      return;
    }
  });

  socket.on('group:join', async (payload) => {
    const rawId = typeof payload === 'object' && payload?.groupId ? payload.groupId : payload;
    const groupId = String(rawId || '').trim();
    if (!socket.user || !groupId || !mongoose.Types.ObjectId.isValid(groupId)) return;
    try {
      const uid = socketUserId(socket.user);
      const group = await Group.findById(groupId).select('participants').lean();
      if (!group) return;
      const isMember = (group.participants || []).some((p) => String(p.userId) === uid);
      if (!isMember && socket.user.id !== 'admin' && socket.user.adminRole !== 'SUPER_ADMIN') return;
      socket.join(`group_${groupId}`);
    } catch (err) {
      logger.warn({ err: err.message, groupId }, 'group:join failed');
    }
  });

  socket.on('group:leave', (payload) => {
    const rawId = typeof payload === 'object' && payload?.groupId ? payload.groupId : payload;
    const groupId = String(rawId || '').trim();
    if (!socket.user || !groupId || !mongoose.Types.ObjectId.isValid(groupId)) return;
    socket.leave(`group_${groupId}`);
  });

  // ── Client xác nhận nhận được exam:unlocked ──
  socket.on('exam:unlock_ack', ({ studentId }) => {
    console.log(`✅ [ACK] Học viên ${studentId} đã nhận thông báo unlock thi`);
  });

  // ── Disconnect ──
  socket.on('disconnect', async () => {
    if (socket.user) {
      const callId = activeCallByParticipant.get(`${getMessagingRole(socket.user)}:${socketUserId(socket.user)}`);
      const call = callId ? activeCallSessions.get(callId) : null;
      if (call) {
        // Đóng thẻ khác không ảnh hưởng; đúng thiết bị đang gọi thì chờ nối lại
        const side = callSideOf(call, currentCallParticipant());
        if (side && call.sockets[side] === socket.id) holdCallForReconnect(call, side);
      }
    }
    const hit = presenceStore.findPresenceBySocketId(socket.id);
    if (hit) {
      await presenceStore.removePresence(hit.key, socket.id);
    }
    const disconnectedUserId = hit?.user.userId || (socket.user ? socketUserId(socket.user) : '');
    if (disconnectedUserId) {
      try {
        const remainingSockets = await io.in(String(disconnectedUserId)).fetchSockets();
        if (remainingSockets.length === 0) {
          const disconnectedAt = new Date();
          lastSeenMap.set(String(disconnectedUserId), disconnectedAt.toISOString());
          trimLastSeenMap();
          if (socket.user?.role === 'student') {
            try {
              const Student = require('./models/Student');
              await Student.updateOne(
                { _id: disconnectedUserId },
                { $set: { lastAccessAt: disconnectedAt } },
              );
            } catch (error) {
              logger.error({ err: error.message, studentId: disconnectedUserId }, 'student last-access persistence failed');
            }
          }
        }
      } catch (error) {
        logger.warn({ err: error.message, userId: disconnectedUserId }, 'last-seen lookup failed');
      }
    }
    // Cleanup socket rate map
    socketRateMap.clear();
    scheduleBroadcastOnlinePresence();
    // Presence last-seen: role rooms only (gộp nhịp) - không io.emit toàn cục
    scheduleBroadcastLastSeen();
    console.log(`❌ Socket disconnected: ${socket.id}`);
  });
});

// ── Hàm gửi notification real-time (NEVER fan-out private messages to ALL_STAFF) ──
app.notifyUser = (role, userId, eventName, data) => {
  const strUserId = String(userId);
  if (strUserId === 'admin') {
    io.to('admin').to('ALL_ADMIN').emit(eventName, data);
    logDelivery({ eventName, targetRole: role, targetUserId: 'admin', mode: 'legacy_admin_mailbox', ok: true });
    return true;
  }

  // Every authenticated session joins this room, including mobile sessions that
  // intentionally do not replace the legacy single-socket presence record.
  io.to(strUserId).emit(eventName, data);
  logDelivery({ eventName, targetRole: role, targetUserId: strUserId, mode: 'userId_room_all_sessions', ok: true });
  require('./services/mobilePushService').dispatchToUser(role, strUserId, eventName, data);
  return true;
};

// ── Broadcast cho tất cả user có role nhất định ──
app.broadcastToRole = (role, eventName, data) => {
  io.to(`ALL_${String(role || '').toUpperCase()}`).emit(eventName, data);
};

const studentRoutes = require('./routes/studentRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const authRoutes = require('./routes/authRoutes');
const messageRoutes = require('./routes/messageRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const courseRoutes = require('./routes/courseRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const assignmentRoutes = require('./routes/assignmentRoutes');
const evaluationRoutes = require('./routes/evaluationRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const systemLogRoutes = require('./routes/systemLogRoutes');
const teachingGuideRoutes = require('./routes/teachingGuideRoutes');
const trainingRoutes = require('./routes/trainingRoutes');
const examResultRoutes = require('./routes/examResultRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const staffRoutes = require('./routes/staffRoutes');
const branchRoutes = require('./routes/branchRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');  // ← Revenue Analytics
const employeeRoutes = require('./routes/employeeRoutes');   // ← HR & Payroll
const notificationRoutes = require('./routes/notificationRoutes');
const mobilePushTokenRoutes = require('./routes/mobilePushTokenRoutes');
const fileRoutes = require('./routes/fileRoutes');
const backupRoutes = require('./routes/backupRoutes');
const monitoringRoutes = require('./routes/monitoringRoutes');
const proctorRoutes = require('./routes/proctorRoutes');
const aiRoutes = require('./routes/aiRoutes');
const aiSupportRoutes = require('./routes/aiSupportRoutes');
const biRoutes = require('./routes/biRoutes');
const financeRoutes = require('./routes/financeRoutes');
const workflowRoutes = require('./routes/workflowRoutes');
const builderRoutes = require('./routes/builderRoutes');
const tenantRoutes = require('./routes/tenantRoutes');
const feedRoutes = require('./routes/feedRoutes');
const blogRoutes = require('./routes/blogRoutes');
const centerInfoRoutes = require('./routes/centerInfoRoutes');
const certPrepRoutes = require('./routes/certPrepRoutes');
const lessonPracticeRoutes = require('./routes/lessonPracticeRoutes');
const dailyPracticeRoutes = require('./routes/dailyPracticeRoutes');
const lmsProgressRoutes = require('./routes/lmsProgressRoutes');
const quizRoutes = require('./routes/quizRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/tts', require('./routes/ttsRoutes'));
app.use('/api/calls', require('./routes/callRoutes'));
app.use('/api/class-room', require('./routes/classRoomRoutes'));
app.use('/api/communication-preferences', require('./routes/communicationPreferencesRoutes'));
app.use('/api/students', studentRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/evaluations', evaluationRoutes);
app.use('/api/exam-results', examResultRoutes);
app.use('/api/system-logs', systemLogRoutes);
app.use('/api/training', teachingGuideRoutes);
app.use('/api/training-lms', trainingRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/analytics', analyticsRoutes);    // ← Revenue Analytics
app.use('/api/employees', employeeRoutes);     // ← HR & Payroll
app.use('/api/notifications', notificationRoutes);
app.use('/api/mobile-push-tokens', mobilePushTokenRoutes);
app.use('/api/mobile-billing', require('./routes/mobileBillingRoutes'));
app.use('/api/files', fileRoutes);
app.use('/api/backups', backupRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/proctor', proctorRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/ai-support', aiSupportRoutes);
app.use('/api/bi', biRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/payroll', require('./routes/payrollRoutes'));
app.use('/api/attendance-makeup-requests', require('./routes/attendanceMakeupRoutes'));
app.use('/api/workflows', workflowRoutes);
app.use('/api/builder', builderRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/center-info', centerInfoRoutes);
app.use('/api/cert-prep', certPrepRoutes);
app.use('/api/lesson-practice', lessonPracticeRoutes);
app.use('/api/daily-practice', dailyPracticeRoutes);
app.use('/api/dewskill-classes', require('./routes/giaSuTinHoc24hClassRoutes'));
app.use('/api/dewskill-students', require('./routes/giaSuTinHoc24hStudentRoutes'));
app.use('/api/lms-progress', lmsProgressRoutes);
app.use('/api/subscription', require('./routes/subscriptionRoutes'));
app.use('/api/meet-classes', require('./routes/meetClassRoutes'));
app.use('/', require('./routes/publicPolicyRoutes'));

// Route mặc định
app.get('/', (req, res) => {
  res.json({
    message: 'DashboardThangTinHoc API - Trung tam Thang Tin Hoc',
    version: '3.0.0',
    features: [
      'Socket.io Real-time',
      'Chat 1-1',
      'Schedule + Exam Unlock (Workflow 2)',
      'Assignment + Grading (Workflow 3)',
      'Teacher Salary (Workflow 4)',
      'Student Evaluation (Workflow 5)',
    ],
    endpoints: {
      auth: '/api/auth',
      students: '/api/students',
      teachers: '/api/teachers',
      invoices: '/api/invoices',
      messages: '/api/messages',
      schedules: '/api/schedules',
      courses: '/api/courses',
      assignments: '/api/assignments',
      evaluations: '/api/evaluations',
      transactions: '/api/transactions',
    },
    socketIO: 'Connected',
  });
});

// ==========================================
// CRON JOB: Tự xóa file/ảnh tin nhắn quá hạn (mặc định 10 ngày)
// ==========================================
const Message = require('./models/Message');
const { purgeExpiredMessageFiles, RETENTION_DAYS } = require('./utils/messageFileRetention');

const runMessageFileRetention = async () => {
  try {
    const purged = await purgeExpiredMessageFiles(Message, logger);
    if (purged > 0) {
      logger.info(`[CRON] Đã xóa ${purged} file tin nhắn quá ${RETENTION_DAYS} ngày`);
    }
  } catch (err) {
    logger.error({ err: err.message }, '[CRON] message file retention');
  }
};

// Chỉ bật cron xóa file/ảnh tin nhắn khi quản trị chủ động đặt MESSAGE_FILE_RETENTION_DAYS > 0
if (!isTest && RETENTION_DAYS > 0) {
  setTimeout(() => { runMessageFileRetention(); }, 15_000);
  cron.schedule('0 */6 * * *', runMessageFileRetention);
} else if (!isTest) {
  logger.info('[CRON] Giữ nguyên toàn bộ file/ảnh tin nhắn (MESSAGE_FILE_RETENTION_DAYS chưa bật).');
}

// FileAsset registry - purge file hết hạn (Phase 8)
const fileService = require('./services/fileService');
const runFileAssetPurge = async () => {
  try {
    const { purged } = await fileService.purgeExpired();
    if (purged > 0) {
      logger.info(`[CRON] FileAsset: đã xóa ${purged} file hết hạn`);
    }
  } catch (err) {
    logger.error({ err: err.message }, '[CRON] FileAsset purge');
  }
};
if (!isTest) {
  setTimeout(() => { runFileAssetPurge(); }, 20_000);
  cron.schedule('30 */6 * * *', runFileAssetPurge);
}

// Backup định kỳ (Phase 9) - mặc định 03:00 mỗi ngày; tắt bằng BACKUP_SCHEDULE=0
const backupService = require('./services/backupService');
const { enqueueBackup } = require('./services/queue/jobQueue');
const runScheduledBackup = async () => {
  if (process.env.BACKUP_SCHEDULE === '0') return;
  try {
    const job = await backupService.createBackupJob({ type: 'scheduled', createdBy: 'cron' });
    await enqueueBackup({ jobId: String(job._id) });
    logger.info({ jobId: String(job._id) }, '[CRON] Scheduled backup queued');
  } catch (err) {
    logger.error({ err: err.message }, '[CRON] scheduled backup');
  }
};
const backupCronExpr = process.env.BACKUP_CRON || '0 3 * * *';
if (!isTest && process.env.BACKUP_SCHEDULE !== '0') {
  cron.schedule(backupCronExpr, runScheduledBackup);
}

// Nhắc gia hạn gói tài khoản HV: còn 7 ngày + ngày cuối (08:00 giờ VN, mỗi mốc 1 lần)
const runSubscriptionReminders = async () => {
  try {
    const subscriptionService = require('./services/subscriptionService');
    const NotificationService = require('./services/NotificationService');
    const { sent } = await subscriptionService.sendExpiryReminders({
      io,
      notify: ({ studentId, title, content, status }) => NotificationService.send(io, {
        type: 'FINANCE',
        title,
        content,
        receivers: [studentId],
        payload: { kind: 'subscription_reminder', state: status.state, expiresAt: status.expiresAt },
        link: '/student#profile',
      }),
    });
    if (sent) logger.info({ sent }, '[CRON] subscription reminders sent');
  } catch (err) {
    logger.error({ err: err.message }, '[CRON] subscription reminders');
  }
};
if (!isTest) {
  cron.schedule('0 8 * * *', runSubscriptionReminders, { timezone: 'Asia/Ho_Chi_Minh' });

  const runExpiredGiaSuTinHoc24hCourseSweep = async () => {
    try {
      const giaSuTinHoc24hClassService = require('./services/giaSuTinHoc24hClassService');
      const NotificationService = require('./services/NotificationService');
      const { lockedCount, affectedStudents } = await giaSuTinHoc24hClassService.enforceExpiredCourseAccessAndReset({ io });
      for (const item of affectedStudents || []) {
        await NotificationService.send(io, {
          type: 'FINANCE',
          title: `Khóa học ${item.courseName} đã hết hạn`,
          content: 'Thời hạn 12 tháng của khóa học đã kết thúc nên lộ trình đã được khóa và đặt lại về ban đầu. Bạn có thể đăng ký gia hạn trong Danh mục khóa học.',
          receivers: [item.studentId],
          payload: { kind: 'dewskill_course_expired', classId: item.classId },
          link: '/student/courses',
        }).catch(() => {});
      }
      if (lockedCount) logger.info({ lockedCount }, '[CRON] expired dewskill courses locked & reset');
    } catch (err) {
      logger.error({ err: err.message }, '[CRON] expired dewskill courses sweep');
    }
  };
  cron.schedule('*/15 * * * *', runExpiredGiaSuTinHoc24hCourseSweep, { timezone: 'Asia/Ho_Chi_Minh' });
}

// ==========================================
// CRON JOB: Nhắc lịch học tự động
// ==========================================
const Schedule = require('./models/Schedule');
const MeetClass = require('./models/MeetClass');

// Chạy mỗi 1 phút - kiểm tra lịch học đúng giờ bắt đầu và đang diễn ra (theo giờ VN UTC+7) để gửi nhắc nhở
if (!isTest) cron.schedule('* * * * *', async () => {
  try {
    const nowMs = Date.now();
    const vnNow = new Date(nowMs + 7 * 3600 * 1000);
    const y = vnNow.getUTCFullYear();
    const m = vnNow.getUTCMonth();
    const d = vnNow.getUTCDate();
    const todayStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const nowMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();

    // Lấy các lịch hôm nay (quét trong khoảng +-1 ngày UTC để bao quát múi giờ)
    const rangeStart = new Date(Date.UTC(y, m, d - 1, 0, 0, 0));
    const rangeEnd = new Date(Date.UTC(y, m, d + 1, 23, 59, 59));

    const upcomingSchedules = await Schedule.find({
      date: { $gte: rangeStart, $lte: rangeEnd },
      status: 'scheduled',
      reminderSent: { $ne: true },
    }).lean();

    if (typeof scheduleRoutes.attachFallbackScheduleLinks === 'function') {
      await scheduleRoutes.attachFallbackScheduleLinks(upcomingSchedules);
    }

    for (const sched of upcomingSchedules) {
      let sDayStr = /^\d{4}-\d{2}-\d{2}$/.test(String(sched.vnDateKey || ''))
        ? String(sched.vnDateKey)
        : '';
      if (!sDayStr) {
        const sDateObj = new Date(sched.date);
        const sVnDate = new Date(sDateObj.getTime() + 7 * 3600 * 1000);
        sDayStr = `${sVnDate.getUTCFullYear()}-${String(sVnDate.getUTCMonth() + 1).padStart(2, '0')}-${String(sVnDate.getUTCDate()).padStart(2, '0')}`;
      }
      if (sDayStr !== todayStr) continue;

      const [sh, sm] = String(sched.startTime || '').split(':').map(Number);
      if (!Number.isFinite(sh)) continue;
      const startMinutes = sh * 60 + (Number.isFinite(sm) ? sm : 0);

      const [eh, em] = String(sched.endTime || '').split(':').map(Number);
      const endMinutes = Number.isFinite(eh) ? eh * 60 + (Number.isFinite(em) ? em : 0) : startMinutes + 60;

      // Cửa sổ nhắc: đúng giờ bắt đầu (giờ VN) cho đến khi kết thúc ca
      if (nowMinutes >= startMinutes && nowMinutes < endMinutes) {
        const studentMsg = `🔴 Đã đến giờ vào học! Môn: ${sched.course} (${sched.startTime} - ${sched.endTime})`;
        const teacherMsg = `🔴 Đã đến giờ vào lớp dạy! Môn: ${sched.course} (${sched.startTime} - ${sched.endTime})`;

        const resolvedLinkHoc = String(sched.linkHoc || '').trim();
        const reminderPayloadBase = {
          scheduleId: sched._id,
          course: sched.course,
          teacherName: sched.teacherName,
          studentName: sched.studentName,
          studentId: sched.studentId,
          teacherId: sched.teacherId,
          day: sDayStr,
          startTime: sched.startTime,
          endTime: sched.endTime,
          linkHoc: resolvedLinkHoc,
          isLive: true,
          offsetMinutes: 0,
          serverNow: nowMs,
        };

        // 1. Gửi notification real-time qua socket và mobile push
        if (sched.studentId) {
          app.notifyUser('student', sched.studentId, 'class:reminder', {
            ...reminderPayloadBase,
            message: studentMsg,
          });
        }
        if (sched.teacherId) {
          app.notifyUser('teacher', sched.teacherId, 'class:reminder', {
            ...reminderPayloadBase,
            message: teacherMsg,
          });
        }

        // 2. Đánh dấu đã gửi (và đồng bộ linkHoc chính xác từ hồ sơ HV/khóa học)
        const reminderUpdate = {
          reminderSent: true,
          reminderSentAt: new Date(),
          linkHoc: resolvedLinkHoc,
        };
        await Schedule.updateOne({ _id: sched._id }, { $set: reminderUpdate });
        logger.info(`[CRON] Đã gửi nhắc lịch học ca ${sched.startTime} môn ${sched.course} cho HV: ${sched.studentName} & GV: ${sched.teacherName}`);
      }
    }

    const todayMeetClasses = await MeetClass.find({
      day: todayStr,
      status: 'scheduled',
      reminderSent: { $ne: true },
    }).lean();

    for (const mc of todayMeetClasses) {
      const [sh, sm] = String(mc.startTime || '').split(':').map(Number);
      if (!Number.isFinite(sh)) continue;
      const startMinutes = sh * 60 + (Number.isFinite(sm) ? sm : 0);
      const [eh, em] = String(mc.endTime || '').split(':').map(Number);
      const endMinutes = Number.isFinite(eh) ? eh * 60 + (Number.isFinite(em) ? em : 0) : startMinutes + 60;

      if (nowMinutes >= startMinutes && nowMinutes < endMinutes) {
        const classTitle = String(mc.title || 'Học Meet').trim() || 'Học Meet';
        const studentMsg = `🔴 Đã đến giờ vào học! Lớp: ${classTitle} (${mc.startTime} - ${mc.endTime})`;
        const recipientIds = [...new Set((Array.isArray(mc.studentIds) ? mc.studentIds : []).map((id) => String(id || '')).filter(Boolean))];
        const payload = {
          scheduleId: mc._id,
          id: String(mc._id),
          course: classTitle,
          title: classTitle,
          day: mc.day,
          startTime: mc.startTime,
          endTime: mc.endTime,
          linkHoc: String(mc.linkHoc || '').trim(),
          isLive: true,
          offsetMinutes: 0,
          serverNow: nowMs,
          message: studentMsg,
        };
        for (const studentId of recipientIds) {
          app.notifyUser('student', studentId, 'class:reminder', payload);
        }
        if (mc.teacherId) {
          const teacherMsg = `🔴 Đã đến giờ vào lớp dạy! Lớp: ${classTitle} (${mc.startTime} - ${mc.endTime})`;
          app.notifyUser('teacher', mc.teacherId, 'class:reminder', {
            ...payload,
            teacherId: mc.teacherId,
            teacherName: mc.teacherName || '',
            message: teacherMsg,
          });
        }
        await MeetClass.updateOne({ _id: mc._id }, { $set: { reminderSent: true, reminderSentAt: new Date() } });
        logger.info(`[CRON] Đã gửi nhắc lớp Meet ${classTitle} (${mc.startTime}) cho ${recipientIds.length} HV`);
      }
    }
  } catch (err) {
    logger.error({ err: err.message }, '[CRON] schedule check');
  }
});

// Quét mỗi 5 phút: nhắc Admin quá hạn điểm danh & hết hạn HV xác nhận 1h (tách biệt với reminderSent)
if (!isTest && process.env.DISABLE_CRONS !== 'true') {
  cron.schedule('*/5 * * * *', async () => {
    try {
      const { scanOverdueAndExpiredAttendance } = require('./services/attendanceService');
      const ioInstance = app.get('io');
      await scanOverdueAndExpiredAttendance(ioInstance, { limit: 200 });
    } catch (err) {
      logger.error({ err: err.message }, '[CRON] attendance overdue/expired sweep');
    }
  }, { timezone: 'Asia/Ho_Chi_Minh' });
}

// ==========================================
// HÀM GỬI EMAIL NHẮC LỊCH
// ==========================================
// Cấu hình trong .env:
// SMTP_HOST=smtp.gmail.com
// SMTP_PORT=587
// SMTP_USER=thangtinhoc@gmail.com
// SMTP_PASS=your_app_password
//
// async function sendReminderEmail(schedule) {
//   const transporter = nodemailer.createTransport({
//     host: process.env.SMTP_HOST,
//     port: process.env.SMTP_PORT,
//     secure: false,
//     auth: {
//       user: process.env.SMTP_USER,
//       pass: process.env.SMTP_PASS,
//     },
//   });
//
//   await transporter.sendMail({
//     from: '"Thắng Tin Học" <thangtinhoc@gmail.com>',
//     to: schedule.studentEmail, // Cần thêm field email vào Schedule
//     subject: `📚 Nhắc lịch học: ${schedule.course} lúc ${schedule.startTime}`,
//     html: `
//       <div style="font-family:Arial; padding:20px; background:#f5f5f5; border-radius:12px;">
//         <img src="https://thangtinhoc.vn/logo.png" width="150" />
//         <h2 style="color:#dc2626;">Sắp đến giờ học!</h2>
//         <p>Xin chào <strong>${schedule.studentName}</strong>,</p>
//         <p>Bạn có buổi học <strong>${schedule.course}</strong> lúc <strong>${schedule.startTime}</strong>.</p>
//         <p>Giảng viên: <strong>${schedule.teacherName}</strong></p>
//         ${schedule.linkHoc ? `<a href="${schedule.linkHoc}" style="display:inline-block;background:#dc2626;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:16px;">VÀO LỚP NGAY</a>` : ''}
//         <p style="margin-top:20px;color:#666;font-size:12px;">Thắng Tin Học - Phát triển tri thức Việt</p>
//       </div>
//     `,
//   });
// }

// ==========================================
// ERROR HANDLING
// ==========================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} khong ton tai`,
  });
});

app.use((err, req, res, next) => {
  if (req.log) req.log.error(err);
  else logger.error(err);

  // Handle Mongoose CastError (Invalid ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Định dạng ID không hợp lệ: ${err.value}`,
    });
  }

  try {
    require('./services/telemetryService').captureBackendError(err, req);
  } catch { /* ignore telemetry hook errors */ }

  res.status(500).json({
    success: false,
    message: 'Lỗi server nội bộ',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// ==========================================
// KHỞI ĐỘNG SERVER
// ==========================================
const PORT = process.env.PORT || 5000;
const tokenBlacklist = require('./middleware/tokenBlacklist');
const { initJobQueue, closeJobQueue } = require('./services/queue/jobQueue');

(async () => {
  await dbReady;
  await attachSocketIoAdapter(io);
  await presenceStore.initPresenceBus();
  server.listen(PORT, '::', () => {
    logger.info({ port: PORT, env: process.env.NODE_ENV || 'development', host: '::' }, 'dashboardthangtinhoc server listening');
    if (!isTest) {
      initJobQueue().catch((err) => logger.warn({ err: err.message }, 'initJobQueue failed'));
    }
    try {
      const { startAiIdleWatcher } = require('./services/aiSupportService');
      startAiIdleWatcher(io, app.notifyUser);
    } catch (idleErr) {
      logger.warn({ err: idleErr.message }, 'startAiIdleWatcher failed');
    }
    try {
      const { startAiAutoReplyWatcher } = require('./services/aiAutoReplyService');
      startAiAutoReplyWatcher(io, app.notifyUser);
    } catch (autoReplyErr) {
      logger.warn({ err: autoReplyErr.message }, 'startAiAutoReplyWatcher failed');
    }
  });
})().catch((err) => {
  logger.error({ err: err.message }, 'Server boot failed');
  process.exit(1);
});

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  try {
    if (presenceBroadcastTimer) { clearTimeout(presenceBroadcastTimer); presenceBroadcastTimer = null; }
    if (lastSeenBroadcastTimer) { clearTimeout(lastSeenBroadcastTimer); lastSeenBroadcastTimer = null; }
    try { outboxWorker.stop(); } catch (_) { /* ignore */ }
    try {
      const { stopAiIdleWatcher } = require('./services/aiSupportService');
      stopAiIdleWatcher();
    } catch (_) { /* ignore */ }
    try {
      const { stopAiAutoReplyWatcher } = require('./services/aiAutoReplyService');
      stopAiAutoReplyWatcher();
    } catch (_) { /* ignore */ }
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closeJobQueue();
    await presenceStore.closePresenceBus();
    await mongoose.connection.close(false);
    await tokenBlacklist.close();
    const { closeRedis } = require('./config/redis');
    await closeRedis();
  } catch (e) {
    logger.error(e);
  }
  process.exit(0);
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

module.exports = { app, server, io };
