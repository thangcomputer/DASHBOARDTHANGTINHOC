#!/usr/bin/env bash
# ==============================================================================
# vps_safe_update.sh — Cập nhật source code từ GitHub lên VPS AN TOÀN TUYỆT ĐỐI
#
# Đảm bảo KHÔNG BAO GIỜ xóa hay ghi đè:
#   - MongoDB (toàn bộ bảng messages, groups, students, teachers, schedules...)
#   - Thư mục uploads/ (toàn bộ ảnh/tệp tin nhắn trong uploads/messages/)
#   - File .env (giữ nguyên MONGODB_URI, JWT_SECRET và toàn bộ cấu hình VPS)
#   - Thư mục backups/
#
# Tự động sao lưu nhanh collection messages & groups trước khi cập nhật
# và đối soát số lượng tin nhắn + file ảnh TRƯỚC / SAU khi restart PM2.
#
# Cách chạy trực tiếp trên VPS:
#   bash deploy_scripts/vps_safe_update.sh
# Tùy chọn biến môi trường:
#   APP_DIR=/www/wwwroot/dashboardthangtinhoc BRANCH=main SKIP_CLIENT_BUILD=0
# ==============================================================================
set -euo pipefail

BRANCH="${BRANCH:-main}"
SKIP_CLIENT_BUILD="${SKIP_CLIENT_BUILD:-0}"
SKIP_NPM_INSTALL="${SKIP_NPM_INSTALL:-0}"
SKIP_BACKUP="${SKIP_BACKUP:-0}"

resolve_app_dir() {
  local candidates=(
    "${APP_DIR:-}"
    "$(pwd)"
    "/www/wwwroot/dashboard-thangtinhoc-edu-vn"
    "/www/wwwroot/dashboardthangtinhoc"
    "/www/wwwroot/dashboard.giasutinhoc24h.com"
    "/www/wwwroot/dashboard.thangtinhoc.edu.vn"
  )
  for dir in "${candidates[@]}"; do
    if [[ -n "$dir" && -f "$dir/server.js" ]]; then
      echo "$dir"
      return 0
    fi
  done
  echo "❌ Không tìm thấy thư mục dự án chứa server.js. Hãy đặt APP_DIR=/duong/dan/du/an" >&2
  return 1
}

APP_DIR="$(resolve_app_dir)"
cd "$APP_DIR"

TS="$(date +%Y%m%d-%H%M%S)"
echo "================================================================"
echo "🛡️  VPS SAFE UPDATE FROM GITHUB ($BRANCH)"
echo "📁 APP_DIR : $APP_DIR"
echo "🕒 TIME    : $TS"
echo "================================================================"

if [[ ! -d "$APP_DIR/.git" ]]; then
  echo "❌ Thư mục $APP_DIR không có .git — từ chối ghi đè thủ công để tránh mất dữ liệu."
  echo "   Hãy khởi tạo git remote đúng chỗ (không chạy rm -rf uploads/ hay .env)."
  exit 1
fi

if [[ ! -f "$APP_DIR/.env" ]]; then
  echo "❌ Không tìm thấy $APP_DIR/.env — dừng lại để tránh chạy nhầm sang DB mặc định."
  exit 1
fi

# 1. Bảo vệ và sao lưu .env + thư mục dữ liệu (TUYỆT ĐỐI không xóa uploads/ hay backups/)
mkdir -p "$APP_DIR/uploads/messages" "$APP_DIR/backups/env"
cp -a "$APP_DIR/.env" "$APP_DIR/backups/env/.env.bak.$TS"
echo "✅ Đã sao lưu .env → backups/env/.env.bak.$TS"

