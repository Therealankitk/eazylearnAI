// Small outline illustrations for the dashboard stat cards (inherit currentColor).
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

export function DocumentsArt({ className = '' }) {
  return (
    <svg viewBox="0 0 140 96" className={className} {...base} aria-hidden>
      <rect x="40" y="14" width="46" height="60" rx="5" transform="rotate(-9 63 44)" opacity="0.45" />
      <path d="M54 18 H84 L98 32 V82 H54 Z" />
      <path d="M84 18 V32 H98" />
      <path d="M62 44 H90 M62 54 H90 M62 64 H80" />
      <path d="M104 22 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 Z" className="text-accent" stroke="var(--accent)" />
      <path d="M22 84 H118" opacity="0.4" />
    </svg>
  );
}

export function FlashcardsArt({ className = '' }) {
  return (
    <svg viewBox="0 0 140 96" className={className} {...base} aria-hidden>
      <rect x="30" y="22" width="62" height="44" rx="6" transform="rotate(-12 61 44)" opacity="0.45" />
      <rect x="44" y="28" width="62" height="44" rx="6" />
      <path d="M75 39 l3.2 6.6 l7.2 1 l-5.2 5 l1.3 7.2 l-6.5 -3.4 l-6.5 3.4 l1.3 -7.2 l-5.2 -5 l7.2 -1 Z" stroke="var(--accent)" />
      <path d="M22 84 H118" opacity="0.4" />
    </svg>
  );
}

export function QuizArt({ className = '' }) {
  return (
    <svg viewBox="0 0 140 96" className={className} {...base} aria-hidden>
      <rect x="44" y="14" width="52" height="68" rx="6" />
      <rect x="57" y="9" width="26" height="11" rx="3" />
      <path d="M53 36 l4 4 l7 -8" stroke="var(--accent)" />
      <path d="M70 36 H87" />
      <path d="M53 52 l4 4 l7 -8" stroke="var(--accent)" />
      <path d="M70 52 H87" />
      <rect x="53" y="63" width="10" height="10" rx="2" />
      <path d="M70 68 H83" />
      <path d="M22 84 H118" opacity="0.4" />
    </svg>
  );
}
