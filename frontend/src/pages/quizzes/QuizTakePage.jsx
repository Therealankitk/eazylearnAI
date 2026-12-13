import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowRight, Check, Send, X } from 'lucide-react';
import quizService from '../../services/quizService';
import { PageLoader } from '../../components/common/Spinner';
import Spinner from '../../components/common/Spinner';
import ErrorState from '../../components/common/ErrorState';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { DIFFICULTY } from '../../utils/constants';

const LETTERS = ['A', 'B', 'C', 'D'];
const storageKey = (id) => `eazylearn-quiz-${id}`;

export default function QuizTakePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(null);
  const [error, setError] = useState(null);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await quizService.get(id);
      if (data.completedAt) return navigate(`/quizzes/${id}/results`, { replace: true });
      setQuiz(data);
      // Restore progress if the page was refreshed mid-quiz.
      const saved = JSON.parse(sessionStorage.getItem(storageKey(id)) || 'null');
      if (saved) {
        setAnswers(saved.answers || {});
        setCurrent(Math.min(saved.current || 0, data.questions.length - 1));
      }
    } catch (err) {
      setError(err);
    }
  }, [id, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (quiz) sessionStorage.setItem(storageKey(id), JSON.stringify({ answers, current }));
  }, [answers, current, quiz, id]);

  const total = quiz?.questions.length || 0;
  const answeredCount = Object.keys(answers).length;
  const isLast = current === total - 1;

  const select = useCallback((option) => setAnswers((a) => ({ ...a, [current]: option })), [current]);

  const submit = async () => {
    setSubmitting(true);
    try {
      const payload = quiz.questions.map((_, i) => ({ questionIndex: i, selectedAnswer: answers[i] ?? null }));
      await quizService.submit(id, payload);
      sessionStorage.removeItem(storageKey(id));
      navigate(`/quizzes/${id}/results`, { replace: true });
    } catch (err) {
      toast.error(err.message);
      setSubmitting(false);
    }
  };

  const trySubmit = () => (answeredCount < total ? setConfirmOpen(true) : submit());

  useEffect(() => {
    if (!quiz) return;
    const onKey = (e) => {
      if (document.querySelector('[role="dialog"]')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4) select(quiz.questions[current].options[n - 1]);
      else if (e.key === 'ArrowRight' && !isLast) setCurrent((c) => c + 1);
      else if (e.key === 'ArrowLeft' && current > 0) setCurrent((c) => c - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quiz, current, isLast, select]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!quiz) return <PageLoader label="Preparing your quiz…" />;

  const q = quiz.questions[current];
  const diff = DIFFICULTY[q.difficulty];
  const color = quiz.documents?.[0]?.folderId?.color;

  return (
    <div className="mx-auto max-w-3xl" style={color ? { '--doc-color': color } : undefined}>
      <div className="animate-fade-up mb-6 flex items-center gap-3">
        <button className="icon-btn shrink-0" onClick={() => (answeredCount ? setExitOpen(true) : navigate(-1))} aria-label="Leave quiz">
          <X size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg font-bold text-ink sm:text-xl">{quiz.title}</h1>
          <p className="text-xs font-bold text-muted">
            {answeredCount} of {total} answered
          </p>
        </div>
      </div>

      <div className="animate-fade-up mb-8">
        <div className="mb-2 flex items-center justify-between text-xs font-bold">
          <span className="text-primary">
            Question {current + 1} of {total}
          </span>
          <span className="text-muted">{Math.round(((current + 1) / total) * 100)}%</span>
        </div>
        <div className="flex gap-1">
          {quiz.questions.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className="h-2.5 flex-1 rounded-full transition-all duration-500"
              style={{
                background:
                  i === current ? 'var(--primary)' : answers[i] !== undefined ? 'color-mix(in srgb, var(--primary) 45%, transparent)' : 'var(--surface-3)',
                transform: i === current ? 'scaleY(1.25)' : 'none',
              }}
              aria-label={`Go to question ${i + 1}`}
            />
          ))}
        </div>
      </div>

      <div key={current} className={`card slide-in-right p-6 sm:p-8 ${color ? 'doc-tint' : ''}`}>
        <div className="mb-4 flex items-center gap-2">
          <span className="chip chip-primary">Q{current + 1}</span>
          {diff && (
            <span className="chip" style={{ background: diff.soft, color: diff.color }}>
              {diff.label}
            </span>
          )}
        </div>
        <h2 className="font-display text-xl leading-snug font-bold text-ink sm:text-2xl">{q.question}</h2>

        <div className="mt-6 space-y-3" role="radiogroup">
          {q.options.map((opt, i) => {
            const selected = answers[current] === opt;
            return (
              <button
                key={opt}
                role="radio"
                aria-checked={selected}
                onClick={() => select(opt)}
                className={`group flex w-full items-center gap-4 rounded-2xl border-2 p-4 text-left transition-all ${
                  selected ? 'border-primary bg-[var(--primary-soft)] shadow-md' : 'border-line hover:-translate-y-0.5 hover:border-line-strong hover:bg-surface-2/60'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold transition-colors ${
                    selected ? 'bg-primary text-on-primary' : 'bg-surface-2 text-muted group-hover:text-ink'
                  }`}
                >
                  {selected ? <Check size={18} strokeWidth={3} /> : LETTERS[i]}
                </span>
                <span className="flex-1 text-[15px] font-semibold text-ink">{opt}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <button className="btn btn-soft" onClick={() => setCurrent((c) => c - 1)} disabled={current === 0}>
          <ArrowLeft size={17} /> Previous
        </button>
        {isLast ? (
          <button className="btn btn-primary btn-lg" onClick={trySubmit} disabled={submitting}>
            {submitting ? <Spinner size={18} /> : <Send size={17} />} Submit quiz
          </button>
        ) : (
          <button className="btn btn-primary" onClick={() => setCurrent((c) => c + 1)}>
            Next <ArrowRight size={17} />
          </button>
        )}
      </div>
      <p className="mt-5 hidden text-center text-xs font-semibold text-subtle sm:block">Shortcuts: 1–4 to choose · ← → to move between questions</p>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit with unanswered questions?"
        message={`You’ve answered ${answeredCount} of ${total} questions. Unanswered questions will be marked incorrect.`}
        confirmLabel="Submit anyway"
        tone="primary"
        onConfirm={submit}
      />
      <ConfirmDialog
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title="Leave this quiz?"
        message="Your answers are saved on this device — you can come back and finish later."
        confirmLabel="Leave"
        tone="primary"
        onConfirm={async () => navigate(-1)}
      />
    </div>
  );
}
