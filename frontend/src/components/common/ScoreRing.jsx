import { scoreTone } from '../../utils/constants';

export default function ScoreRing({ score, size = 56, stroke = 6, label = true, fontSize }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const has = score !== null && score !== undefined;
  const pct = has ? Math.max(0, Math.min(100, score)) : 0;
  const tone = scoreTone(has ? score : null);
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-3)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tone.color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      {label && (
        <span className="absolute font-display font-bold text-ink" style={{ fontSize: fontSize || size * 0.27 }}>
          {has ? `${score}%` : '—'}
        </span>
      )}
    </div>
  );
}
