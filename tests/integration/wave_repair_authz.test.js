/**
 * Wave 0/2 authz matrix + money helper unit tests (no Mongo required).
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const { PERMISSIONS } = require('../../constants/permissions');
const { checkPermission } = require('../../middleware/auth');
const { amountsMatch } = require('../../utils/sepayMatch');
const Teacher = require('../../models/Teacher');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test('MANAGE_TEACHERS required for write - VIEW_TEACHERS alone is 403', async () => {
  const orig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'STAFF',
          permissions: [PERMISSIONS.VIEW_TEACHERS],
          role: 'staff',
        }),
      };
    },
  });
  try {
    const mw = checkPermission(PERMISSIONS.MANAGE_TEACHERS);
    const req = { user: { id: '507f1f77bcf86cd799439011', role: 'staff' } };
    const res = mockRes();
    let next = false;
    await mw(req, res, () => { next = true; });
    assert.equal(next, false);
    assert.equal(res.statusCode, 403);
  } finally {
    Teacher.findById = orig;
  }
});

test('MANAGE_HR passes when staff has manage_hr', async () => {
  const orig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'STAFF',
          permissions: [PERMISSIONS.MANAGE_HR],
          role: 'staff',
        }),
      };
    },
  });
  try {
    const mw = checkPermission(PERMISSIONS.MANAGE_HR);
    const req = { user: { id: '507f1f77bcf86cd799439011', role: 'staff' } };
    const res = mockRes();
    let next = false;
    await mw(req, res, () => { next = true; });
    assert.equal(next, true);
  } finally {
    Teacher.findById = orig;
  }
});

test('amountsMatch fail-closed for zero/negative expected', () => {
  assert.equal(amountsMatch(0, 100000), false);
  assert.equal(amountsMatch(-5, 100000), false);
  assert.equal(amountsMatch(100000, 100000), true);
});

test('branchFilter: SUPPORT is scoped to own branch (not all-branch)', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const orig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'SUPPORT',
          branchId: '507f1f77bcf86cd799439099',
          branchCode: 'CN1',
        }),
      };
    },
  });
  try {
    const req = {
      user: { id: '507f1f77bcf86cd799439011', role: 'staff' },
      query: {},
      headers: {},
    };
    const res = mockRes();
    let next = false;
    await branchFilter(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.equal(String(req.branchFilter.branchId), '507f1f77bcf86cd799439099');
  } finally {
    Teacher.findById = orig;
  }
});

test('branchFilter: HIGH_ADMIN + GET + branch_id=all → req.branchFilter={} (allowlisted READ)', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const TeacherOrig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'HIGH_ADMIN',
          branchId: '507f1f77bcf86cd799439099',
          branchCode: 'CN1',
        }),
      };
    },
  });

  try {
    const req = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'staff',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'GET',
      query: { branch_id: 'all' },
      headers: {},
      originalUrl: '/api/employees?branch_id=all',
    };
    const res = mockRes();
    let next = false;
    await branchFilter(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.deepEqual(req.branchFilter, {});
  } finally {
    Teacher.findById = TeacherOrig;
  }
});

test('branchFilter: HIGH_ADMIN + GET + branch_id=all → analytics allowlisted (revenue report)', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const TeacherOrig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'HIGH_ADMIN',
          branchId: null,
          branchCode: '',
        }),
      };
    },
  });

  try {
    const req = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'staff',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'GET',
      query: { branch_id: 'all', period: '1d' },
      headers: {},
      originalUrl: '/api/analytics/enrollment?period=1d&branch_id=all',
    };
    const res = mockRes();
    let next = false;
    await branchFilter(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.deepEqual(req.branchFilter, {});
  } finally {
    Teacher.findById = TeacherOrig;
  }
});

test('branchFilter: HIGH_ADMIN + GET + branch_id=all → bi allowlisted (BI Dashboard)', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const TeacherOrig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'HIGH_ADMIN',
          branchId: null,
          branchCode: '',
        }),
      };
    },
  });

  try {
    const req = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'staff',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'GET',
      query: { branch_id: 'all', period: '7d' },
      headers: {},
      originalUrl: '/api/bi/overview?period=7d&branch_id=all',
    };
    const res = mockRes();
    let next = false;
    await branchFilter(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.deepEqual(req.branchFilter, {});
  } finally {
    Teacher.findById = TeacherOrig;
  }
});

test('branchFilter: HIGH_ADMIN + GET + branch_id=all → evaluations allowlisted', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const TeacherOrig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'HIGH_ADMIN',
          branchId: null,
          branchCode: '',
        }),
      };
    },
  });

  try {
    const req = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'staff',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'GET',
      query: { branch_id: 'all' },
      headers: {},
      originalUrl: '/api/evaluations/admin?branch_id=all',
    };
    const res = mockRes();
    let next = false;
    await branchFilter(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.deepEqual(req.branchFilter, {});
  } finally {
    Teacher.findById = TeacherOrig;
  }
});

test('branchFilter: HIGH_ADMIN + GET + branchId=all (camelCase) → bi allowlisted', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const TeacherOrig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'HIGH_ADMIN',
          branchId: null,
          branchCode: '',
        }),
      };
    },
  });

  try {
    const req = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'staff',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'GET',
      query: { branchId: 'all', period: '7d' },
      headers: {},
      originalUrl: '/api/bi/overview?period=7d&branchId=all',
    };
    const res = mockRes();
    let next = false;
    await branchFilter(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.deepEqual(req.branchFilter, {});
  } finally {
    Teacher.findById = TeacherOrig;
  }
});

test('branchFilter: HIGH_ADMIN + GET + branch_id=all → all-branches filter across granted routes', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const TeacherOrig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'HIGH_ADMIN',
          branchId: null,
          branchCode: '',
        }),
      };
    },
  });

  try {
    const req = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'admin',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'GET',
      query: { branch_id: 'all' },
      headers: {},
      originalUrl: '/api/courses?branch_id=all',
    };
    const res = mockRes();
    let next = false;
    await branchFilter(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.deepEqual(req.branchFilter, {});
  } finally {
    Teacher.findById = TeacherOrig;
  }
});

test('branchFilter: HIGH_ADMIN + write (POST/PUT) without ?branch_id allows all branches within tenant (permission-gated)', async () => {
  const { branchFilter } = require('../../middleware/auth');
  const TeacherOrig = Teacher.findById;
  Teacher.findById = () => ({
    select() {
      return {
        lean: async () => ({
          adminRole: 'HIGH_ADMIN',
          branchId: null,
          branchCode: '',
        }),
      };
    },
  });

  try {
    const reqPost = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'admin',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'POST',
      query: { branch_id: 'all' },
      headers: {},
      originalUrl: '/api/employees?branch_id=all',
    };
    const resPost = mockRes();
    let nextPost = false;
    await branchFilter(reqPost, resPost, () => { nextPost = true; });
    assert.equal(nextPost, true);
    assert.deepEqual(reqPost.branchFilter, {});

    const reqPutSchedule = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'admin',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'PUT',
      query: {},
      headers: {},
      originalUrl: '/api/schedules/507f1f77bcf86cd799439022',
    };
    const resPut = mockRes();
    let nextPut = false;
    await branchFilter(reqPutSchedule, resPut, () => { nextPut = true; });
    assert.equal(nextPut, true);
    assert.deepEqual(reqPutSchedule.branchFilter, {});

    // Explicit ?branch_id still narrows scope for HIGH_ADMIN
    const reqScoped = {
      user: {
        id: '507f1f77bcf86cd799439011',
        role: 'admin',
        adminRole: 'HIGH_ADMIN',
      },
      method: 'PUT',
      query: { branch_id: '507f1f77bcf86cd799439099' },
      headers: {},
      originalUrl: '/api/schedules/507f1f77bcf86cd799439022?branch_id=507f1f77bcf86cd799439099',
    };
    const resScoped = mockRes();
    let nextScoped = false;
    await branchFilter(reqScoped, resScoped, () => { nextScoped = true; });
    assert.equal(nextScoped, true);
    assert.equal(String(reqScoped.branchFilter.branchId), '507f1f77bcf86cd799439099');
  } finally {
    Teacher.findById = TeacherOrig;
  }
});

test('realtimeEmit helpers export emitBranch/emitDataRefresh', () => {
  const rt = require('../../utils/realtimeEmit');
  assert.equal(typeof rt.emitBranch, 'function');
  assert.equal(typeof rt.emitDataRefresh, 'function');
  const rooms = [];
  const io = {
    to(room) {
      rooms.push(room);
      return { emit() { } };
    },
  };
  rt.emitBranch(io, 'b1', 'data:refresh', { x: 1 });
  assert.ok(rooms.includes('branch_b1'));
  assert.ok(rooms.includes('ALL_ADMIN'));
});
