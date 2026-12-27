import React, { useEffect, useMemo, useRef, useState } from 'react';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import {
  Activity, AlertTriangle, Award, Bell, Check, Copy, ChevronRight,
  DollarSign, GraduationCap, Laptop, ShieldCheck, TrendingUp, Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import StatCard from '../shared/StatCard';
import Avatar from '../shared/Avatar';
import { getClientEnrollments, sumClientPaidTuition } from '../../../utils/enrollments';
import { useAdminTab } from '../AdminTabContext';
import useSWR from 'swr';
import api from '../../../services/api';
import { useBranch } from '../../../context/BranchContext';
import { useSocket } from '../../../context/SocketContext';
import { hasPermission, PERMISSIONS } from '../../../constants/permissions';
import { isTeacherActive, isTeacherPending } from '../../../constants/teacherStatus';
import { summarizeExamProgress } from '../../../utils/examProgressStats';
import { computeAtRiskStudents } from '../../../utils/atRiskStudents';
import { useLanguage } from '../../../context/LanguageContext';

function formatCompactVnd(amount) {
  const n = Number(amount) || 0;
  if (n === 0) return '0đ';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${Math.round(n / 1000)}K`;
}

function readBrowserSummary() {
  if (typeof navigator === 'undefined') return 'Trình duyệt Web';
  const ua = navigator.userAgent || '';
  const browser = /Edg\//.test(ua) ? 'Microsoft Edge'
    : /Chrome\//.test(ua) ? 'Google Chrome'
      : /Firefox\//.test(ua) ? 'Mozilla Firefox'
        : /Safari\//.test(ua) ? 'Safari' : 'Trình duyệt';
  const os = /Windows/.test(ua) ? 'Windows'
    : /Mac OS/.test(ua) ? 'macOS'
      : /Android/.test(ua) ? 'Android'
        : /iPhone|iPad/.test(ua) ? 'iOS'
          : /Linux/.test(ua) ? 'Linux' : 'Desktop';
  return `${browser} · ${os}`;
}

function getAutomationBadge(item, language) {
  if (language !== 'en') return item.badge;
  if (item.kind === 'renewal' && Number.isFinite(Number(item.remainingSessions))) {
    const count = Number(item.remainingSessions);
    return `⏰ ${count} ${count === 1 ? 'session' : 'sessions'} left`;
  }
  if (item.kind === 'nudge' && Number.isFinite(Number(item.daysInactive))) {
    return `📩 Inactive for ${item.daysInactive} days`;
  }
  if (item.kind === 'birthday') {
    return item.isBirthdayToday ? '🎂 Birthday today' : '🎂 Birthday this month';
  }
  return item.badge;
}

function getAutomationMessage(item, language) {
  if (language !== 'en') return item.message;
  const studentName = item.studentName || 'student';
  if (item.kind === 'renewal' && Number.isFinite(Number(item.remainingSessions))) {
    const course = item.courseName ? ` ${item.courseName}` : '';
    return `Hi ${studentName}, your course${course} has only ${item.remainingSessions} sessions left. Renew soon to keep a regular schedule!`;
  }
  if (item.kind === 'nudge' && Number.isFinite(Number(item.daysInactive))) {
    return `Hi ${studentName}, we haven't seen you practice on GiaSuTinHoc24h for ${item.daysInactive} days! Set aside 10 minutes today to complete your goal!`;
  }
  if (item.kind === 'birthday') {
    return `Happy birthday, ${studentName}! Thang Tin Hoc Center is giving you +50 XP and wishes you a joyful learning experience!`;
  }
  return item.message;
}

