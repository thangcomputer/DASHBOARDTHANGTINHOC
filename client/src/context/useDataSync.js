import { useState, useCallback, useEffect, useRef } from 'react';
import api from '../services/api';
import { mapStudent, mapSchedule } from '../lib/entityMaps';
import { useSocket } from './SocketContext';
import { loadState } from './dataStorage';
import { isFreePortalLocked, isStudentSchedulesApiBlocked } from '../utils/freePortalSession';

/**
 * Background sync, system logs for DataProvider.
 * Entity lists (students/teachers/schedules/transactions) are updated via SWR context setters.
 */
const MIN_SYNC_GAP_MS = 15_000;

export function useDataSync({
  currentUser, onLogout,
  setStudents, setTeachers, setTransactions, setStaffs,
  setSchedulesRef, setExamResultsRef, setGroupsRef,
  setTrainingData, setStudentTrainingData, setQuestions, setTeacherExamTimeLimitMinutes,
  applyStudentExamConfigFromServer,
  setPrivateEvaluations,
}) {
  const { onDataRefresh } = useSocket();

  const [isRefetching, setIsRefetching] = useState(false);
  const [systemLogs, setSystemLogs] = useState(() => loadState('thvp_systemLogs', []));
  const lastSyncAtRef = useRef(0);
  const inFlightSyncRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('thvp_systemLogs', JSON.stringify(systemLogs));
  }, [systemLogs]);

  const triggerBackgroundSync = useCallback(async (opts = {}) => {
    if (!currentUser) return;
    const roleKey = currentUser.adminRole === 'STAFF' || currentUser.role === 'staff' ? 'staff' : currentUser.role;
    const activeToken = localStorage.getItem(`${roleKey}_access_token`);
    // HV/GV phải có token khớp đúng người dùng hiện tại mới sync, tránh 401/403 khi đổi phiên
    if (currentUser.role !== 'admin' && !activeToken) return;
    try {
      const stored = JSON.parse(localStorage.getItem(`${roleKey}_user`) || 'null');
      const storedId = String(stored?.id || stored?._id || '');
      const currentId = String(currentUser.id || currentUser._id || '');
      if (storedId && currentId && storedId !== currentId) return;
    } catch { /* ignore */ }

    const force = opts === true || opts?.force === true;
    const now = Date.now();
    if (!force && now - lastSyncAtRef.current < MIN_SYNC_GAP_MS) return;
    if (inFlightSyncRef.current) return inFlightSyncRef.current;

    lastSyncAtRef.current = now;
    setIsRefetching(true);

    inFlightSyncRef.current = (async () => {
      try {
        const isStudent = currentUser.role === 'student';
        const isGiaSuTinHoc24hOnlyStudent = isStudent && (currentUser.freePortal === true || currentUser.accountType === 'dewskill');
        const freePortalApiLocked = isStudent && isFreePortalLocked(currentUser);
        const isAdmin = currentUser.role === 'admin' || currentUser.role === 'staff';  // ⭐ Staff cũng cần fetch teachers/transactions

        const promises = [];

        if (isAdmin) {
          const perms = currentUser.permissions || [];
          const isSuper = currentUser.id === 'admin' || currentUser.adminRole === 'SUPER_ADMIN';
          const hasPerm = (p) => isSuper || perms.includes(p);
          const dummyRes = { success: true, data: [] };

          // Admin TeachersContext and FinanceContext already own these SWR requests.
          // Do not fetch the same large lists again during the initial background sync.
          promises.push(hasPerm('manage_staff') ? api.staff.getAll().catch(() => ({ success: false })) : Promise.resolve(dummyRes));
          promises.push((hasPerm('manage_training') || hasPerm('manage_students')) ? api.examResults.getAll({ limit: 200 }).catch(() => ({ success: false })) : Promise.resolve(dummyRes));
          promises.push(hasPerm('view_evaluations') ? api.evaluations.getPrivate().catch(() => ({ success: false })) : Promise.resolve(dummyRes));
        }
        if (isStudent) {
          // StudentsProvider and ScheduleProvider (SWR) already fetch these on mount.
          // Only re-pull inside useDataSync on explicit forced syncs.
          promises.push(force
            ? api.students.getById(currentUser.id || currentUser._id).catch(() => ({ success: false }))
            : Promise.resolve({ success: false }));
          promises.push((!force || isStudentSchedulesApiBlocked(currentUser))
            ? Promise.resolve({ success: false })
            : api.schedules.getByStudent(currentUser.id || currentUser._id).catch(() => ({ success: false })));
        }

        // Handle Groups (everyone except student has groups at this index)
        promises.push(freePortalApiLocked
          ? Promise.resolve({ success: false })
          : api.messages.getGroups(currentUser.id || currentUser._id).catch(() => ({ success: false })));

        // Fetch only the training dataset needed by the current role.
        const isAdminTrainingPerm = isAdmin ? (currentUser.id === 'admin' || currentUser.adminRole === 'SUPER_ADMIN' || currentUser.adminRole === 'HIGH_ADMIN' || (currentUser.permissions || []).includes('manage_training')) : false;
        // TeacherTrainingLMS loads its lightweight overview when the tab opens.
        // Do not pull the full training catalog during dashboard startup.
        const needsTeacherTraining = isAdmin;
        promises.push((!needsTeacherTraining || (isAdmin && !isAdminTrainingPerm))
          ? Promise.resolve({ success: false })
          : api.settings.getTrainingData().catch(() => ({ success: false })));

        // Student training data is not needed by teachers or GiaSuTinHoc24h-only students.
        const isAdminStudentTrainingPerm = isAdmin ? (currentUser.id === 'admin' || currentUser.adminRole === 'SUPER_ADMIN' || currentUser.adminRole === 'HIGH_ADMIN' || (currentUser.permissions || []).includes('manage_student_training')) : false;
        const needsStudentTraining = isAdmin || (isStudent && !isGiaSuTinHoc24hOnlyStudent);
        promises.push((!needsStudentTraining || (isAdmin && !isAdminStudentTrainingPerm))
          ? Promise.resolve({ success: true, data: {} })
          : api.settings.getStudentTrainingData().catch(() => ({ success: false })));

        const results = await Promise.all(promises);
        let idx = 0;

        if (isAdmin) {
          const staffRes = results[idx++];
          if (staffRes?.success) setStaffs(staffRes.data.map(st => ({ ...st, id: st._id })));
          const examResultsRes = results[idx++];
          if (Array.isArray(examResultsRes)) setExamResultsRef.current(examResultsRes.map(r => ({ ...r, id: r._id || r.id })));
          const evalsRes = results[idx++];
          if (evalsRes?.success) {
            setPrivateEvaluations(evalsRes.data.map((e) => ({
              ...e,
              id: e._id || e.id,
              comment: e.content || e.comment || '',
            })));
          }
        }
        if (isStudent) {
          const studentRes = results[idx++];
          if (studentRes?.success) setStudents([mapStudent(studentRes.data)]);
          const schedulesRes = results[idx++];
          if (schedulesRes?.success) setSchedulesRef.current(schedulesRes.data.map(mapSchedule));
        }

        // Groups
        const groupsRes = results[idx++];
        if (groupsRes?.success) setGroupsRef.current?.(groupsRes.data.map(g => ({ ...g, id: g._id })));

        // Training Data is the second to last promise
        const trainingDataRes = results[idx++];
        if (trainingDataRes?.success) {
          setTrainingData(trainingDataRes.data);
        }

        // Student Training Data is the last promise
        const studentTrainingRes = results[idx++];
        if (studentTrainingRes?.success) {
          setStudentTrainingData(studentTrainingRes.data);
        }

        if ((isStudent && !isGiaSuTinHoc24hOnlyStudent) || (isAdmin && (currentUser.id === 'admin' || currentUser.adminRole === 'SUPER_ADMIN' || currentUser.adminRole === 'HIGH_ADMIN' || (currentUser.permissions || []).includes('system_settings')))) {
          const examCfg = await api.settings.getStudentExamConfig().catch(() => null);
          if (examCfg?.success && examCfg.data) {
            applyStudentExamConfigFromServer(examCfg.data);
          }
        }
      } catch {
        // Lỗi mạng/401 tạm thời không tự gọi logout(); apiFetch tự làm mới token hoặc điều hướng khi phiên bị thay thế.
      } finally {
        setTimeout(() => setIsRefetching(false), 500);
        inFlightSyncRef.current = null;
      }
    })();

    return inFlightSyncRef.current;
  }, [
    currentUser, onLogout, applyStudentExamConfigFromServer,
    setStudents, setTeachers, setTransactions, setStaffs,
    setSchedulesRef, setExamResultsRef, setGroupsRef,
    setTrainingData, setStudentTrainingData, setQuestions, setTeacherExamTimeLimitMinutes,
    setPrivateEvaluations,
  ]);

  // Background sync - interval dài hơn; focus/visibility bị debounce bởi MIN_SYNC_GAP_MS
  useEffect(() => {
    const handleSync = () => {
      if (document.visibilityState === 'visible') {
        triggerBackgroundSync();
      }
    };

    let offDataRefresh = null;
    if (onDataRefresh) {
      offDataRefresh = onDataRefresh((payload) => {
        const type = String(payload?.type || '').toLowerCase();
        const action = String(payload?.action || '').toLowerCase();
        if (type === 'schedule' && ['create', 'update', 'cancel', 'cancelled', 'scheduled'].includes(action)) {
          return;
        }
        triggerBackgroundSync();
      });
    }

    handleSync();

    const interval = setInterval(() => {
      handleSync();
    }, 120_000);

    document.addEventListener('visibilitychange', handleSync);
    // Bỏ window focus - trùng visibilitychange và dễ spam khi Alt-Tab

    return () => {
      clearInterval(interval);
      if (offDataRefresh) offDataRefresh();
      document.removeEventListener('visibilitychange', handleSync);
    };
  }, [triggerBackgroundSync, onDataRefresh]);

  const addSystemLog = useCallback((action, target, adminName = 'Admin', color = 'bg-red-500 text-white') => {
    setSystemLogs(prev => {
      const newLog = {
        id: Date.now(),
        action,
        target,
        admin: adminName,
        time: new Date().toLocaleString('vi-VN'),
        color,
      };
      return [newLog, ...prev].slice(0, 100);
    });
  }, []);

  return {
    isRefetching,
    triggerBackgroundSync,
    systemLogs,
    addSystemLog,
  };
}
