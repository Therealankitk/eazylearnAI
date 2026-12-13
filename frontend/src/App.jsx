import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import Logo from './components/common/Logo';
import Spinner, { PageLoader } from './components/common/Spinner';
import AuthPage from './pages/auth/AuthPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const DocumentListPage = lazy(() => import('./pages/documents/DocumentListPage'));
const DocumentDetailPage = lazy(() => import('./pages/documents/DocumentDetailPage'));
const FlashcardListPage = lazy(() => import('./pages/flashcards/FlashcardListPage'));
const FlashcardStudyPage = lazy(() => import('./pages/flashcards/FlashcardStudyPage'));
const QuizListPage = lazy(() => import('./pages/quizzes/QuizListPage'));
const QuizTakePage = lazy(() => import('./pages/quizzes/QuizTakePage'));
const QuizResultPage = lazy(() => import('./pages/quizzes/QuizResultPage'));
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'));
const AiUsagePage = lazy(() => import('./pages/admin/AiUsagePage'));
import NotFoundPage from './pages/NotFoundPage';

function Splash() {
  return (
    <div className="app-bg flex min-h-dvh flex-col items-center justify-center gap-5">
      <Logo size="lg" />
      <Spinner size={24} className="text-primary" />
    </div>
  );
}

function GuestOnly({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : children;
}

export default function App() {
  const { loading, isAuthenticated } = useAuth();
  if (loading) return <Splash />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />} />
        <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
        <Route path="/register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
        <Route path="/forgot-password" element={<GuestOnly><ForgotPasswordPage /></GuestOnly>} />
        {/* Not guest-only: a reset link should work even if this browser is still logged in. */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<ProtectedRoute fallback={<PageLoader />} />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/documents" element={<DocumentListPage />} />
          <Route path="/documents/:id" element={<DocumentDetailPage />} />
          <Route path="/flashcards" element={<FlashcardListPage />} />
          <Route path="/flashcards/:setId" element={<FlashcardStudyPage />} />
          <Route path="/quizzes" element={<QuizListPage />} />
          <Route path="/quizzes/:id" element={<QuizTakePage />} />
          <Route path="/quizzes/:id/results" element={<QuizResultPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/admin/usage" element={<AiUsagePage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
