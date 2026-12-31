import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';
import { TabFallback } from '../LoadingScreen';

const LazySystemSettingsTab = lazy(() => import('../SystemSettingsTab'));
const LazyStaffManagementTab = lazy(() => import('../StaffManagementTab'));
const LazyRevenueAnalyticsTab = lazy(() => import('../RevenueAnalyticsTab'));
const LazyEmployeeManagementTab = lazy(() => import('../EmployeeManagementTab'));
const LazyAdminOverviewTab = lazy(() => import('./tabs/AdminOverviewTab'));
const LazyStudentsTab = lazy(() => import('./tabs/AdminStudentsTab'));
const LazyTeachersTab = lazy(() => import('./tabs/AdminTeachersTab'));
const LazyTrainingTab = lazy(() => import('./tabs/AdminTrainingTab'));
const LazyTeacherWorkflowModule = lazy(() => import('./tabs/AdminTeacherWorkflowModule'));
const LazyEvaluationsTab = lazy(() => import('./tabs/AdminEvaluationsTab'));
const LazyFinanceTab = lazy(() => import('./tabs/AdminFinanceTab'));
const LazyLogsTab = lazy(() => import('./tabs/AdminLogsTab'));
const LazyStudentTrainingTab = lazy(() => import('./tabs/AdminStudentTrainingTab'));
const LazyCertPrepTab = lazy(() => import('./tabs/AdminCertPrepTab'));
const LazyLessonPracticeTab = lazy(() => import('./tabs/AdminLessonPracticeTab'));
const LazyDailyPracticeTab = lazy(() => import('./tabs/AdminDailyPracticeTab'));
const LazyGiaSuTinHoc24hStudentsTab = lazy(() => import('./tabs/AdminGiaSuTinHoc24hStudentsTab'));
const LazyGiaSuTinHoc24hClassesTab = lazy(() => import('./tabs/AdminGiaSuTinHoc24hClassesTab'));
const LazyLmsXpSettingsTab = lazy(() => import('./tabs/AdminLmsXpSettings'));
const LazySubscriptionTab = lazy(() => import('./tabs/AdminSubscriptionTab'));
const LazyMeetClassTab = lazy(() => import('./tabs/AdminMeetClassTab'));
const LazyDeviceSecurityTab = lazy(() => import('./tabs/AdminDeviceSecurityTab'));

const EXTERNAL_TABS = {
  settings: LazySystemSettingsTab,
  staff: LazyStaffManagementTab,
  analytics: LazyRevenueAnalyticsTab,
  hr: LazyEmployeeManagementTab,
};

export function AdminLazyExternalTab({ tab }) {
  const Component = EXTERNAL_TABS[tab];
  if (!Component) return null;
  return (
    <div className="animate-in fade-in duration-300 h-full min-h-0">
      <ErrorBoundary inline>
        <Suspense fallback={<TabFallback />}>
          <Component />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

export function AdminLazyOverviewTab(props) {
  return (
    <div className="h-full min-h-0">
      <ErrorBoundary inline>
        <Suspense fallback={<TabFallback />}>
          <LazyAdminOverviewTab {...props} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

function LazyAdminTab({ Component, componentProps = {} }) {
  return (
    <div className="animate-in fade-in duration-300 h-full min-h-0">
      <ErrorBoundary inline>
        <Suspense fallback={<TabFallback />}>
          <Component {...componentProps} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

export function AdminLazyStudentsTab() {
  return <LazyAdminTab Component={LazyStudentsTab} />;
}

export function AdminLazyTeachersTab() {
  return <LazyAdminTab Component={LazyTeachersTab} />;
}

export function AdminLazyTrainingTab(props) {
  return <LazyAdminTab Component={LazyTrainingTab} componentProps={props} />;
}

export function AdminLazyTeacherWorkflowModule() {
  return <LazyAdminTab Component={LazyTeacherWorkflowModule} />;
}

export function AdminLazyEvaluationsTab() {
  return <LazyAdminTab Component={LazyEvaluationsTab} />;
}

export function AdminLazyFinanceTab() {
  return <LazyAdminTab Component={LazyFinanceTab} />;
}

export function AdminLazyLogsTab() {
  return <LazyAdminTab Component={LazyLogsTab} />;
}

export function AdminLazyStudentTrainingTab(props) {
  return <LazyAdminTab Component={LazyStudentTrainingTab} componentProps={props} />;
}

export function AdminLazyCertPrepTab() {
  return <LazyAdminTab Component={LazyCertPrepTab} />;
}

export function AdminLazyLessonPracticeTab() {
  return <LazyAdminTab Component={LazyLessonPracticeTab} />;
}

export function AdminLazyDailyPracticeTab() {
  return <LazyAdminTab Component={LazyDailyPracticeTab} />;
}

export function AdminLazyGiaSuTinHoc24hStudentsTab() {
  return <LazyAdminTab Component={LazyGiaSuTinHoc24hStudentsTab} />;
}

export function AdminLazyGiaSuTinHoc24hClassesTab() {
  return <LazyAdminTab Component={LazyGiaSuTinHoc24hClassesTab} />;
}

export function AdminLazyLmsXpSettingsTab() {
  return <LazyAdminTab Component={LazyLmsXpSettingsTab} />;
}

export function AdminLazySubscriptionTab() {
  return <LazyAdminTab Component={LazySubscriptionTab} />;
}

export function AdminLazyMeetClassTab() {
  return <LazyAdminTab Component={LazyMeetClassTab} />;
}

export function AdminLazyDeviceSecurityTab() {
  return <LazyAdminTab Component={LazyDeviceSecurityTab} />;
}