# Cảnh báo nếu .env vẫn còn MESSAGE_FILE_RETENTION_DAYS > 0
RETENTION_VAL="$(grep -E '^MESSAGE_FILE_RETENTION_DAYS=' "$APP_DIR/.env" | tail -n 1 | cut -d'=' -f2 | tr -d '[:space:]' || true)"
if [[ -n "$RETENTION_VAL" && "$RETENTION_VAL" =~ ^[0-9]+$ && "$RETENTION_VAL" -gt 0 ]]; then
  echo "⚠️  CẢNH BÁO: .env hiện đang đặt MESSAGE_FILE_RETENTION_DAYS=$RETENTION_VAL (tự xóa ảnh/file tin nhắn sau $RETENTION_VAL ngày)."
  echo "   Nếu muốn giữ vĩnh viễn ảnh/file tin nhắn, hãy đổi thành MESSAGE_FILE_RETENTION_DAYS=0 trong $APP_DIR/.env"
fi

count_upload_files() {
  find "$APP_DIR/uploads/messages" -type f 2>/dev/null | wc -l | tr -d '[:space:]'
}

snapshot_and_count_db() {
  local mode="$1"
  local backup_dir="$2"
  NODE_BACKUP_MODE="$mode" NODE_BACKUP_DIR="$backup_dir" node <<'NODE'
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
require('dotenv').config({ path: '.env' });
const mongoose = require('mongoose');

(async () => {
  const uri = String(process.env.MONGODB_URI || '').trim();
  if (!uri) {
    console.error('ERR:MONGODB_URI_MISSING');
    process.exit(2);
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db;
  const dbName = mongoose.connection.name;
  const msgCount = await db.collection('messages').countDocuments({});
  const grpCount = await db.collection('groups').countDocuments({});
  const visCount = await db.collection('conversationvisibilities').countDocuments({});

  if (process.env.NODE_BACKUP_MODE === 'backup' && process.env.NODE_BACKUP_DIR) {
    fs.mkdirSync(process.env.NODE_BACKUP_DIR, { recursive: true });
    const [messages, groups, visibilities] = await Promise.all([
      db.collection('messages').find({}).toArray(),
      db.collection('groups').find({}).toArray(),
      db.collection('conversationvisibilities').find({}).toArray(),
    ]);
    const stringify = mongoose.mongo?.BSON?.EJSON?.stringify || JSON.stringify;
    const payload = stringify({
      createdAt: new Date().toISOString(),
      dbName,
      counts: { messages: messages.length, groups: groups.length, conversationvisibilities: visibilities.length },
      messages,
      groups,
      conversationvisibilities: visibilities,
    });
    const outPath = path.join(process.env.NODE_BACKUP_DIR, 'messages_snapshot.json.gz');
    fs.writeFileSync(outPath, zlib.gzipSync(Buffer.from(payload, 'utf8')));
    console.log(`BACKUP_FILE=${outPath}`);
  }

  console.log(`DB_NAME=${dbName}`);
  console.log(`MESSAGES_COUNT=${msgCount}`);
  console.log(`GROUPS_COUNT=${grpCount}`);
  console.log(`VISIBILITY_COUNT=${visCount}`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error('DB_CHECK_ERR:', err.message);
  process.exit(1);
});
NODE
}

# 2. Ghi nhận số lượng tin nhắn & ảnh TRƯỚC cập nhật + sao lưu nhanh messages/groups
PRE_UPLOAD_FILES="$(count_upload_files)"
BACKUP_DIR="$APP_DIR/backups/pre-update-$TS"
if [[ "$SKIP_BACKUP" == "1" ]]; then
  PRE_DB_OUT="$(snapshot_and_count_db "count" "")"
else
  PRE_DB_OUT="$(snapshot_and_count_db "backup" "$BACKUP_DIR")"
fi
echo "$PRE_DB_OUT"
PRE_MESSAGES="$(echo "$PRE_DB_OUT" | grep '^MESSAGES_COUNT=' | cut -d'=' -f2)"
PRE_GROUPS="$(echo "$PRE_DB_OUT" | grep '^GROUPS_COUNT=' | cut -d'=' -f2)"
PRE_DB_NAME="$(echo "$PRE_DB_OUT" | grep '^DB_NAME=' | cut -d'=' -f2)"
echo "📊 TRƯỚC CẬP NHẬT: db=$PRE_DB_NAME | messages=$PRE_MESSAGES | groups=$PRE_GROUPS | uploads/messages=$PRE_UPLOAD_FILES file"

# Giữ tối đa 10 bản snapshot pre-update gần nhất để không đầy ổ đĩa
(ls -1dt "$APP_DIR/backups"/pre-update-* 2>/dev/null | tail -n +11 | xargs -r rm -rf) || true

# 3. Cập nhật CHỈ mã nguồn được Git theo dõi (KHÔNG dùng git clean / rm -rf)
echo ""
echo "=== [1/4] Cập nhật mã nguồn từ GitHub ($BRANCH) ==="
git status -sb
git rev-parse --short HEAD

# Nếu có thay đổi cục bộ trên file tracked, stash riêng file tracked (KHÔNG dùng -u để không chạm .env/uploads)
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "ℹ️  Phát hiện thay đổi cục bộ trên file code — lưu tạm bằng git stash (không chạm .env/uploads)..."
  git stash push -m "vps-safe-update-$TS"
fi

git fetch origin "$BRANCH"
if ! git pull --ff-only origin "$BRANCH"; then
  echo "⚠️  Fast-forward không khả dụng, chuyển sang merge từ origin/$BRANCH..."
  git merge --no-edit "origin/$BRANCH"
fi
echo "✅ HEAD mới: $(git rev-parse --short HEAD)"

# Đảm bảo .env không bị thay đổi hoặc mất sau git pull
if [[ ! -f "$APP_DIR/.env" ]]; then
  echo "⚠️  Khôi phục .env từ bản sao lưu..."
  cp -a "$APP_DIR/backups/env/.env.bak.$TS" "$APP_DIR/.env"
fi

# 4. Cài dependencies và build frontend
if [[ "$SKIP_NPM_INSTALL" != "1" ]]; then
  echo ""
  echo "=== [2/4] Cài dependencies backend ==="
  # KHÔNG dùng --legacy-peer-deps ở backend vì connect-mongo cần peer dependency 'mongodb'
  npm ci --omit=dev || npm install --omit=dev
  node -e "require('mongodb'); require('connect-mongo'); console.log('✅ mongodb + connect-mongo OK')"
fi

if [[ "$SKIP_CLIENT_BUILD" != "1" && -d "$APP_DIR/client" ]]; then
  echo ""
  echo "=== [3/4] Build frontend client ==="
  (
    cd "$APP_DIR/client"
    if [[ "$SKIP_NPM_INSTALL" != "1" ]]; then
      npm install --legacy-peer-deps
    fi
    chmod +x node_modules/.bin/* 2>/dev/null || true
    npm run build
  )
fi

mkdir -p "$APP_DIR/uploads/messages"

# 5. Khởi động lại đúng tiến trình PM2 đang chạy cho APP_DIR (tránh xung đột port EADDRINUSE)
echo ""
echo "=== [4/4] Khởi động lại PM2 ==="
PM2_TARGET="$(pm2 jlist 2>/dev/null | APP_DIR_CHECK="$APP_DIR" node -e '
  const chunks = [];
  process.stdin.on("data", (d) => chunks.push(d));
  process.stdin.on("end", () => {
    try {
      const list = JSON.parse(Buffer.concat(chunks).toString("utf8") || "[]");
      const appDir = (process.env.APP_DIR_CHECK || "").replace(/\/+$/, "");
      const norm = (p) => String(p || "").replace(/\/+$/, "");
      const byDirOnline = list.find((p) => norm(p.pm2_env?.pm_cwd) === appDir && p.pm2_env?.status === "online");
      const byDirAny = list.find((p) => norm(p.pm2_env?.pm_cwd) === appDir);
      const knownOnline = list.find((p) => ["dashboard-thangtinhoc-edu-vn", "thangtinhhoc-api", "dashboardthangtinhoc"].includes(p.name) && p.pm2_env?.status === "online");
      const knownAny = list.find((p) => ["dashboard-thangtinhoc-edu-vn", "thangtinhhoc-api", "dashboardthangtinhoc"].includes(p.name));
      const picked = byDirOnline || byDirAny || knownOnline || knownAny;
      if (picked && picked.name) process.stdout.write(String(picked.name));
    } catch {}
  });
' || true)"

if [[ -n "$PM2_TARGET" ]]; then
  echo "♻️  Restart tiến trình PM2: $PM2_TARGET"
  pm2 restart "$PM2_TARGET" --update-env
else
  echo "♻️  Khởi chạy PM2 theo ecosystem.config.cjs..."
  pm2 startOrReload "$APP_DIR/ecosystem.config.cjs" --env production
fi
pm2 save || true
pm2 list

# 6. Kiểm tra sức khỏe server & đối soát lịch sử tin nhắn SAU cập nhật
PORT_VAL="$(grep -E '^PORT=' "$APP_DIR/.env" | tail -n 1 | cut -d'=' -f2 | tr -d '[:space:]' || true)"
PORT_VAL="${PORT_VAL:-5000}"

echo ""
echo "=== Kiểm tra /healthz & đối soát tin nhắn ==="
HEALTH_OK=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS -m 5 "http://127.0.0.1:${PORT_VAL}/healthz" >/dev/null 2>&1; then
    echo "✅ Healthz OK (port $PORT_VAL)"
    HEALTH_OK=1
    break
  fi
  sleep 2
done
if [[ "$HEALTH_OK" != "1" ]]; then
  echo "❌ Backend chưa phản hồi /healthz trên port $PORT_VAL! Log PM2 gần nhất:"
  pm2 logs "${PM2_TARGET:-dashboard-thangtinhoc-edu-vn}" --lines 35 --nostream || true
  exit 1
fi

POST_UPLOAD_FILES="$(count_upload_files)"
POST_DB_OUT="$(snapshot_and_count_db "count" "")"
POST_MESSAGES="$(echo "$POST_DB_OUT" | grep '^MESSAGES_COUNT=' | cut -d'=' -f2)"
POST_GROUPS="$(echo "$POST_DB_OUT" | grep '^GROUPS_COUNT=' | cut -d'=' -f2)"
POST_DB_NAME="$(echo "$POST_DB_OUT" | grep '^DB_NAME=' | cut -d'=' -f2)"

echo "📊 SAU CẬP NHẬT : db=$POST_DB_NAME | messages=$POST_MESSAGES | groups=$POST_GROUPS | uploads/messages=$POST_UPLOAD_FILES file"

if [[ "$POST_DB_NAME" != "$PRE_DB_NAME" ]]; then
  echo "❌ CẢNH BÁO NGHIÊM TRỌNG: Tên DB đã bị đổi ($PRE_DB_NAME -> $POST_DB_NAME)! Kiểm tra lại $APP_DIR/.env ngay."
  exit 1
fi

if [[ "$POST_MESSAGES" -lt "$PRE_MESSAGES" ]]; then
  echo "❌ CẢNH BÁO NGHIÊM TRỌNG: Số tin nhắn giảm từ $PRE_MESSAGES xuống $POST_MESSAGES!"
  echo "   Bản sao lưu an toàn nằm tại: $BACKUP_DIR/messages_snapshot.json.gz"
  exit 1
fi

if [[ "$POST_UPLOAD_FILES" -lt "$PRE_UPLOAD_FILES" ]]; then
  echo "❌ CẢNH BÁO NGHIÊM TRỌNG: Số file trong uploads/messages giảm từ $PRE_UPLOAD_FILES xuống $POST_UPLOAD_FILES!"
  exit 1
fi

echo ""
echo "✅ CẬP NHẬT VPS THÀNH CÔNG — TOÀN BỘ LỊCH SỬ TIN NHẮN & FILE ĐÍNH KÈM ĐƯỢC BẢO TOÀN!"
