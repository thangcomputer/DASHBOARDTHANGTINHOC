import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Mobile contactAvatars defaults to initials-only without built-in cartoon fallback images', () => {
  const src = read('thang-tin-hoc-mobile/src/utils/contactAvatars.ts');

  assert.doesNotMatch(src, /ROLE_AVATAR_SOURCES/);
  assert.doesNotMatch(src, /assets\/avatars\//);
  assert.match(src, /export function hasCustomAvatarUri/);
  assert.match(src, /BUILTIN_DEFAULT_AVATAR_RE/);
  assert.match(src, /export function getAvatarInitials/);
  assert.match(src, /if \(!hasCustomAvatarUri\(avatarUri\)\) return undefined;/);
});

test('MessageScreens, ui.tsx Avatar, and EditableMobileAvatar render letter initials when no custom photo is set', () => {
  const msgSrc = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
  const uiSrc = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  const editableSrc = read('thang-tin-hoc-mobile/src/components/EditableMobileAvatar.tsx');

  assert.match(msgSrc, /getAvatarInitials\(conversation\.name\)/);
  assert.match(msgSrc, /getAvatarInitials\(resolvedConversationName\)/);
  assert.match(msgSrc, /getAvatarInitials\(resolvedSenderName \|\| conversationName\)/);

  assert.match(uiSrc, /hasCustomAvatarUri\(avatar\)/);
  assert.match(uiSrc, /getAvatarInitials\(name/);

  assert.match(editableSrc, /hasCustomAvatarUri\(effectiveAvatar\)/);
  assert.match(editableSrc, /getAvatarInitials\(name \|\| user\?\.name/);
});
