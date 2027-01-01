import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('AdminStudentsTab toolbar uses non-clipping 2-row layout and auto-sizing action menu', () => {
  const src = read('client/src/components/admin/tabs/AdminStudentsTab.jsx');
  assert.equal(
    src.includes('xl:flex-nowrap'),
    false,
    'AdminStudentsTab toolbar must not force xl:flex-nowrap inside 1180px desktop container'
  );
  assert.equal(
    src.includes('lg:flex-nowrap'),
    false,
    'AdminStudentsTab action buttons must not force lg:flex-nowrap clipping'
  );
  assert.ok(
    src.includes('min-w-[260px] w-max max-w-[min(92vw,340px)]'),
    'StudentRowActions portal menu must expand to fit Vietnamese & English menu labels'
  );
});

test('AdminTeachersTab action menu renders via portal without text overflow and StatusBadge stays single-line', () => {
  const src = read('client/src/components/admin/tabs/AdminTeachersTab.jsx');
  const css = read('client/src/index.css');
  assert.ok(src.includes("import { createPortal } from 'react-dom'"), 'TeacherActionMenu must render via createPortal');
  assert.ok(
    src.includes('min-w-[276px] w-max max-w-[min(92vw,340px)]'),
    'TeacherActionMenu must auto-fit long labels like Chỉnh sửa hồ sơ & mức lương'
  );
  assert.ok(
    src.includes('if (!open || !coords) return undefined;'),
    'TeacherActionMenu outside-click listener must attach only on the visible trigger instance'
  );
  assert.ok(
    src.includes('cms-students-badge-success whitespace-nowrap'),
    'StatusBadge must keep Đã cấp quyền on a single line'
  );
  assert.ok(
    src.includes("suspended={String(t.status).toLowerCase() === 'suspended'}"),
    'Desktop table row must pass suspended prop to StatusBadge'
  );
  assert.match(css, /\.cms-students-badge\s*\{[^}]*whitespace-nowrap/);
});

test('AdminGiaSuTinHoc24hStudentsTab action menu auto-fits labels and Admin topbar passes compact search bar', () => {
  const dewTab = read('client/src/components/admin/tabs/AdminGiaSuTinHoc24hStudentsTab.jsx');
  const layout = read('client/src/components/DashboardLayout.jsx');
  const searchAi = read('client/src/components/ui/DewHeaderSearchAI.jsx');

  assert.ok(
    dewTab.includes('min-w-[240px] w-max max-w-[min(92vw,320px)]'),
    'AdminGiaSuTinHoc24hStudentsTab menu must not clamp to narrow 220px'
  );
  assert.ok(
    layout.includes('compact={showAdminBranch}'),
    'DashboardLayout must pass compact={showAdminBranch} to DewHeaderSearchAI so Admin topbar never clips right icons'
  );
  assert.ok(
    searchAi.includes('compact = false'),
    'DewHeaderSearchAI must support compact desktop width for Admin branch filter bar'
  );
});
