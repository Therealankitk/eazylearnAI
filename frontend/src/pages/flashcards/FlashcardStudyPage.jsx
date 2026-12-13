import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, ChevronLeft, ChevronRight, Hand, RotateCcw, Shuffle, Star, Trophy } from 'lucide-react';
import flashcardService from '../../services/flashcardService';
import { PageLoader } from '../../components/common/Spinner';
import ErrorState from '../../components/common/ErrorState';
import ProgressBar from '../../components/common/ProgressBar';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Menu from '../../components/common/Menu';
import { DIFFICULTY } from '../../utils/constants';

const shuffleArray = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export default function FlashcardStudyPage() {
  const { setId } = useParams();
  const navigate = useNavigate();
  const [set, setSet] = useState(null);
  const [error, setError] = useState(null);
  const [order, setOrder] = useState([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [direction, setDirection] = useState('right');
  const [starredOnly, setStarredOnly] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const reviewedThisSession = useRef(new Set());

  const load = useCallback(async () => {
    try {
      const data = await flashcardService.get(setId);
      setSet(data);
      setOrder(data.cards.map((c) => c._id));
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [setId]);

  useEffect(() => {
    load();
  }, [load]);

  const cardsById = useMemo(() => new Map((set?.cards || []).map((c) => [c._id, c])), [set]);
  const deck = useMemo(() => order.map((id) => cardsById.get(id)).filter((c) => c && (!starredOnly || c.isStarred)), [order, cardsById, starredOnly]);
  const card = deck[Math.min(index, deck.length - 1)];

  const updateCard = (id, patch) => setSet((s) => ({ ...s, cards: s.cards.map((c) => (c._id === id ? { ...c, ...patch } : c)) }));

  const go = useCallback(
    (delta) => {
      if (!deck.length) return;
      setDirection(delta > 0 ? 'right' : 'left');
      setFlipped(false);
      setIndex((i) => (i + delta + deck.length) % deck.length);
    },
    [deck.length]
  );

  const flip = useCallback(() => {
    if (!card) return;
    setFlipped((f) => !f);
    if (!reviewedThisSession.current.has(card._id)) {
      reviewedThisSession.current.add(card._id);
      updateCard(card._id, { reviewCount: card.reviewCount + 1, lastReviewed: new Date().toISOString() });
      flashcardService.review(card._id).catch(() => reviewedThisSession.current.delete(card._id));
    }
  }, [card]);

  const toggleStar = useCallback(async () => {
    if (!card) return;
    const next = !card.isStarred;
    updateCard(card._id, { isStarred: next });
    try {
      await flashcardService.toggleStar(card._id);
      toast.success(next ? 'Added to favourites' : 'Removed from favourites', { id: 'star' });
    } catch (err) {
      updateCard(card._id, { isStarred: !next });
      toast.error(err.message);
    }
  }, [card]);

  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flip();
      } else if (e.key.toLowerCase() === 's') toggleStar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, flip, toggleStar]);

  // Touch swipe support for phones.
  const touch = useRef(null);
  const onTouchStart = (e) => (touch.current = e.touches[0].clientX);
  const onTouchEnd = (e) => {
    if (touch.current === null) return;
    const dx = e.changedTouches[0].clientX - touch.current;
    if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
    touch.current = null;
  };

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!set) return <PageLoader label="Shuffling your cards…" />;

  const doc = set.documentId;
  const color = doc?.folderId?.color;
  const reviewed = set.cards.filter((c) => c.reviewCount > 0).length;
  const diff = DIFFICULTY[card?.difficulty] || DIFFICULTY.medium;
  const allDone = reviewed === set.cards.length;

  return (
    <div className="mx-auto max-w-3xl" style={color ? { '--doc-color': color } : undefined}>
      <button onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
        <ArrowLeft size={16} /> Back
      </button>

      <div className="animate-fade-up mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">{set.title}</h1>
          {doc && (
            <Link to={`/documents/${doc._id}?tab=flashcards`} className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
              {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
              {doc.title}
            </Link>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            className={`icon-btn ${starredOnly ? 'bg-[rgba(234,179,8,.15)] text-[#CA8A04]' : ''}`}
            onClick={() => {
              if (!starredOnly && !set.cards.some((c) => c.isStarred)) return toast('Star some cards first ⭐');
              setStarredOnly((s) => !s);
              setIndex(0);
              setFlipped(false);
            }}
            title="Show favourites only"
            aria-pressed={starredOnly}
          >
            <Star size={19} fill={starredOnly ? 'currentColor' : 'none'} />
          </button>
          <button
            className="icon-btn"
            title="Shuffle"
            onClick={() => {
              setOrder((o) => shuffleArray(o));
              setIndex(0);
              setFlipped(false);
              toast.success('Shuffled', { id: 'shuffle' });
            }}
          >
            <Shuffle size={19} />
          </button>
          <Menu items={[{ label: 'Reset progress', icon: <RotateCcw size={16} />, onClick: () => setConfirmReset(true) }]} />
        </div>
      </div>

      <div className="animate-fade-up mb-6 card p-4" style={{ animationDelay: '0.05s' }}>
        <div className="mb-2 flex items-center justify-between text-xs font-bold">
          <span className="text-muted">
            {allDone ? (
              <span className="flex items-center gap-1.5 text-success">
                <Trophy size={14} /> Every card reviewed — nice work!
              </span>
            ) : (
              'Reviewed'
            )}
          </span>
          <span className="text-ink">
            {reviewed}/{set.cards.length}
          </span>
        </div>
        <ProgressBar value={reviewed} max={set.cards.length} color={allDone ? 'var(--success)' : undefined} />
      </div>

      {!card ? (
        <div className="card p-10 text-center text-muted">No cards to show.</div>
      ) : (
        <>
          <div className="h-[400px] sm:h-[420px]" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <div key={`${card._id}-${index}`} className={`flip-scene h-full ${direction === 'right' ? 'slide-in-right' : 'slide-in-left'}`}>
              <div
                className={`flip-card cursor-pointer ${flipped ? 'flipped' : ''}`}
                onClick={flip}
                role="button"
                tabIndex={0}
                aria-label={flipped ? 'Show question' : 'Reveal answer'}
              >
                <div
                  className={`flip-face card flex flex-col overflow-hidden p-7 sm:p-9 ${color ? 'doc-tint' : ''}`}
                  style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${diff.color} 9%, var(--surface)), var(--surface) 45%)` }}
                >
                  <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: diff.color }} />
                  <div className="flex items-center justify-between">
                    <span className="chip px-3 py-1.5 text-xs" style={{ background: diff.soft, color: diff.color }}>
                      <span className="h-2 w-2 rounded-full" style={{ background: diff.color }} /> {diff.label}
                    </span>
                    <button
                      className="icon-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleStar();
                      }}
                      aria-label={card.isStarred ? 'Remove from favourites' : 'Mark as favourite'}
                      style={card.isStarred ? { color: '#EAB308' } : undefined}
                    >
                      <Star size={22} fill={card.isStarred ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="flex flex-1 items-center justify-center overflow-y-auto py-4">
                    <p className="text-center font-display text-xl leading-snug font-bold text-ink sm:text-2xl">{card.question}</p>
                  </div>
                  <p className="flex items-center justify-center gap-2 text-sm font-bold text-subtle">
                    <Hand size={16} /> Click to reveal answer
                  </p>
                </div>

                <div
                  className={`flip-face flip-back card flex flex-col overflow-hidden p-7 sm:p-9 ${color ? 'doc-tint' : ''}`}
                  style={{ background: `linear-gradient(160deg, var(--primary-soft), var(--surface) 55%)` }}
                >
                  <span className="absolute inset-x-0 top-0 h-1.5 bg-primary" />
                  <div className="flex items-center justify-between">
                    <span className="chip chip-primary px-3 py-1.5 text-xs">Answer</span>
                    {card.source && <span className="chip chip-soft">{card.source}</span>}
                  </div>
                  <div className="flex flex-1 items-center justify-center overflow-y-auto py-4">
                    <p className="text-center text-lg leading-relaxed font-semibold text-ink sm:text-xl">{card.answer}</p>
                  </div>
                  <p className="text-center text-xs font-bold text-subtle">Click to see the question again</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between gap-4">
            <button className="btn btn-soft h-12 w-12 rounded-full p-0" onClick={() => go(-1)} aria-label="Previous card">
              <ChevronLeft size={22} />
            </button>
            <div className="flex flex-col items-center gap-2">
              <span className="font-display text-sm font-bold text-ink">
                {index + 1} <span className="text-subtle">/ {deck.length}</span>
              </span>
              {deck.length <= 30 && (
                <div className="flex flex-wrap justify-center gap-1.5">
                  {deck.map((c, i) => (
                    <button
                      key={c._id}
                      onClick={() => {
                        setDirection(i > index ? 'right' : 'left');
                        setFlipped(false);
                        setIndex(i);
                      }}
                      className="h-2 rounded-full transition-all"
                      style={{
                        width: i === index ? 20 : 8,
                        background: i === index ? 'var(--primary)' : c.reviewCount > 0 ? 'color-mix(in srgb, var(--accent) 55%, transparent)' : 'var(--surface-3)',
                      }}
                      aria-label={`Go to card ${i + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
            <button className="btn btn-primary h-12 w-12 rounded-full p-0" onClick={() => go(1)} aria-label="Next card">
              <ChevronRight size={22} />
            </button>
          </div>
          <p className="mt-5 hidden text-center text-xs font-semibold text-subtle sm:block">
            Shortcuts: ← → to move · Space to flip · S to star
          </p>
        </>
      )}

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset progress?"
        message="Every card in this set will be marked as not reviewed. Your favourites are kept."
        confirmLabel="Reset"
        tone="primary"
        onConfirm={async () => {
          try {
            const data = await flashcardService.reset(set._id);
            setSet(data);
            reviewedThisSession.current = new Set();
            toast.success('Progress reset');
          } catch (err) {
            toast.error(err.message);
            throw err;
          }
        }}
      />
    </div>
  );
}
