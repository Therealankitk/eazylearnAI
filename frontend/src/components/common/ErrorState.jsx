import { CircleX, RefreshCw } from 'lucide-react';

export default function ErrorState({ error, onRetry }) {
  return (
    <div className="card mx-auto flex max-w-md flex-col items-center gap-3 p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-danger">
        <CircleX size={26} />
      </div>
      <h3 className="font-display text-lg font-bold">Something went wrong</h3>
      <p className="text-sm text-muted">{error?.message || 'Please try again.'}</p>
      {onRetry && (
        <button className="btn btn-soft mt-1" onClick={() => onRetry()}>
          <RefreshCw size={16} /> Try again
        </button>
      )}
    </div>
  );
}
