import { LoaderCircle } from 'lucide-react';

export default function Spinner({ size = 18, className = '' }) {
  return <LoaderCircle size={size} className={`animate-spin ${className}`} aria-label="Loading" />;
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-muted">
      <Spinner size={28} className="text-primary" />
      <p className="text-sm font-semibold">{label}</p>
    </div>
  );
}
