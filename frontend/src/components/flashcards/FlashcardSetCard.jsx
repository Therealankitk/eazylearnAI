import { Link } from 'react-router-dom';
import { ArrowRight, FileText, Layers, Star, Trash2 } from 'lucide-react';
import ProgressBar from '../common/ProgressBar';
import { pluralize, timeAgo } from '../../utils/format';
import { DIFFICULTY } from '../../utils/constants';

export default function FlashcardSetCard({ set, onDelete, showDocument = true, style }) {
  const doc = set.documentId;
  const color = doc?.folderId?.color;
  const total = set.cards.length;
  const reviewed = set.cards.filter((c) => c.reviewCount > 0).length;
  const starred = set.cards.filter((c) => c.isStarred).length;
  const mix = ['easy', 'medium', 'hard'].map((d) => ({ d, n: set.cards.filter((c) => c.difficulty === d).length }));
  const pct = total ? Math.round((reviewed / total) * 100) : 0;

  return (
    <Link
      to={`/flashcards/${set._id}`}
      className={`card card-hover group animate-fade-up flex flex-col p-5 ${color ? 'doc-tint' : ''}`}
      style={{ ...(color && { '--doc-color': color }), ...style }}
    >
      <div className="flex items-start gap-3.5">
        <div className="relative h-12 w-12 shrink-0">
          <span className="absolute inset-0 translate-x-1.5 -translate-y-1 rotate-6 rounded-2xl opacity-40" style={{ background: color || 'var(--accent)' }} />
          <span className="absolute inset-0 flex items-center justify-center rounded-2xl text-white shadow-md" style={{ background: `linear-gradient(135deg, ${color || '#A855F7'}, color-mix(in srgb, ${color || '#A855F7'} 60%, #000))` }}>
            <Layers size={21} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          {showDocument ? (
            <>
              <h3 className="line-clamp-2 font-display text-[15px] leading-snug font-bold text-ink">{doc?.title || 'Deleted document'}</h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
                {doc?.folderId && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
                {set.title} · {timeAgo(set.createdAt)}
              </p>
            </>
          ) : (
            <>
              <h3 className="font-display text-base font-bold text-ink">{set.title}</h3>
              <p className="mt-0.5 text-xs font-semibold text-muted">Created {timeAgo(set.createdAt)}</p>
            </>
          )}
        </div>
        {onDelete && (
          <button
            className="icon-btn -mt-1 -mr-2 h-9 w-9 opacity-60 group-hover:opacity-100 hover:text-danger"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onDelete(set);
            }}
            aria-label="Delete flashcard set"
          >
            <Trash2 size={17} />
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <span className="chip chip-primary">
          <FileText size={12} /> {pluralize(total, 'card')}
        </span>
        {starred > 0 && (
          <span className="chip" style={{ background: 'rgba(234,179,8,.15)', color: '#CA8A04' }}>
            <Star size={12} fill="currentColor" /> {starred}
          </span>
        )}
        {mix
          .filter((m) => m.n)
          .map((m) => (
            <span key={m.d} className="chip" style={{ background: DIFFICULTY[m.d].soft, color: DIFFICULTY[m.d].color }}>
              {m.n} {DIFFICULTY[m.d].label.toLowerCase()}
            </span>
          ))}
      </div>

      <div className="mt-auto pt-5">
        <div className="mb-2 flex items-center justify-between text-xs font-bold">
          <span className="text-muted">Reviewed</span>
          <span className="text-ink">
            {reviewed}/{total} · {pct}%
          </span>
        </div>
        <ProgressBar value={reviewed} max={total} color={pct === 100 ? 'var(--success)' : undefined} />
        <p className="mt-4 flex items-center gap-1 text-sm font-bold text-primary">
          {reviewed === 0 ? 'Start studying' : pct === 100 ? 'Review again' : 'Continue studying'}
          <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
        </p>
      </div>
    </Link>
  );
}
