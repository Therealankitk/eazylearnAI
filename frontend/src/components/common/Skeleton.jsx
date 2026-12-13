export default function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-2xl ${className}`} />;
}

export function CardGridSkeleton({ count = 6, height = 'h-44' }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={`${height} rounded-2xl`} />
      ))}
    </div>
  );
}
