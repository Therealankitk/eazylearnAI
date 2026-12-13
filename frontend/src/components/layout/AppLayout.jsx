import { Suspense } from 'react';
import { Link, Outlet } from 'react-router-dom';
import Dock from './Dock';
import Logo from '../common/Logo';
import ThemeToggle from '../common/ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { AiUsageProvider } from '../../context/AiUsageContext';

export default function AppLayout({ fallback = null }) {
  const { user } = useAuth();
  const initial = (user?.username || '?').charAt(0).toUpperCase();

  return (
    <AiUsageProvider>
      <div className="app-bg min-h-dvh">
        {/* Transparent bar: scrolls away with the page; the dock stays pinned. */}
        <header className="relative z-30 flex h-16 items-center justify-between px-4 sm:px-5 md:h-[68px] lg:px-6">
          <Link to="/dashboard" className="rounded-lg">
            <Logo size="sm" />
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              to="/profile"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-display text-sm font-bold text-on-primary shadow-sm transition-transform hover:scale-105"
              title={user?.username}
              aria-label="Profile"
            >
              {initial}
            </Link>
          </div>
        </header>
        <Dock />
        <main className="mx-auto w-full max-w-[1680px] px-4 pt-3 pb-32 sm:px-6 md:pt-8 md:pb-16 lg:px-10">
          <Suspense fallback={fallback}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </AiUsageProvider>
  );
}
