export default function EmptyState({ icon, title, message, action, compact = false }) {
  return (
    <div className={`animate-fade-up flex flex-col items-center text-center ${compact ? 'py-8' : 'py-16'}`}>
      {icon && (
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
      {message && <p className="mt-1.5 max-w-sm text-sm text-muted">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
