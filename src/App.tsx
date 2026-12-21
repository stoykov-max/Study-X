import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StudyProvider } from './context/StudyContext';
import { AppShell } from './components/layout/AppShell';
import { AuthPage, EmailVerificationGate } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { MyLearningPage } from './pages/MyLearningPage';
import { SyllabusPage } from './pages/SyllabusPage';
import { AcademicAuditPage } from './pages/AcademicAuditPage';
import { ExamArenaPage } from './pages/ExamArenaPage';
import { AiTutorPage } from './pages/AiTutorPage';
import { StudyPlannerPage } from './pages/StudyPlannerPage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminCurriculumPage } from './pages/AdminCurriculumPage';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    let display = error.message || 'An unexpected rendering error occurred.';
    try {
      const parsed = JSON.parse(display) as { error?: string };
      if (parsed.error) display = parsed.error;
    } catch {
      // Keep plain error message
    }
    return { hasError: true, message: display };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#060B18] p-6 text-slate-100">
          <div className="max-w-md rounded-xl border border-slate-800 bg-[#0F1830] p-6 text-center">
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="mt-5 rounded-lg bg-[#3B82F6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2563EB]"
            >
              Return to STUDY X
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AuthenticatedWorkspace() {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060B18] text-slate-300">
        <div className="text-center">
          <p className="text-sm font-bold tracking-[0.16em] text-white">STUDY X</p>
          <p className="mt-2 text-xs text-slate-400">Checking authentication session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (!user.emailVerified) {
    return <EmailVerificationGate />;
  }

  return (
    <StudyProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/learning" element={<MyLearningPage />} />
            <Route path="/syllabus" element={<SyllabusPage />} />
            <Route path="/audit" element={<AcademicAuditPage />} />
            <Route path="/exams" element={<ExamArenaPage />} />
            <Route path="/tutor" element={<AiTutorPage />} />
            <Route path="/planner" element={<StudyPlannerPage />} />
            <Route path="/analytics" element={<PerformanceAnalyticsPage />} />
            <Route path="/resources" element={<ResourcesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin/curriculum" element={<AdminCurriculumPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </StudyProvider>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <AuthenticatedWorkspace />
      </AuthProvider>
    </AppErrorBoundary>
  );
}
