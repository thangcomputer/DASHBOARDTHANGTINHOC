const express = require('express');
const { authMiddleware, branchFilter } = require('../middleware/auth');
const { canAccessBranch } = require('../middleware/branchAccessHelper');
const { filterMeetClassesInScope } = require('../services/meetClassScope');
const Student = require('../models/Student');
const { assertCanJoin, issueTicket, TICKET_MS, userKey } = require('../services/classRoom');

const router = express.Router();

/** Nhân viên chỉ vào phòng học của chi nhánh mình. */
async function staffMayJoin(req, session) {
  if (!['admin', 'staff'].includes(String(req.user?.role || ''))) return true;
  if (Array.isArray(session.studentIds)) return (await filterMeetClassesInScope(req, [session])).length > 0;
  const branchId = session.branchId
    || (await Student.findById(session.studentId).select('branchId').lean())?.branchId;
  return canAccessBranch(req, branchId);
}

router.post('/ticket', authMiddleware, branchFilter, async (req, res) => {
  try {
    const scheduleId = String(req.body?.scheduleId || '').trim();
    if (!scheduleId) return res.status(400).json({ success: false, message: 'Thiếu buổi học' });
    if (String(req.user?.adminRole || '').toUpperCase() === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không vào được phòng học' });
    }
    const { role, schedule } = await assertCanJoin(req.user, scheduleId);
    if (!(await staffMayJoin(req, schedule))) {
      return res.status(403).json({ success: false, message: 'Buổi học thuộc chi nhánh khác' });
    }
    const ticket = issueTicket({
      userId: userKey(req.user),
      role,
      name: req.user.name || '',
      scheduleId,
    });
    return res.json({ success: true, ticket, expiresInMs: TICKET_MS, scheduleId });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Không vào được phòng học' });
  }
});

module.exports = router;
