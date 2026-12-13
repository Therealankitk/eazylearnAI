import { useState } from 'react';
import toast from 'react-hot-toast';
import { Layers, Sparkles } from 'lucide-react';
import useFetch from '../../../hooks/useFetch';
import flashcardService from '../../../services/flashcardService';
import aiService from '../../../services/aiService';
import FlashcardSetCard from '../../flashcards/FlashcardSetCard';
import ConfirmDialog from '../../common/ConfirmDialog';
import Spinner from '../../common/Spinner';
import { CardGridSkeleton } from '../../common/Skeleton';
import ErrorState from '../../common/ErrorState';
import { MAX_FLASHCARD_SETS } from '../../../utils/constants';
import { useAiUsage } from '../../../context/AiUsageContext';

const COUNTS = [5, 10, 15, 20];

export default function FlashcardsTab({ doc, onChange }) {
  const ai = useAiUsage();
  const { data: sets, setData, loading, error, reload } = useFetch(() => flashcardService.listForDocument(doc._id), [doc._id]);
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const tint = doc.folder?.color ? 'doc-tint' : '';

  const used = sets?.length || 0;
  const atLimit = used >= MAX_FLASHCARD_SETS;

  const generate = async () => {
    setBusy(true);
    try {
      const res = await aiService.generateFlashcards(doc._id, count);
      setData((s) => [...(s || []), res.data]);
      toast.success(res.message || 'Flashcards ready!');
      onChange?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      await flashcardService.remove(toDelete._id);
      setData((s) => s.filter((x) => x._id !== toDelete._id));
      toast.success('Flashcard set deleted');
      onChange?.();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  };

  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div className="space-y-6">
      <section className={`card overflow-hidden p-6 sm:p-7 ${tint}`}>
        <div className="pointer-events-none absolute -top-20 -right-10 h-56 w-56 rounded-full opacity-20 blur-3xl" style={{ background: '#A855F7' }} />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg" style={{ background: 'linear-gradient(135deg,#A855F7,#EC4899)' }}>
            <Layers size={26} />
          </div>
          <div className="flex-1">
            <h2 className="font-display text-xl font-bold text-ink">Flashcards</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              The AI scans the whole document — including diagrams — and builds a fresh set of question-and-answer cards with easy, medium and hard
              levels. Each new set avoids repeating earlier cards. You can keep up to {MAX_FLASHCARD_SETS} sets per document.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center md:flex-col md:items-stretch">
            <div className="flex gap-1 rounded-2xl bg-surface-2 p-1" role="radiogroup" aria-label="Cards per set">
              {COUNTS.map((c) => (
                <button
                  key={c}
                  role="radio"
                  aria-checked={count === c}
                  onClick={() => setCount(c)}
                  disabled={busy || atLimit}
                  className={`flex-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${count === c ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}
                >
                  {c}
                </button>
              ))}
            </div>
            <button className="btn btn-primary" onClick={generate} disabled={busy || atLimit || loading || !ai.canCreate}>
              {busy ? <Spinner size={16} /> : <Sparkles size={16} />}
              {busy ? 'Creating cards…' : atLimit ? 'Limit reached' : 'Generate flashcards'}
            </button>
          </div>
        </div>
        <div className="relative mt-5 flex items-center gap-2 text-xs font-bold text-muted">
          <div className="flex gap-1">
            {Array.from({ length: MAX_FLASHCARD_SETS }).map((_, i) => (
              <span key={i} className={`h-2 w-6 rounded-full ${i < used ? 'bg-primary' : 'bg-surface-3'}`} />
            ))}
          </div>
          {used}/{MAX_FLASHCARD_SETS} sets used{atLimit && ' — delete a set to generate a new one'}
        </div>
      </section>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : sets.length === 0 && !busy ? (
        <p className="py-6 text-center text-sm font-semibold text-muted">No flashcard sets yet. Generate your first set above.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {sets.map((s, i) => (
            <FlashcardSetCard key={s._id} set={s} showDocument={false} onDelete={setToDelete} style={{ animationDelay: `${i * 0.04}s` }} />
          ))}
          {busy && <div className="skeleton h-56 rounded-2xl" />}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Delete this flashcard set?"
        message={`“${toDelete?.title}” and its ${toDelete?.cards?.length || 0} cards (including your progress and favourites) will be permanently deleted.`}
        onConfirm={remove}
      />
    </div>
  );
}
