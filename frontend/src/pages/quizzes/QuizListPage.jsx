import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ListChecks, Plus, Search } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import quizService from '../../services/quizService';
import PageHeader from '../../components/common/PageHeader';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { CardGridSkeleton } from '../../components/common/Skeleton';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import QuizCard from '../../components/quizzes/QuizCard';
import CreateQuizModal from '../../components/quizzes/CreateQuizModal';
import { pluralize } from '../../utils/format';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'todo', label: 'To do' },
  { id: 'done', label: 'Completed' },
];

export default function QuizListPage() {
  const { data: quizzes, setData, loading, error, reload } = useFetch(() => quizService.listAll(), []);
  const [params, setParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(params.get('create') === '1');

  useEffect(() => {
    if (params.get('create') === '1') {
      params.delete('create');
      setParams(params, { replace: true });
    }
  }, [params, setParams]);
  const [toDelete, setToDelete] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    if (!quizzes) return [];
    const q = query.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      if (filter === 'todo' && quiz.completedAt) return false;
      if (filter === 'done' && !quiz.completedAt) return false;
      return !q || quiz.title.toLowerCase().includes(q) || quiz.documents?.some((d) => d.title.toLowerCase().includes(q));
    });
  }, [quizzes, query, filter]);

  const completed = quizzes?.filter((q) => q.completedAt).length || 0;

  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div>
      <PageHeader
        title="Quizzes"
        subtitle={quizzes ? `${pluralize(quizzes.length, 'quiz', 'quizzes')} · ${completed} completed` : 'Every quiz you’ve generated.'}
        actions={
          <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={17} /> Create quiz
          </button>
        }
      />

      {quizzes?.length > 0 && (
        <div className="animate-fade-up mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-subtle" />
            <input className="input pl-11" placeholder="Search quizzes or documents…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="flex gap-1 rounded-2xl bg-surface-2 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${filter === f.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <CardGridSkeleton />
      ) : quizzes.length === 0 ? (
        <EmptyState
          icon={<ListChecks size={30} />}
          title="No quizzes yet"
          message="Create a quiz from one document — or mix up to five — and test what you’ve learned."
          action={
            <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={17} /> Create your first quiz
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState compact icon={<Search size={26} />} title="Nothing matches" message="Try another search or filter." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((q, i) => (
            <QuizCard key={q._id} quiz={q} onDelete={setToDelete} style={{ animationDelay: `${Math.min(i, 12) * 0.03}s` }} />
          ))}
        </div>
      )}

      <CreateQuizModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => reload({ silent: true })} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Delete this quiz?"
        message={`“${toDelete?.title}” and all its results will be permanently deleted.`}
        onConfirm={async () => {
          try {
            await quizService.remove(toDelete._id);
            setData((list) => list.filter((x) => x._id !== toDelete._id));
            toast.success('Quiz deleted');
          } catch (err) {
            toast.error(err.message);
            throw err;
          }
        }}
      />
    </div>
  );
}
