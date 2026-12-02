/**
 * Helper kiểm tra phạm vi chi nhánh / tenant theo nguyên tắc fail-closed.
 * Khắc phục các lỗ hổng cũ:
 * - Không bỏ qua khi !req.userBranchId mà req.branchFilter đang thu hẹp hoặc deny-all
 * - Không bỏ qua bản ghi có branchId null/rỗng đối với user bị giới hạn chi nhánh hoặc tenant
 * - Hỗ trợ req.tenantScope (X-Tenant-Id / tenant_id)
 */

const isPlatformSuperAdmin = (req) => {
  const user = req?.user;
  if (!user) return false;
  return user.id === 'admin' || user.adminRole === 'SUPER_ADMIN';
};

const isPlatformSuperOrHighAdmin = (req) => {
  const user = req?.user;
  if (!user) return false;
  return isPlatformSuperAdmin(req) || user.adminRole === 'HIGH_ADMIN';
};

const isDenyAllBranchFilter = (branchFilter) => {
  if (!branchFilter || typeof branchFilter !== 'object') return false;

  if (
    branchFilter._id &&
    typeof branchFilter._id === 'object' &&
    Array.isArray(branchFilter._id.$in) &&
    branchFilter._id.$in.length === 0
  ) {
    return true;
  }

  if (branchFilter.branchId === null) {
    return true;
  }

  if (branchFilter.branchId && typeof branchFilter.branchId === 'object' && Array.isArray(branchFilter.branchId.$in)) {
    const nonNullIds = branchFilter.branchId.$in.filter(Boolean);
    if (nonNullIds.length === 0) {
      return true;
    }
  }

  return false;
};

const resolveStrictBranchFilter = (req) => {
  const bf = req?.branchFilter;
  if (isDenyAllBranchFilter(bf)) {
    return { denied: true, filter: { _id: { $in: [] } }, branchIds: [] };
  }

  const isPrivileged = isPlatformSuperOrHighAdmin(req);
  const role = req?.user?.role;
  const hasExplicitBranch = Boolean(
    req?.userBranchId ||
      (bf && bf.branchId && (typeof bf.branchId !== 'object' || Array.isArray(bf.branchId?.$in)))
  );

  // Admin/staff không phải Super/High nhưng lại không có bất kỳ branchId hay filter nào -> fail-closed
  if (req?.user && (role === 'admin' || role === 'staff') && !isPrivileged && !hasExplicitBranch) {
    return { denied: true, filter: { _id: { $in: [] } }, branchIds: [] };
  }

  // HIGH_ADMIN không chọn branch hoặc không có branch cho non-GET hoặc không nằm trong allowlist -> fail-closed
  if (req?.user?.adminRole === 'HIGH_ADMIN' && !hasExplicitBranch) {
    const qBranch = req?.query?.branch_id || req?.query?.branchId;
    if (!(qBranch === 'all' && req?.method === 'GET')) {
      return { denied: true, filter: { _id: { $in: [] } }, branchIds: [] };
    }
  }

  if (bf && bf.branchId) {
    if (typeof bf.branchId === 'object' && Array.isArray(bf.branchId.$in)) {
      const ids = bf.branchId.$in.filter(Boolean);
      if (ids.length === 0) {
        return { denied: true, filter: { _id: { $in: [] } }, branchIds: [] };
      }
      return { denied: false, filter: bf, branchIds: ids.map(String) };
    }
    return { denied: false, filter: bf, branchIds: [String(bf.branchId)] };
  }

  if (req?.userBranchId) {
    return {
      denied: false,
      filter: { branchId: req.userBranchId },
      branchIds: [String(req.userBranchId)],
    };
  }

  return { denied: false, filter: bf || {}, branchIds: null };
};

const canAccessBranch = (req, targetBranchId) => {
  const targetStr = targetBranchId ? String(targetBranchId) : null;

  // Kiểm tra tenant scope trước (nếu có)
  if (req?.tenantScope && Array.isArray(req.tenantScope.branchIds)) {
    const tenantIds = req.tenantScope.branchIds.map(String);
    if (!targetStr || !tenantIds.includes(targetStr)) {
      return false;
    }
  }

  const resolved = resolveStrictBranchFilter(req);
  if (resolved.denied) {
    return false;
  }

  if (Array.isArray(resolved.branchIds)) {
    if (!targetStr) return false;
    return resolved.branchIds.includes(targetStr);
  }

  // Không bị khóa theo branchIds cụ thể -> chỉ hợp lệ nếu là Super Admin hoặc High Admin đã qua allowlist
  return isPlatformSuperOrHighAdmin(req);
};

module.exports = {
  isPlatformSuperAdmin,
  isPlatformSuperOrHighAdmin,
  isDenyAllBranchFilter,
  resolveStrictBranchFilter,
  canAccessBranch,
};