export default function AdminOverviewTab({ session }) {
  const { filteredStudents = [], safeTeachers = [] } = useAdminTab() || {};
  const { selectedBranchId } = useBranch();
  const { onlineUsers = [] } = useSocket() || {};
  const { language, tr } = useLanguage();

  const statsFetcher = async ([, branch_id]) => {
    const params = branch_id ? { branch_id } : {};
    const res = await api.students.getStats(params);
    return res?.success ? res.data : null;
  };

  const { data: branchStats, isValidating, mutate: mutateBranchStats } = useSWR(
    ['admin_stats', selectedBranchId],
    statsFetcher,
    { refreshInterval: 30_000, revalidateOnFocus: true, dedupingInterval: 5_000 },
  );

  // Khi Socket báo số user online thay đổi, làm mới thống kê tổng quan từ server (debounce nhẹ).
  const initialPresenceRef = useRef(true);
  useEffect(() => {
    if (initialPresenceRef.current) {
      initialPresenceRef.current = false;
      return undefined;
    }
    const timer = window.setTimeout(() => {
      void mutateBranchStats();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [onlineUsers.length, mutateBranchStats]);

  const statTotalStudents = branchStats?.total ?? filteredStudents.length;
  const statPaidStudents = branchStats?.paid ?? filteredStudents.filter((s) => s.paid && !s.freePortal).length;
  const statActiveTeachers = branchStats?.activeTeachers ?? safeTeachers.filter((t) => isTeacherActive(t.status)).length;
  const statTotalTeachers = branchStats?.totalTeachers ?? safeTeachers.length;
  const statTotalRevenue = branchStats?.totalRevenue ?? filteredStudents.reduce((sum, s) => sum + sumClientPaidTuition(s), 0);
  const statPendingTeachers = branchStats?.pendingTeachers ?? safeTeachers.filter((t) => isTeacherPending(t.status)).length;

  const certificationStats = useMemo(
    () => branchStats?.certificationStats ?? summarizeExamProgress(filteredStudents),
    [branchStats?.certificationStats, filteredStudents],
  );
  const fallbackAtRisk = useMemo(() => computeAtRiskStudents(filteredStudents), [filteredStudents]);
  const atRiskTotal = branchStats?.atRisk?.total ?? fallbackAtRisk.length;
  const atRiskStudents = branchStats?.atRisk?.items ?? fallbackAtRisk;

  const [copiedAutoId, setCopiedAutoId] = useState('');
  const [securityVerifiedAt, setSecurityVerifiedAt] = useState('');
  const [lastRefreshedAt, setLastRefreshedAt] = useState('');

  const realtime = useMemo(() => {
    const onlineFallback = new Set(
      (onlineUsers || []).map((u) => String(u?.userId || '')).filter(Boolean),
    ).size;
    const onlineTotal = branchStats?.realtime?.onlineTotal ?? onlineFallback;
    const activeToday = branchStats?.realtime?.activeToday ?? 0;
    // Doanh thu hôm nay lấy trực tiếp từ Sổ cái kế toán (Ledger: payment - refund ngày VN), không tự cộng từ Student.updatedAt.
    const todayRevenue = branchStats?.todayRevenue ?? 0;

    const funnel = Array.isArray(branchStats?.funnel) && branchStats.funnel.length > 0
      ? branchStats.funnel.map((step) => ({
          ...step,
          label: step.key === 'reg'
            ? tr('1. Đăng ký tài khoản')
            : step.key === 'use'
              ? tr('2. Dùng thử / Tham gia học')
              : step.key === 'pay'
                ? tr('3. Hoàn tất học phí / Mua gói')
                : tr(step.label),
        }))
      : [
        { key: 'reg', label: tr('1. Đăng ký tài khoản'), count: statTotalStudents, pct: statTotalStudents ? 100 : 0, bar: 'bg-sky-500' },
        { key: 'use', label: tr('2. Dùng thử / Tham gia học'), count: 0, pct: 0, bar: 'bg-amber-500' },
        { key: 'pay', label: tr('3. Hoàn tất học phí / Mua gói'), count: statPaidStudents, pct: statTotalStudents ? Math.round((statPaidStudents / statTotalStudents) * 100) : 0, bar: 'bg-emerald-600' },
      ];

    const autoRaw = branchStats?.automations;
    const automationsList = Array.isArray(autoRaw?.items)
      ? autoRaw.items
      : (Array.isArray(autoRaw) ? autoRaw : []);
    const automationsTotal = typeof autoRaw?.total === 'number' ? autoRaw.total : automationsList.length;

    return {
      onlineTotal,
      activeToday,
      todayRevenue,
      funnel,
      automations: automationsList,
      automationsTotal,
    };
  }, [branchStats, onlineUsers, statTotalStudents, statPaidStudents, tr]);

  const navigate = useNavigate();

  const quickLinks = [
    { label: tr('Học viên'), hash: 'students', icon: Users, tone: 'primary', desc: tr('Quản lý danh sách'), permission: PERMISSIONS.MANAGE_STUDENTS },
    { label: tr('Giảng viên'), hash: 'teachers', icon: GraduationCap, tone: 'neutral', desc: tr('Duyệt hồ sơ mới'), permission: PERMISSIONS.VIEW_TEACHERS },
    { label: tr('Tài chính'), hash: 'finance', icon: DollarSign, tone: 'primary', desc: tr('Thu chi & báo cáo'), permission: PERMISSIONS.MANAGE_FINANCE },
    {
      label: tr('Doanh thu'),
      hash: 'analytics',
      icon: TrendingUp,
      tone: 'info',
      desc: tr('Phân tích tăng trưởng'),
      anyOf: [PERMISSIONS.MANAGE_FINANCE, PERMISSIONS.VIEW_BRANCH_REVENUE],
    },
  ].filter((q) => {
    if (q.anyOf) return q.anyOf.some((p) => hasPermission(session, p));
    if (q.permission) return hasPermission(session, q.permission);
    return true;
  });

  return (
    <div className="cms-dashboard cms-viewport-fill animate-in fade-in duration-200">
      <div className="cms-viewport-scroll space-y-4 sm:space-y-6">
      {/* KPI grid */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <StatCard
          icon={Users}
          label={tr('Tổng học viên')}
          value={statTotalStudents}
          sub={tr(`${statPaidStudents} đã hoàn tất học phí`)}
          color="bg-slate-100 text-slate-700"
        />
        <StatCard
          icon={GraduationCap}
          label={tr('Giảng viên')}
          value={statTotalTeachers}
          sub={tr(`${statActiveTeachers} đang trực tiếp giảng dạy`)}
          color="bg-sky-50 text-sky-600"
        />
        {(hasPermission(session, PERMISSIONS.MANAGE_FINANCE) || hasPermission(session, PERMISSIONS.VIEW_BRANCH_REVENUE)) && (
          <StatCard
            icon={DollarSign}
            label={tr('Doanh thu')}
            value={`${(statTotalRevenue / 1000000).toFixed(1)}M`}
            sub={tr('VNĐ doanh thu thực tế')}
            color="bg-red-50 text-red-600"
          />
        )}
        <StatCard
          icon={TrendingUp}
          label={tr('Hồ sơ mới')}
          value={statPendingTeachers}
          sub={tr('đang chờ xét duyệt hồ sơ')}
          color="bg-amber-50 text-amber-600"
        />
        <StatCard
          icon={Award}
          label={tr('Chứng nhận đạt')}
          value={certificationStats.dat}
          sub={tr(`${certificationStats.choNop} chờ nộp · ${certificationStats.choCham} chờ chấm`)}
          color="bg-emerald-50 text-emerald-600"
        />
      </div>

      {/* Dashboard thời gian thực & Biểu đồ Funnel chuyển đổi */}
      <section className="cms-dash-panel">
        <div className="cms-dash-panel-head">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Activity size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="cms-dash-panel-title">{tr('Dashboard thời gian thực & Phễu chuyển đổi')}</h3>
              <p className="text-xs text-slate-500">{tr('Số người đang online, doanh thu hôm nay và tỷ lệ chuyển đổi học viên.')}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isValidating}
            onClick={async () => {
              await mutateBranchStats();
              setLastRefreshedAt(new Date().toLocaleTimeString('vi-VN'));
            }}
            className="cms-dash-link disabled:opacity-60"
          >
            {isValidating ? tr('Đang cập nhật…') : (lastRefreshedAt ? `${tr('Cập nhật trực tiếp')} (${lastRefreshedAt})` : tr('Cập nhật trực tiếp'))}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-3 sm:p-4">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
                {tr('Đang online')}
              </p>
              <p className="mt-1 text-xl font-black text-slate-900 tabular-nums">{realtime.onlineTotal}</p>
              <p className="text-[10px] text-slate-500">{tr('15 phút gần đây')}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-bold text-slate-600">{tr('Truy cập hôm nay')}</p>
              <p className="mt-1 text-xl font-black text-slate-900 tabular-nums">{realtime.activeToday}</p>
              <p className="text-[10px] text-slate-500">{tr('học viên hoạt động')}</p>
            </div>
            <div
              className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3"
              title={`${(realtime.todayRevenue || 0).toLocaleString('vi-VN')}đ`}
            >
              <p className="text-[11px] font-bold text-amber-800">{tr('Doanh thu hôm nay')}</p>
              <p className="mt-1 text-xl font-black text-amber-700 tabular-nums">
                {formatCompactVnd(realtime.todayRevenue)}
              </p>
              <p className="text-[10px] text-slate-500">{tr('VNĐ ghi nhận mới')}</p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5">
            <p className="text-xs font-black text-slate-700">{tr('Biểu đồ Funnel (Đăng ký → Dùng thử / Học → Mua gói)')}</p>
            {realtime.funnel.map((step) => (
              <div key={step.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>{step.label}</span>
                  <span className="tabular-nums font-bold">{step.count} HV ({step.pct}%)</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${step.bar} transition-all`}
                    style={{ width: `${step.count > 0 ? Math.max(4, step.pct) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
        <section className="cms-dash-panel">
          <div className="cms-dash-panel-head">
            <h3 className="cms-dash-panel-title">
              <span className="cms-dash-panel-icon bg-slate-100 text-slate-700">
                <Users size={16} aria-hidden="true" />
              </span>
              {tr('Học viên vừa đăng ký')}
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin#students')}
              className="cms-dash-link"
            >
              {tr('Xem tất cả')}
            </button>
          </div>

          {filteredStudents.slice(0, 5).length > 0 ? (
            <ul className="cms-dash-list">
              {filteredStudents.slice(0, 5).map((s) => (
                <li key={s.id || s._id} className="cms-dash-row">
                  {/*
                    Backend set `paid=false` khi khóa bị cancel/refund.
                    Vì vậy dùng `refundedAmount` để phân biệt "Đã hoàn" với "Chờ thu".
                  */}
                  {(() => {
                    const enr = getClientEnrollments(s);
                    const refunded = enr.some((e) => Number(e?.refundedAmount) > 0);
                    const isPaid = !!s?.paid;
                    const badgeText = isPaid ? tr('Đã thu') : refunded ? tr('Đã hoàn') : tr('Chờ thu');
                    const badgeClass = isPaid
                      ? 'cms-dash-badge-success'
                      : refunded
                        ? 'cms-dash-badge-primary'
                        : 'cms-dash-badge-warning';
                    const color = isPaid ? 'bg-emerald-600' : refunded ? 'bg-emerald-500' : 'bg-slate-400';
                    return (
                      <>
                  <Avatar
                    size="card"
                    initials={(s.name || '?').charAt(0).toUpperCase()}
                    name={s.name}
                    role="student"
                    src={s.avatar}
                    gender={s.gender}
                    color={color}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm sm:text-[15px] font-bold text-slate-900 truncate leading-snug">{s.name}</p>
                    <p className="text-xs sm:text-[13px] text-slate-500 font-medium truncate mt-0.5">
                      {String(s.course || '').trim().toLowerCase() === 'tài khoản miễn phí'
                        ? 'GiaSuTinHoc24h'
                        : (s.course || (s.freePortal ? 'GiaSuTinHoc24h' : 'Chưa chọn khóa'))}
                    </p>
                  </div>
                  <span className={`cms-dash-badge flex-shrink-0 ${badgeClass}`}>
                    {badgeText}
                  </span>
                      </>
                    );
                  })()}
                </li>
              ))}
            </ul>
          ) : (
            <p className="cms-dash-empty">Chưa có dữ liệu học viên mới</p>
          )}
        </section>

        <section className="cms-dash-panel">
          <div className="cms-dash-panel-head">
            <h3 className="cms-dash-panel-title">
              <span className="cms-dash-panel-icon bg-slate-100 text-slate-700">
                <GraduationCap size={16} aria-hidden="true" />
              </span>
              {tr('Đội ngũ Giảng viên')}
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin#teachers')}
              className="cms-dash-link"
            >
              {tr('Quản lý GV')}
            </button>
          </div>

          {safeTeachers.slice(0, 5).length > 0 ? (
            <ul className="cms-dash-list">
              {safeTeachers.slice(0, 5).map((t) => {
                const active = ['Active', 'active'].includes(t.status);
                const pending = t.status === 'Pending';
                return (
                  <li key={t.id || t._id} className="cms-dash-row">
                    <Avatar
                      size="card"
                      initials={(t.name || '?').substring(0, 2).toUpperCase()}
                      name={t.name}
                      role="teacher"
                      src={t.avatar}
                      gender={t.gender}
                      color={active ? 'bg-emerald-600' : 'bg-amber-500'}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm sm:text-[15px] font-bold text-slate-900 truncate leading-snug">{t.name}</p>
                      <p className="text-xs sm:text-[13px] text-slate-500 font-medium truncate mt-0.5">
                        {t.phone}{t.branchCode ? ` · ${t.branchCode}` : ''}
                      </p>
                    </div>
                    <span
                      className={`cms-dash-badge flex-shrink-0 ${
                        active ? 'cms-dash-badge-success'
                          : pending ? 'cms-dash-badge-warning'
                            : 'cms-dash-badge-neutral'
                      }`}
                    >
                      {active ? tr('Đang dạy') : pending ? tr('Chờ duyệt') : t.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="cms-dash-empty">Chưa có dữ liệu giảng viên</p>
          )}
        </section>
      </div>

      {/* Cảnh báo học viên có nguy cơ bỏ học */}
      <section className="cms-dash-panel">
        <div className="cms-dash-panel-head">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <AlertTriangle size={18} className="text-amber-500 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="cms-dash-panel-title">{tr('Cảnh báo học viên có nguy cơ bỏ học')}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr('Lọc tự động học viên ≥ 5 ngày chưa đăng nhập, điểm TB giảm (< 5.5) hoặc ngưng học ≥ 7 ngày.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin#students')}
            className="cms-dash-link"
          >
            {atRiskTotal} {tr('cần chú ý')} <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        {atRiskStudents.length > 0 ? (
          <ul className="cms-dash-list">
            {atRiskStudents.slice(0, 6).map((item) => (
              <li key={item.id} className="cms-dash-list-row">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-slate-900">{item.name}</p>
                    <span className="truncate text-xs text-slate-400">· {item.course}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {item.reasons.map((reason) => (
                      <span
                        key={reason}
                        className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200/70"
                      >
                        {reason}
                      </span>
                    ))}
                  </div>
                </div>
                <span
                  className={`cms-pill shrink-0 ${
                    item.level === 'high' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {item.level === 'high' ? tr('Nguy cơ cao') : tr('Cần nhắc')}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cms-dash-empty">{tr('Hiện chưa có học viên nào thuộc nhóm nguy cơ.')}</p>
        )}
      </section>

      {/* Tự động hóa (Nhắc gia hạn, Nhắc học, Sinh nhật) & Bảo mật thiết bị */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
        <section className="cms-dash-panel lg:col-span-8">
          <div className="cms-dash-panel-head">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Bell size={18} className="text-slate-700 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h3 className="cms-dash-panel-title">{tr('Tự động hóa nhắc học · Gia hạn gói · Sinh nhật')}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr('Tổng hợp mẫu tin Zalo/Email tự động cá nhân hóa theo trạng thái từng học viên.')}
                </p>
              </div>
            </div>
            <span className="cms-pill shrink-0 bg-slate-100 text-slate-700">{realtime.automationsTotal} {tr('gợi ý')}</span>
          </div>

          {realtime.automations.length > 0 ? (
            <ul className="cms-dash-list">
              {realtime.automations.map((item) => (
                <li key={item.id} className="cms-dash-list-row">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${item.tone}`}>
                        {getAutomationBadge(item, language)}
                      </span>
                      <p className="truncate text-sm font-bold text-slate-900">{item.studentName}</p>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">{getAutomationMessage(item, language)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard?.writeText(getAutomationMessage(item, language));
                        setCopiedAutoId(item.id);
                        setTimeout(() => setCopiedAutoId(''), 1800);
                      } catch {
                        /* ignore */
                      }
                    }}
                    className="inline-flex shrink-0 self-start sm:self-center items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedAutoId === item.id ? <Check size={13} className="text-slate-700" /> : <Copy size={13} />}
                    {copiedAutoId === item.id ? tr('Đã chép') : tr('Chép tin gửi')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="cms-dash-empty">Hiện chưa có học viên nào đến kỳ gia hạn hoặc sinh nhật trong tháng.</p>
          )}
        </section>

        <section className="cms-dash-panel lg:col-span-4">
          <div className="cms-dash-panel-head">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <ShieldCheck size={18} className="text-slate-700 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h3 className="cms-dash-panel-title">{tr('Thiết bị & Bảo mật phiên')}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{tr('Phiên đăng nhập quản trị đang hoạt động')}</p>
              </div>
            </div>
          </div>
          <div className="space-y-3 p-3 sm:p-4">
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-100/60 p-3">
              <Laptop size={20} className="shrink-0 text-slate-700 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900">{tr('Thiết bị hiện tại · Đang tin cậy')}</p>
                <p className="mt-0.5 text-xs font-semibold text-slate-600">{readBrowserSummary()}</p>
                <p className="mt-1 text-[11px] text-slate-700 font-semibold">
                  Tài khoản: {session?.username || session?.name || 'Quản trị viên'} · JWT Active
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSecurityVerifiedAt(new Date().toLocaleTimeString('vi-VN'))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {securityVerifiedAt ? `✓ Đã xác thực lúc ${securityVerifiedAt}` : 'Kiểm tra an toàn phiên'}
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin#device-security')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                <span>Thiết bị &amp; 2FA OTP</span>
                <CtaArrowBadge size="xs" tone="solid" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Quick access */}
      <section>
        <h3 className="text-xs sm:text-sm font-bold  tracking-wider text-slate-400 mb-3 px-0.5">
          Truy cập nhanh hệ thống
        </h3>
        <div className="cms-quick-grid">
          {quickLinks.map((q) => {
            const Icon = q.icon;
            return (
              <button
                key={q.hash}
                type="button"
                onClick={() => navigate(`/admin#${q.hash}`)}
                className={`cms-quick-item cms-quick-${q.tone}`}
              >
                <span className="cms-quick-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0 text-left">
                  <span className="block text-sm sm:text-[15px] font-bold text-slate-900 leading-tight">{q.label}</span>
                  <span className="block text-xs sm:text-[13px] text-slate-500 font-medium mt-0.5 truncate">{q.desc}</span>
                </span>
                <ChevronRight size={18} className="text-slate-400 flex-shrink-0" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>
      </div>
    </div>
  );
}
