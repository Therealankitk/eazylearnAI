import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FileText, Layers, Search } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import flashcardService from '../../services/flashcardService';
import PageHeader from '../../components/common/PageHeader';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { CardGridSkeleton } from '../../components/common/Skeleton';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import FlashcardSetCard from '../../components/flashcards/FlashcardSetCard';
import { pluralize } from '../../utils/format';

const FILTERS = [
  { id: 'all', label: 'All sets' },
  { id: 'progress', label: 'In progress' },
  { id: 'new', label: 'Not started' },
  { id: 'done', label: 'Completed' },
];

export default function FlashcardListPage() {
  const { data: sets, setData, loading, error, reload } = useFetch(() => flashcardService.listAll(), []);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [toDelete, setToDelete] = useState(null);

  const filtered = useMemo(() => {
    if (!sets) return [];
    const q = query.trim().toLowerCase();
    return sets.filter((s) => {
      const reviewed = s.cards.filter((c) => c.reviewCount > 0).length;
      if (filter === 'new' && reviewed > 0) return false;
      if (filter === 'done' && reviewed < s.cards.length) return false;
      if (filter === 'progress' && (reviewed === 0 || reviewed === s.cards.length)) return false;
      return !q || s.documentId?.title?.toLowerCase().includes(q) || s.title.toLowerCase().includes(q);
    });
  }, [sets, query, filter]);

  const totalCards = sets?.reduce((n, s) => n + s.cards.length, 0) || 0;

  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div>
      <PageHeader
        title="Flashcards"
        subtitle={sets ? `${pluralize(sets.length, 'set')} · ${pluralize(totalCards, 'card')} across all your documents` : 'Every flashcard set you’ve created.'}
      />

      {sets?.length > 0 && (
        <div className="animate-fade-up mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-subtle" />
            <input className="input pl-11" placeholder="Search by document…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="scrollbar-thin flex gap-1 overflow-x-auto rounded-2xl bg-surface-2 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${filter === f.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <CardGridSkeleton />
      ) : sets.length === 0 ? (
        <EmptyState
          icon={<Layers size={30} />}
          title="No flashcards yet"
          message="Open a document and generate a set — the AI will turn your material into cards you can flip through."
          action={
            <Link to="/documents" className="btn btn-primary">
              <FileText size={17} /> Go to documents
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState compact icon={<Search size={26} />} title="Nothing matches" message="Try another search or filter." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((s, i) => (
            <FlashcardSetCard key={s._id} set={s} onDelete={setToDelete} style={{ animationDelay: `${Math.min(i, 12) * 0.03}s` }} />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Delete this flashcard set?"
        message={`${toDelete?.title} from “${toDelete?.documentId?.title || 'document'}” will be permanently deleted, including your progress.`}
        onConfirm={async () => {
          try {
            await flashcardService.remove(toDelete._id);
            setData((s) => s.filter((x) => x._id !== toDelete._id));
            toast.success('Flashcard set deleted');
          } catch (err) {
            toast.error(err.message);
            throw err;
          }
        }}
      />
    </div>
  );
}
