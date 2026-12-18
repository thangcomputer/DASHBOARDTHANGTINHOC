import { useState, useCallback, useEffect } from 'react';
import api from '../services/api';
import { isTeacherActive, isTeacherPending } from '../constants/teacherStatus';
import { loadState } from './dataStorage';
import { expandStudentsForTeacher, sumClientPaidTuition } from '../utils/enrollments';
import { mapStudent } from '../lib/entityMaps';
import { getTodayStudentAgeReferenceDate } from '../utils/studentAge';

/**
 * Admin/teacher student-teacher CRUD, exam results, and related helpers for DataProvider.
 */
export function useDataAdminCrud({
  students, setStudents, teachers, setTeachers, transactions, setTransactions,
  triggerBackgroundSync, addNotification,
  refreshStudents,
  refreshSchedules,
}) {
  const [examResults, setExamResults] = useState(() => loadState('thvp_examResults', []));

  useEffect(() => {
    localStorage.setItem('thvp_examResults', JSON.stringify(examResults));
  }, [examResults]);

  const addStudent = useCallback(async (student) => {
    const ageNum = Number(student.age);
    const payload = {
      name: student.name,
      gender: student.gender || 'male',
      age: Number.isFinite(ageNum) && ageNum >= 10 ? ageNum : undefined,
      phone: student.phone || '',
      zalo: student.zalo || student.phone || '',
      address: student.address || '',
      courseId: student.courseId || undefined,
      course: student.course,
      price: student.price || 0,
      totalSessions: Number(student.totalSessions) > 0 ? Number(student.totalSessions) : 12,
      remainingSessions: Number(student.totalSessions) > 0 ? Number(student.totalSessions) : 12,
      paid: !!student.paid,
      paymentMethod: student.paymentMethod,
      notes: student.notes || '',
      teacherAlert: String(student.teacherAlert || '').trim(),
      linkHoc: student.linkHoc || '',
      teacherId: student.teacherId || null,
      learningMode: student.learningMode || 'OFFLINE',
      branchId: student.branchId || undefined,
      branchCode: student.branchCode || '',
      ...(student.reservedStudentCode
        ? { reservedStudentCode: String(student.reservedStudentCode).trim() }
        : {}),
    };

    const res = await api.students.create(payload);
    if (res?.success && res.data) {
      const saved = { ...res.data, id: res.data._id };
      setStudents(prev => [...prev, saved]);
      return saved;
    } else {
      throw new Error(res?.message || 'Lỗi từ máy chủ khi thêm học viên');
    }
  }, [setStudents]);

  const addTeacher = useCallback(async (teacher) => {
    const rawEmail = (teacher.email || '').trim();
    const email = rawEmail && rawEmail !== 'email@example.com' ? rawEmail : undefined;
    const payload = {
      name: teacher.name,
      phone: teacher.phone,
      age: teacher.age === '' || teacher.age == null ? null : Number(teacher.age),
      email,
      specialty: teacher.specialty || '',
      subjectIds: Array.isArray(teacher.subjectIds) ? teacher.subjectIds : [],
      startDate: teacher.startDate || undefined,
      address: teacher.address || '',
      voiceRegion: teacher.voiceRegion || '',
      password: teacher.password || teacher.phone,
      status: teacher.status || 'inactive',
      branchId: teacher.branchId || undefined,
      branchCode: teacher.branchCode || undefined,
      baseSalaryPerSession: Math.max(0, Number(teacher.baseSalaryPerSession) || 0),
    };

    const res = await api.teachers.create(payload);
    if (res?.success && res.data) {
      const saved = { ...res.data, id: res.data._id };
      setTeachers(prev => [...prev, saved]);
      return saved;
    } else {
      throw new Error(res?.message || 'Lỗi từ máy chủ khi thêm giảng viên');
    }
  }, [setTeachers]);

  // Cấp quyền chờ duyệt (Inactive/Locked → Pending): GV đăng nhập được, chỉ thi được
  const grantPending = useCallback(async (teacherId) => {
    const resetData = {
      status: 'pending',
      testScore: 0,
      testStatus: null,
      testDate: null,
      practicalFile: null,
      practicalStatus: 'none',
      lockReason: null,
      faceViolationCount: 0,
    };
    const res = await api.teachers.grantExamAccess(teacherId);
    if (res && res.success === false) {
      throw new Error(res.message || 'Không thể cấp quyền thi');
    }
    try {
      localStorage.removeItem(`teacher_face_violations_${teacherId}`);
    } catch { /* ignore */ }
    setTeachers(prev => prev.map(t =>
      String(t.id) === String(teacherId) || String(t._id) === String(teacherId)
        ? { ...t, ...resetData }
        : t
    ));
  }, [setTeachers]);

  const removeTeacher = useCallback(async (teacherId) => {
    const res = await api.teachers.remove(teacherId);
    if (res?.success) {
      setTeachers(prev => prev.filter(t => String(t.id) !== String(teacherId) && String(t._id) !== String(teacherId)));
      setStudents(prev => prev.map(s => String(typeof s.teacherId === 'object' && s.teacherId !== null ? s.teacherId._id || s.teacherId.id : s.teacherId) === String(teacherId) ? { ...s, teacherId: null, teacherName: null } : s));
      return true;
    } else {
      throw new Error(res?.message || 'Xoá thất bại');
    }
  }, [setTeachers, setStudents]);

  const updateTeacher = useCallback(async (teacherId, updates) => {
    const previousTeachers = [...teachers];
    setTeachers(prev => prev.map(t => (String(t.id) === String(teacherId) || String(t._id) === String(teacherId)) ? { ...t, ...updates } : t));
    try {
      const res = await api.teachers?.update(teacherId, updates);
      if (res && res.success === false) throw new Error(res.message);
      triggerBackgroundSync();
      return res;
    } catch (err) {
      setTeachers(previousTeachers);
      throw err;
    }
  }, [teachers, setTeachers, triggerBackgroundSync]);

  const updateStudent = useCallback(async (studentId, updates, options = {}) => {
    const previousStudents = [...students];
    const {
      courseName,
      ageAtEntry: _ageAtEntry,
      ageWasEdited,
      ...rest
    } = updates;
    const payload = {
      ...(courseName ? { ...rest, courseName } : rest),
      ...(ageWasEdited === true ? { ageWasEdited: true } : {}),
    };
    setStudents(prev => prev.map(s => {
      if (String(s.id) !== String(studentId) && String(s._id) !== String(studentId)) return s;
      const nextData = { ...s, ...rest };
      if (rest.age !== undefined) {
        const previousAge = s.ageAtEntry ?? s.age;
        const nextAge = rest.age === '' || rest.age == null ? null : Number(rest.age);
        const ageChanged = ageWasEdited === true || (nextAge == null
          ? previousAge != null
          : Number.isFinite(nextAge) && nextAge !== Number(previousAge));
        nextData.ageAtEntry = nextAge;
        nextData.ageAsOf = nextAge == null
          ? undefined
          : ageChanged
            ? getTodayStudentAgeReferenceDate()
            : s.ageAsOf;
      }
      const next = mapStudent(nextData);
      if (courseName && Array.isArray(s.enrollments)) {
        next.enrollments = s.enrollments.map((e) =>
          e.courseName === courseName ? { ...e, ...rest } : e
        );
      }
      return next;
    }));
    if (options.localOnly) {
      return { success: true };
    }
    try {
      const res = await api.students?.update(studentId, payload);
      if (res && res.success === false) throw new Error(res.message);
      triggerBackgroundSync();
      return res;
    } catch (err) {
      setStudents(previousStudents);
      throw err;
    }
  }, [students, setStudents, triggerBackgroundSync]);

  const assignTeacher = useCallback(async (studentId, teacherId, enrollmentId) => {
    const pickActiveIndex = (list) => {
      if (!Array.isArray(list) || !list.length) return -1;
      const alive = (e) => e && !['cancelled', 'refunded'].includes(String(e.status || '').toLowerCase());
      const pAct = list.findIndex((e) => e?.isPrimary && String(e.status || '').toLowerCase() === 'active');
      if (pAct >= 0) return pAct;
      const anyAct = list.findIndex((e) => String(e?.status || '').toLowerCase() === 'active');
      if (anyAct >= 0) return anyAct;
      const pAlive = list.findIndex((e) => e?.isPrimary && alive(e));
      if (pAlive >= 0) return pAlive;
      const anyAlive = list.findIndex(alive);
      if (anyAlive >= 0) return anyAlive;
      const p = list.findIndex((e) => e?.isPrimary);
      return p >= 0 ? p : 0;
    };

    // 1. Unassign logic
    if (!teacherId || teacherId === '') {
      const previousStudents = [...students];
      const enrIdMatch = (e) => {
        if (!enrollmentId) return false;
        const id = String(enrollmentId);
        return [e._id, e.id, e.enrollmentId].some((x) => x != null && String(x) === id);
      };
      setStudents(prev => prev.map(s => {
        if (String(s.id) !== String(studentId) && String(s._id) !== String(studentId)) return s;
        const next = { ...s, teacherId: null, teacherName: '' };

        const clearEnr = (e) => ({ ...e, teacherId: null, teacherName: '' });
        if (Array.isArray(s.enrollments) && s.enrollments.length) {
          if (enrollmentId && enrollmentId !== 'main') {
            next.enrollments = s.enrollments.map((e) =>
              enrIdMatch(e) ? clearEnr(e) : e
            );
            const target = s.enrollments.find((e) => enrIdMatch(e));
            const isPrimary = target?.isPrimary || s.enrollments.length === 1;
            if (isPrimary) {
              next.teacherId = null;
              next.teacherName = '';
            }
          } else {
            const idx = pickActiveIndex(s.enrollments);
            next.enrollments = s.enrollments.map((e, i) => (i === idx ? clearEnr(e) : e));
          }
        }
        if (Array.isArray(s.courses) && s.courses.length) {
          if (enrollmentId && enrollmentId !== 'main') {
            next.courses = s.courses.map((c) =>
              enrIdMatch(c) ? clearEnr(c) : c
            );
          } else {
            const cIdx = pickActiveIndex(s.courses);
            next.courses = s.courses.map((c, i) => (i === cIdx ? clearEnr(c) : c));
          }
        }
        return next;
      }));
      try {
        const res = await api.students?.assignTeacher(studentId, null, enrollmentId);
        if (!res?.success) {
          setStudents(previousStudents);
          throw new Error(res?.message || 'Không bỏ phân công được');
        }
        if (res?.data) {
          const mappedDoc = mapStudent(res.data);
          setStudents((prev) => prev.map((s) => (
            (String(s.id) === String(studentId) || String(s._id) === String(studentId)) ? mappedDoc : s
          )));
        }
        if (typeof refreshStudents === 'function') {
          Promise.resolve(refreshStudents()).catch(() => { });
        } else {
          triggerBackgroundSync();
        }
        if (typeof refreshSchedules === 'function') {
          Promise.resolve(refreshSchedules()).catch(() => { });
        }
        return res;
      } catch (err) {
        console.error('Unassign teacher error:', err);
        setStudents(previousStudents);
        throw err;
      }
    }

    // 2. Assign logic
    const teacher = teachers.find(t => String(t.id) === String(teacherId) || String(t._id) === String(teacherId));
    const teacherName = teacher ? teacher.name : 'Giảng viên';

    const previousStudents = [...students];
    const enrIdMatch = (e) => {
      if (!enrollmentId) return false;
      const id = String(enrollmentId);
      return [e._id, e.id, e.enrollmentId].some((x) => x != null && String(x) === id);
    };
    setStudents(prev => prev.filter(Boolean).map(s => {
      if (String(s.id) !== String(studentId) && String(s._id) !== String(studentId)) return s;
      const next = { ...s, teacherId, teacherName, status: 'Đang học' };
      if (enrollmentId && enrollmentId !== 'main' && Array.isArray(s.enrollments)) {
        next.enrollments = s.enrollments.map((e) =>
          enrIdMatch(e) ? { ...e, teacherId, teacherName } : e
        );
      } else if (Array.isArray(s.enrollments) && s.enrollments.length) {
        const idx = pickActiveIndex(s.enrollments);
        next.enrollments = s.enrollments.map((e, i) => (i === idx ? { ...e, teacherId, teacherName } : e));
      }
      if (Array.isArray(s.courses) && s.courses.length) {
        if (enrollmentId && enrollmentId !== 'main') {
          next.courses = s.courses.map((c) =>
            enrIdMatch(c) ? { ...c, teacherId, teacherName } : c
          );
        } else {
          const cIdx = pickActiveIndex(s.courses);
          next.courses = s.courses.map((c, i) => (i === cIdx ? { ...c, teacherId, teacherName } : c));
        }
      }
      return next;
    }));

    try {
      const res = await api.students?.assignTeacher(studentId, teacherId, enrollmentId);
      if (res?.success) {
        if (res?.data) {
          const mappedDoc = mapStudent(res.data);
          setStudents((prev) => prev.map((s) => (
            (String(s.id) === String(studentId) || String(s._id) === String(studentId)) ? mappedDoc : s
          )));
        }
        if (typeof refreshStudents === 'function') {
          Promise.resolve(refreshStudents()).catch(() => { });
        } else {
          triggerBackgroundSync();
        }
        if (typeof refreshSchedules === 'function') {
          Promise.resolve(refreshSchedules()).catch(() => { });
        }
        const student = students.find(s => String(s.id) === String(studentId) || String(s._id) === String(studentId));
        addNotification(teacherId, 'teacher', `Admin phân công học viên ${student?.name || 'mới'} cho bạn`);
        return res;
      }
      // Rollback
      setStudents(previousStudents);
      throw new Error(res?.message || 'Lỗi phân công');
    } catch (err) {
      console.error('Assign teacher error:', err);
      // Rollback
      setStudents(previousStudents);
      throw err;
    }
  }, [teachers, students, setStudents, triggerBackgroundSync, refreshStudents, refreshSchedules, addNotification]);

  const approveTeacher = useCallback(async (teacherId) => {
    const previousTeachers = [...teachers];
    setTeachers(prev => prev.map(t => (String(t.id) === String(teacherId) || String(t._id) === String(teacherId)) ? { ...t, status: 'Active', practicalStatus: 'approved' } : t));

    try {
      const res = await api.teachers?.approve(teacherId);
      if (!res?.success) throw new Error(res?.message || 'Lỗi phê duyệt');
      addNotification(teacherId, 'teacher', 'Chúc mừng! Admin đã cấp quyền Giảng viên cho bạn.');
      triggerBackgroundSync();
      return true;
    } catch (err) {
      setTeachers(previousTeachers);
      throw err;
    }
  }, [teachers, setTeachers, triggerBackgroundSync, addNotification]);

  const manualActivateTeacher = useCallback(async (teacherId, note) => {
    const previousTeachers = [...teachers];
    setTeachers(prev => prev.map(t => (String(t.id) === String(teacherId) || String(t._id) === String(teacherId))
      ? { ...t, status: 'active', approvalMode: 'manual', approvalNote: note } : t));
    try {
      const res = await api.teachers.manualActivate(teacherId, note);
      if (!res?.success) throw new Error(res?.message || 'Lỗi cấp quyền thủ công');
      addNotification(teacherId, 'teacher', 'Admin đã cấp quyền giảng dạy thủ công cho bạn.');
      triggerBackgroundSync();
      return true;
    } catch (err) {
      setTeachers(previousTeachers);
      throw err;
    }
  }, [teachers, setTeachers, triggerBackgroundSync, addNotification]);

  const suspendTeacher = useCallback(async (teacherId, reason) => {
    const previousTeachers = [...teachers];
    setTeachers(prev => prev.map(t => (String(t.id) === String(teacherId) || String(t._id) === String(teacherId))
      ? { ...t, status: 'suspended', lockReason: reason } : t));
    try {
      const res = await api.teachers.suspend(teacherId, reason);
      if (!res?.success) throw new Error(res?.message || 'Lỗi tạm ngưng quyền');
      addNotification(teacherId, 'teacher', `Quyền giảng dạy đã tạm ngưng: ${reason}`);
      triggerBackgroundSync();
      return true;
    } catch (err) {
      setTeachers(previousTeachers);
      throw err;
    }
  }, [teachers, setTeachers, triggerBackgroundSync, addNotification]);

  const reactivateTeacher = useCallback(async (teacherId) => {
    const previousTeachers = [...teachers];
    setTeachers(prev => prev.map(t => (String(t.id) === String(teacherId) || String(t._id) === String(teacherId))
      ? { ...t, status: 'active', lockReason: null } : t));
    try {
      const res = await api.teachers.reactivate(teacherId);
      if (!res?.success) throw new Error(res?.message || 'Lỗi hoạt động lại quyền');
      addNotification(teacherId, 'teacher', 'Quyền giảng dạy của bạn đã được hoạt động lại.');
      triggerBackgroundSync();
      return true;
    } catch (err) {
      setTeachers(previousTeachers);
      throw err;
    }
  }, [teachers, setTeachers, triggerBackgroundSync, addNotification]);

  const rejectTeacher = useCallback(async (teacherId, reason) => {
    const previousTeachers = [...teachers];
    setTeachers(prev => prev.map(t =>
      (String(t.id) === String(teacherId) || String(t._id) === String(teacherId)) ? { ...t, status: 'Locked', practicalStatus: 'rejected' } : t
    ));
    try {
      const res = await api.teachers?.update(teacherId, { status: 'Suspended', lockReason: reason });
      if (!res?.success) throw new Error(res?.message || 'Lỗi từ chối');
      addNotification(teacherId, 'teacher', `Bài thực hành bị từ chối: ${reason}`);
      triggerBackgroundSync();
      return true;
    } catch (err) {
      setTeachers(previousTeachers);
      throw err;
    }
  }, [teachers, setTeachers, triggerBackgroundSync, addNotification]);

  // Chuyển tiền GV → gọi backend tạo Transaction
  const payTeacher = useCallback(async (teacherId, amount, note) => {
    const teacher = teachers.find(t => (String(t.id) === String(teacherId) || String(t._id) === String(teacherId)));
    if (!teacher) return;

    const previousTeachers = [...teachers];
    const previousTransactions = [...transactions];
    const now = new Date();
    const month = `Tháng ${now.getMonth() + 1}/${now.getFullYear()}`;

    // Optimistic update
    const tempId = Date.now();
    const tx = {
      id: tempId, teacherId, teacherName: teacher.name,
      amount, date: now.toLocaleDateString('vi-VN'),
      note: note || `Thù lao ${month}`,
      status: 'confirmed',
    };
    setTransactions(prev => [...prev, tx]);
    setTeachers(prev => prev.map(t =>
      (String(t.id) === String(teacherId) || String(t._id) === String(teacherId)) ? { ...t, paidAmount: (t.paidAmount || 0) + amount } : t
    ));

    try {
      const res = await api.transactions?.create({
        teacherId, amount,
        description: note || `Thù lao ${month}`,
        month,
      });
      if (!res?.success) throw new Error(res?.message || 'Lỗi tạo giao dịch');

      const confirmRes = await api.transactions?.confirm(res.data._id);
      if (!confirmRes?.success) throw new Error(confirmRes?.message || 'Lỗi xác nhận giao dịch');

      setTransactions(prev => prev.map(m => m.id === tempId ? { ...confirmRes.data, id: confirmRes.data._id } : m));
      addNotification(teacherId, 'teacher', `Admin đã chuyển ${amount.toLocaleString('vi-VN')}đ - ${tx.note}`);
      triggerBackgroundSync();
    } catch (err) {
      setTransactions(previousTransactions);
      setTeachers(previousTeachers);
      throw err;
    }
  }, [teachers, transactions, setTeachers, setTransactions, triggerBackgroundSync, addNotification]);

  // Xóa học viên
  const removeStudent = useCallback(async (studentId) => {
    const res = await api.students.remove(studentId);
    if (res?.success) {
      setStudents(prev => prev.filter(s => String(s.id) !== String(studentId) && String(s._id) !== String(studentId)));
      setTeachers(prev => prev.map(t => ({
        ...t, assignedStudents: (t.assignedStudents || []).filter(id => String(id) !== String(studentId))
      })));
      return true;
    } else {
      throw new Error(res?.message || 'Xoá thất bại');
    }
  }, [setStudents, setTeachers]);

  // Đánh dấu học phí đã thanh toán → gọi backend (tự tạo hóa đơn)
  const markStudentPaid = useCallback(async (studentId, isPaid = true, paymentMethod = 'transfer') => {
    const previousStudents = [...students];
    // Optimistic update UI ngay
    setStudents(prev => prev.map(s =>
      (String(s.id) === String(studentId) || String(s._id) === String(studentId))
        ? { ...s, paid: isPaid, status: isPaid ? 'Đang học' : s.status }
        : s
    ));
    if (isPaid) {
      try {
        const res = await api.students?.pay(studentId, paymentMethod);
        if (!res?.success) throw new Error(res?.message || 'Lỗi thanh toán');
        triggerBackgroundSync();
      } catch (err) {
        setStudents(previousStudents);
        throw err;
      }
    }
  }, [students, setStudents, triggerBackgroundSync]);

  const updateStudentLink = useCallback(async (studentId, linkHoc, courseName = '') => {
    const previousStudents = [...students];
    const course = String(courseName || '').trim();
    const cleanLink = String(linkHoc || '').trim();
    setStudents(prev => prev.map(s => {
      if (String(s.id) !== String(studentId) && String(s._id) !== String(studentId)) return s;
      const hasEnrollments = Array.isArray(s.enrollments) && s.enrollments.length > 0;
      const matchedEnr = course && hasEnrollments
        ? s.enrollments.find((e) => String(e.courseName || e.name || '') === course)
        : null;
      const shouldSyncRoot = !course || !hasEnrollments || s.enrollments.length === 1 || Boolean(matchedEnr?.isPrimary);
      const next = shouldSyncRoot
        ? { ...s, linkHoc: cleanLink, online_meeting_url: cleanLink }
        : { ...s };
      if (course && hasEnrollments) {
        next.enrollments = s.enrollments.map((e) => (
          String(e.courseName || e.name || '') === course ? { ...e, linkHoc: cleanLink } : e
        ));
      }
      return next;
    }));
    try {
      const payload = course ? { linkHoc: cleanLink, courseName: course } : { linkHoc: cleanLink };
      const res = await api.students?.update(studentId, payload);
      if (!res?.success) throw new Error(res?.message || 'Lỗi cập nhật link học');
      addNotification(
        studentId,
        'student',
        cleanLink
          ? '📍 Giảng viên đã cập nhật link học mới. Nhấn vào đây để tham gia.'
          : '📍 Giảng viên đã gỡ link học trực tuyến.',
      );
      triggerBackgroundSync();
    } catch (err) {
      setStudents(previousStudents);
      throw err;
    }
  }, [students, setStudents, triggerBackgroundSync, addNotification]);

  // Cập nhật lịch học - sync sang StudentDashboard
  const updateStudentSchedule = useCallback(async (studentId, nextClass, nextClassTime) => {
    const previousStudents = [...students];
    setStudents(prev => prev.map(s =>
      (String(s.id) === String(studentId) || String(s._id) === String(studentId)) ? { ...s, nextClass, nextClassTime } : s
    ));
    try {
      const res = await api.students?.update(studentId, { nextClass, nextClassTime });
      if (!res?.success) throw new Error(res?.message || 'Lỗi cập nhật lịch');
      addNotification(studentId, 'student', `📅 Lịch học đã được cập nhật: ${nextClass}. Nhớ tham gia đúng giờ!`);
      triggerBackgroundSync();
    } catch (err) {
      setStudents(previousStudents);
      throw err;
    }
  }, [students, setStudents, triggerBackgroundSync, addNotification]);

  // GV nộp bài test
  const submitTestResult = useCallback((teacherId, score, passed) => {
    setTeachers(prev => prev.map(t =>
      String(t.id) === String(teacherId) ? { ...t, testScore: score, testStatus: passed ? 'passed' : 'failed' } : t
    ));
    addNotification(null, 'admin', `Giảng viên ID ${teacherId} đã nộp bài test: ${score} điểm - ${passed ? 'ĐẠT' : 'KHÔNG ĐẠT'}`);
  }, [setTeachers, addNotification]);

  // Admin duyệt cho học viên thi cuối khóa → gọi backend unlock
  const approveStudentExam = useCallback(async (studentId) => {
    const previousStudents = [...students];
    const student = students.find(s => (String(s.id) === String(studentId) || String(s._id) === String(studentId)));
    if (!student) return;

    // Optimistic update
    setStudents(prev => prev.map(s =>
      (String(s.id) === String(studentId) || String(s._id) === String(studentId))
        ? { ...s, examApproved: true, studentExamUnlocked: true }
        : s
    ));

    try {
      const res = await api.students?.update(studentId, { studentExamUnlocked: true, examApproved: true });
      if (!res?.success) throw new Error(res?.message || 'Lỗi duyệt thi');
      addNotification(studentId, 'student', '🎓 Admin đã duyệt cho bạn thi cuối khóa! Vào Phòng Thi để bắt đầu.');
      addNotification(null, 'admin', `Đã duyệt thi cuối khóa cho học viên ${student.name}`);
      triggerBackgroundSync();
    } catch (err) {
      setStudents(previousStudents);
      throw err;
    }
  }, [students, setStudents, triggerBackgroundSync, addNotification]);

  // Admin/GV đánh trượt - khóa phòng thi qua API (lưu DB + thông báo + socket)
  const failStudentExam = useCallback(async (studentId, reason = '') => {
    const previousStudents = [...students];
    setStudents((prev) => prev.map((s) =>
      (String(s.id) === String(studentId) || String(s._id) === String(studentId))
        ? { ...s, examApproved: false, studentExamUnlocked: false }
        : s
    ));
    try {
      const res = await api.students?.lockExam(studentId, reason);
      if (!res?.success) throw new Error(res?.message || 'Lỗi khóa bài thi');
      triggerBackgroundSync();
      return res;
    } catch (err) {
      setStudents(previousStudents);
      throw err;
    }
  }, [students, setStudents, triggerBackgroundSync]);

  // Admin thu hồi quyền thi (không qua lock-exam - dùng khi chỉ revoke quyền)
  const revokeStudentExam = useCallback(async (studentId) => {
    const previousStudents = [...students];
    setStudents(prev => prev.map(s =>
      (String(s.id) === String(studentId) || String(s._id) === String(studentId))
        ? { ...s, examApproved: false, studentExamUnlocked: false }
        : s
    ));
    try {
      const res = await api.students?.update(studentId, { studentExamUnlocked: false, examApproved: false });
      if (!res?.success) throw new Error(res?.message || 'Lỗi thu hồi quyền thi');
      triggerBackgroundSync();
    } catch (err) {
      setStudents(previousStudents);
      throw err;
    }
  }, [students, setStudents, triggerBackgroundSync]);

  const saveExamResult = useCallback((studentId, subject, score, passed) => {
    setStudents(prev => prev.map(s =>
      String(s.id) === String(studentId)
        ? { ...s, examResults: { ...(s.examResults || {}), [subject]: { score, passed, date: new Date().toLocaleDateString('vi-VN') } } }
        : s
    ));
  }, [setStudents]);

  // ── KẾT QUẢ THI ADMIN - ghi nhận & chấm điểm (lưu vào MongoDB) ─────────────
  const addExamResult = useCallback(async (data) => {
    const previousExamResults = [...examResults];
    const tempId = `temp_${Date.now()}`;
    const newEntry = { ...data, id: tempId, createdAt: new Date().toISOString() };
    setExamResults(prev => [newEntry, ...prev]);
    try {
      const saved = await api.examResults.create(data);
      if (!saved?.success) throw new Error(saved?.message || 'Lỗi lưu kết quả thi');
      const realData = saved.data;
      setExamResults(prev => prev.map(r => r.id === tempId ? { ...realData, id: realData._id } : r));
      triggerBackgroundSync();
    } catch (err) {
      setExamResults(previousExamResults);
      throw err;
    }
  }, [examResults, triggerBackgroundSync]);

  const updateExamResult = useCallback(async (id, updates) => {
    const previousExamResults = [...examResults];
    setExamResults(prev => prev.map(r => (String(r.id) === String(id) || String(r._id) === String(id)) ? { ...r, ...updates } : r));
    try {
      const mongoId = id.startsWith?.('temp_') ? null : id;
      if (mongoId) {
        const res = await api.examResults.update(mongoId, updates);
        if (!res?.success) throw new Error(res?.message || 'Lỗi cập nhật kết quả thi');
      }
      triggerBackgroundSync();
    } catch (err) {
      setExamResults(previousExamResults);
      throw err;
    }
  }, [examResults, triggerBackgroundSync]);

  const removeExamResult = useCallback(async (id) => {
    const previousExamResults = [...examResults];
    setExamResults(prev => prev.filter(r => String(r.id) !== String(id) && String(r._id) !== String(id)));
    try {
      const mongoId = id.startsWith?.('temp_') ? null : id;
      if (mongoId) {
        const res = await api.examResults.remove(mongoId);
        if (!res?.success) throw new Error(res?.message || 'Lỗi xóa kết quả thi');
      }
      triggerBackgroundSync();
    } catch (err) {
      setExamResults(previousExamResults);
      throw err;
    }
  }, [examResults, triggerBackgroundSync]);

  // GV nộp file thực hành
  const submitPracticalFile = useCallback((teacherId, fileName) => {
    setTeachers(prev => prev.map(t =>
      String(t.id) === String(teacherId) ? { ...t, practicalFile: fileName, practicalStatus: 'pending' } : t
    ));
    addNotification(null, 'admin', `Giảng viên ID ${teacherId} đã nộp bài thực hành: ${fileName}`);
  }, [setTeachers, addNotification]);

  const getStudentsByTeacher = useCallback((teacherId) => {
    return expandStudentsForTeacher(students.filter(Boolean), teacherId);
  }, [students]);

  const getTeacherStats = useCallback((teacherId) => {
    const myStudents = expandStudentsForTeacher(students.filter(Boolean), teacherId)
      .filter((s) => !s.interactionLocked && s.enrollmentStatus !== 'cancelled' && s.enrollmentStatus !== 'refunded');
    const totalSessions = myStudents.reduce((sum, s) => sum + (s.completedSessions != null ? s.completedSessions : (s.totalSessions - s.remainingSessions) || 0), 0);
    const avgGrade = myStudents.length > 0
      ? Math.round((myStudents.reduce((sum, s) => sum + (s.avgGrade || 0), 0) / myStudents.length) * 10) / 10
      : 0;
    const completed = myStudents.filter(
      (s) => s.enrollmentStatus === 'completed'
        || s.status === 'Hoàn thành'
        || (Number(s.totalSessions) > 0 && Number(s.remainingSessions) <= 0),
    ).length;
    return { studentCount: myStudents.length, totalSessions, avgGrade, completed };
  }, [students]);

  const getAdminStats = useCallback(() => {
    const safeStudents = students.filter(Boolean);
    const safeTeachers = teachers.filter(Boolean);
    const totalRevenue = safeStudents.reduce((sum, s) => sum + sumClientPaidTuition(s), 0);
    const activeTeachers = safeTeachers.filter(t => isTeacherActive(t.status)).length;
    const pendingTeachers = safeTeachers.filter(t => isTeacherPending(t.status)).length;
    return {
      totalStudents: safeStudents.length,
      totalTeachers: safeTeachers.length,
      activeTeachers,
      pendingTeachers,
      totalRevenue,
    };
  }, [students, teachers]);

  const getTransactionsByTeacher = useCallback((teacherId) => {
    return transactions.filter(t => String(t.teacherId) === String(teacherId));
  }, [transactions]);

  return {
    examResults,
    setExamResults,
    addStudent,
    addTeacher,
    grantPending,
    removeTeacher,
    updateTeacher,
    updateStudent,
    assignTeacher,
    approveTeacher,
    manualActivateTeacher,
    suspendTeacher,
    reactivateTeacher,
    rejectTeacher,
    payTeacher,
    removeStudent,
    markStudentPaid,
    updateStudentLink,
    updateStudentSchedule,
    submitTestResult,
    submitPracticalFile,
    approveStudentExam,
    revokeStudentExam,
    failStudentExam,
    saveExamResult,
    addExamResult,
    updateExamResult,
    removeExamResult,
    getStudentsByTeacher,
    getTeacherStats,
    getAdminStats,
    getTransactionsByTeacher,
  };
}
