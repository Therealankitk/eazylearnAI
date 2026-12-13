import { useState } from 'react';
import toast from 'react-hot-toast';
import { ListChecks, Plus } from 'lucide-react';
import useFetch from '../../../hooks/useFetch';
import quizService from '../../../services/quizService';
import QuizCard from '../../quizzes/QuizCard';
import CreateQuizModal from '../../quizzes/CreateQuizModal';
import ConfirmDialog from '../../common/ConfirmDialog';
import EmptyState from '../../common/EmptyState';
import ErrorState from '../../common/ErrorState';
import { CardGridSkeleton } from '../../common/Skeleton';

export default function QuizzesTab({ doc, onChange }) {
  const { data: quizzes, setData, loading, error, reload } = useFetch(() => quizService.listForDocument(doc._id), [doc._id]);
  const [createOpen, setCreateOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const remove = async () => {
    try {
      await quizService.remove(toDelete._id);
      setData((q) => q.filter((x) => x._id !== toDelete._id));
      toast.success('Quiz deleted');
      onChange?.();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  };

  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">Quizzes</h2>
          <p className="text-sm text-muted">Test yourself with multiple-choice questions written from this document.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          <Plus size={17} /> Generate quiz
        </button>
      </div>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : quizzes.length === 0 ? (
        <EmptyState
          icon={<ListChecks size={28} />}
          title="No quizzes yet"
          message="Generate a quiz to check how well you know this material."
          action={
            <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={17} /> Generate quiz
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {quizzes.map((q, i) => (
            <QuizCard key={q._id} quiz={q} onDelete={setToDelete} showDocuments={q.documents?.length > 1} style={{ animationDelay: `${i * 0.04}s` }} />
          ))}
        </div>
      )}

      <CreateQuizModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        document={doc}
        onCreated={() => {
          reload({ silent: true });
          onChange?.();
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Delete this quiz?"
        message={`“${toDelete?.title}” and all its results will be permanently deleted.`}
        onConfirm={remove}
      />
    </div>
  );
}
