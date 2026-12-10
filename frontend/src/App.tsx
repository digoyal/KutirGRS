import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import StudentsPage from "./pages/StudentsPage";
import StudentDetailPage from "./pages/StudentDetailPage";
import StudentAddPage from "./pages/StudentAddPage";
import KutirsPage from "./pages/KutirsPage";
import KutirDetailPage from "./pages/KutirDetailPage";
import KutirAddPage from "./pages/KutirAddPage";
import SchoolsPage from "./pages/SchoolsPage";
import SchoolDetailPage from "./pages/SchoolDetailPage";
import SchoolAddPage from "./pages/SchoolAddPage";
import VisitsPage from "./pages/VisitsPage";
import VisitsDashboardPage from "./pages/VisitsDashboardPage";
import VisitAddPage from "./pages/VisitAddPage";
import VisitDetailPage from "./pages/VisitDetailPage";
import VisitDraftCompletePage from "./pages/VisitDraftCompletePage";
import UsersPage from "./pages/UsersPage";
import UserDetailPage from "./pages/UserDetailPage";
import UserAddPage from "./pages/UserAddPage";
import GeoPage from "./pages/GeoPage";
import GeoAssignmentsPage from "./pages/GeoAssignmentsPage";
import AdmissionsPage from "./pages/AdmissionsPage";
import AdmissionAddPage from "./pages/AdmissionAddPage";
import AdmissionDetailPage from "./pages/AdmissionDetailPage";
import StudentProgressPage from "./pages/StudentProgressPage";
import ProgressDetailPage from "./pages/ProgressDetailPage";
import ImportDataPage from "./pages/ImportDataPage";
import {
  AdmissionFunnelReportPage,
  AdmittedStudentsReportPage,
} from "./pages/ReportsPage";
import ReportsHubPage from "./pages/ReportsHubPage";
import {
  LegacyDetailedReportsRedirect,
  LegacySummaryReportsRedirect,
} from "./pages/LegacyReportsRedirect";
import TopKutirsReportPage from "./pages/TopKutirsReportPage";
import KutirPerformanceReportPage from "./pages/KutirPerformanceReportPage";
import VisitDetailedReportPage from "./pages/VisitDetailedReportPage";
import StudentProgressReportPage from "./pages/StudentProgressReportPage";
import KutirsTypeReportPage from "./pages/KutirsTypeReportPage";
import AdmissionDetailsReportPage from "./pages/AdmissionDetailsReportPage";
import LookupsPage from "./pages/LookupsPage";
import ExamCentersPage from "./pages/ExamCentersPage";
import ExamCenterDetailPage from "./pages/ExamCenterDetailPage";
import ExamCenterAddPage from "./pages/ExamCenterAddPage";
import FieldConfigPage from "./pages/FieldConfigPage";
import SettingsLayout from "./pages/SettingsLayout";
import SettingsGeneral from "./pages/SettingsGeneral";
import ChangePasswordPage from "./pages/ChangePasswordPage";
import DeployPage from "./pages/DeployPage";
import { canViewColumnConfig } from "./constants/roles";

const queryClient = new QueryClient();

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: "2rem" }}>Loading…</div>;
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/" replace /> : <>{children}</>;
}

function SettingsArea({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user && !canViewColumnConfig(user.title)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function LegacyFieldConfigRedirect() {
  const [searchParams] = useSearchParams();
  const qs = searchParams.toString();
  return <Navigate to={"/admin/settings/columns" + (qs ? `?${qs}` : "")} replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
      <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/" element={<PrivateRoute><DashboardPage /></PrivateRoute>}>
        <Route path="students" element={<StudentsPage />} />
        <Route path="students/new" element={<StudentAddPage />} />
        <Route path="students/:id" element={<StudentDetailPage />} />
        <Route path="kutirs" element={<KutirsPage />} />
        <Route path="kutirs/new" element={<KutirAddPage />} />
        <Route path="kutirs/:id" element={<KutirDetailPage />} />
        <Route path="schools" element={<SchoolsPage />} />
        <Route path="schools/new" element={<SchoolAddPage />} />
        <Route path="schools/:id" element={<SchoolDetailPage />} />
        <Route path="visits" element={<VisitsDashboardPage />} />
        <Route path="visits/detail" element={<VisitsPage />} />
        <Route path="visits/detail/new" element={<VisitAddPage />} />
        <Route path="visits/detail/draft/:draftId" element={<VisitDraftCompletePage />} />
        <Route path="visits/detail/:id" element={<VisitDetailPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="users/new" element={<UserAddPage />} />
        <Route path="users/:id" element={<UserDetailPage />} />
        <Route path="geo" element={<GeoPage />} />
        <Route path="geo/assignments" element={<GeoAssignmentsPage />} />
        <Route path="admissions" element={<AdmissionsPage />} />
        <Route path="admissions/new" element={<AdmissionAddPage />} />
        <Route path="admissions/:id" element={<AdmissionDetailPage />} />
        <Route path="lookups" element={<LookupsPage />} />
        <Route path="exam-centers" element={<ExamCentersPage />} />
        <Route path="exam-centers/new" element={<ExamCenterAddPage />} />
        <Route path="exam-centers/:id" element={<ExamCenterDetailPage />} />
        <Route path="progress" element={<StudentProgressPage />} />
        <Route path="progress/new" element={<Navigate to="/progress" replace />} />
        <Route path="progress/:id" element={<ProgressDetailPage />} />
        <Route path="new-year-setup" element={<Navigate to="/progress" replace />} />
        <Route path="import" element={<ImportDataPage />} />
        <Route
          path="admin/settings"
          element={
            <SettingsArea>
              <SettingsLayout />
            </SettingsArea>
          }
        >
          <Route index element={<Navigate to="general" replace />} />
          <Route path="general" element={<SettingsGeneral />} />
          <Route path="columns" element={<FieldConfigPage />} />
        </Route>
        <Route path="admin/field-config" element={<LegacyFieldConfigRedirect />} />
        <Route path="admin/change-password" element={<ChangePasswordPage />} />
        <Route path="admin/deploy" element={<DeployPage />} />
        <Route path="reports">
          <Route index element={<ReportsHubPage />} />
          <Route path="admission-funnel" element={<AdmissionFunnelReportPage />} />
          <Route path="admission-details" element={<AdmissionDetailsReportPage />} />
          <Route path="admitted-students" element={<AdmittedStudentsReportPage />} />
          <Route path="student-progress" element={<StudentProgressReportPage />} />
          <Route path="summary" element={<LegacySummaryReportsRedirect />} />
          <Route path="detailed" element={<LegacyDetailedReportsRedirect />} />
          <Route path="top-kutirs" element={<TopKutirsReportPage rank="top" />} />
          <Route path="bottom-kutirs" element={<TopKutirsReportPage rank="bottom" />} />
          <Route path="kutir-performance" element={<KutirPerformanceReportPage />} />
          <Route path="visit-detailed" element={<VisitDetailedReportPage />} />
          <Route path="kutirs" element={<KutirsTypeReportPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
