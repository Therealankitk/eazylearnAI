import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Logo from '../components/common/Logo';

export default function NotFoundPage() {
  return (
    <div className="app-bg flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo size="md" />
      <p className="mt-10 font-display text-8xl font-bold text-primary">404</p>
      <h1 className="mt-3 font-display text-2xl font-bold text-ink">This page wandered off</h1>
      <p className="mt-2 max-w-sm text-muted">The page you’re looking for doesn’t exist or may have been moved.</p>
      <Link to="/" className="btn btn-primary mt-8">
        <ArrowLeft size={17} /> Take me home
      </Link>
    </div>
  );
}
