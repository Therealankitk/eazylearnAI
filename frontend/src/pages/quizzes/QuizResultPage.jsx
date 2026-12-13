import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, CircleCheck, CircleHelp, CircleX, Lightbulb, RotateCcw, Trophy, X } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import quizService from '../../services/quizService';
import { PageLoader } from '../../components/common/Spinner';
import Spinner from '../../components/common/Spinner';
import ErrorState from '../../components/common/ErrorState';
import ScoreRing from '../../components/common/ScoreRing';
import { DIFFICULTY, scoreTone } from '../../utils/constants';
import { formatDateTime } from '../../utils/format';

const LETTERS = ['A', 'B', 'C', 'D'];

const headline = (score) => {
  if (score === 100) return 'Perfect score! 🏆';
  if (score >= 80) return 'Excellent work! 🎉';
  if (score >= 60) return 'Nice job! 👏';
  if (score >= 40) return 'Good effort — keep going 💪';
  return 'Time for a quick review 📚';
};

export default function QuizResultPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(() => quizService.results(id), [id]);
  const [filter, setFilter] = useState('all');
  const [retaking, setRetaking] = useState(false);

  // Quiz not submitted yet — send the user to take it instead.
  useEffect(() => {
    if (error?.status === 400) navigate(`/quizzes/${id}`, { replace: true });
  }, [error, id, navigate]);

  if (error) return error.status === 400 ? null : <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <PageLoader label="Grading your answers…" />;

  const { quiz, results } = data;
  const correct = results.filter((r) => r.isCorrect).length;
  const skipped = results.filter((r) => r.selectedAnswer === null).length;
  const wrong = results.length - correct - skipped;
  const tone = scoreTone(quiz.score);
  const color = quiz.documents?.[0]?.folderId?.color;
  const shown = results.filter((r) => (filter === 'wrong' ? !r.isCorrect : filter === 'right' ? r.isCorrect : true));

  const retake = async () => {
    setRetaking(true);
    try {
      await quizService.retake(id);
      navigate(`/quizzes/${id}`);
    } catch (err) {
      toast.error(err.message);
      setRetaking(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl" style={color ? { '--doc-color': color } : undefined}>
      <button onClick={() => navigate('/quizzes')} className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
        <ArrowLeft size={16} /> All quizzes
      </button>

      <section className={`card animate-pop-in overflow-hidden p-7 text-center sm:p-10 ${color ? 'doc-tint' : ''}`}>
        <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-64 w-64 rounded-full opacity-30 blur-3xl" style={{ background: tone.color }} />
        <div className="relative">
          <p className="text-xs font-bold tracking-widest text-subtle uppercase">Your score</p>
          <div className="mt-4 flex justify-center">
            <ScoreRing score={quiz.score} size={168} stroke={14} fontSize={42} />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-ink sm:text-3xl">{headline(quiz.score)}</h1>
          <p className="mt-1 text-sm font-semibold text-muted">
            {quiz.title} · {formatDateTime(quiz.completedAt)}
          </p>

          <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-3">
            {[
              { label: 'Correct', value: correct, color: 'var(--success)', icon: CircleCheck },
              { label: 'Incorrect', value: wrong, color: 'var(--danger)', icon: CircleX },
              { label: 'Skipped', value: skipped, color: 'var(--muted)', icon: CircleHelp },
            ].map(({ label, value, color: c, icon: Icon }) => (
              <div key={label} className="rounded-2xl bg-surface-2/70 p-3">
                <Icon size={18} className="mx-auto" style={{ color: c }} />
                <p className="mt-1 font-display text-2xl font-bold text-ink">{value}</p>
                <p className="text-[11px] font-bold text-muted">{label}</p>
              </div>
            ))}
          </div>

          {quiz.attempts?.length > 1 && (
            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs font-bold text-muted">
              <Trophy size={14} className="text-accent" /> Best: {quiz.bestScore}% over {quiz.attempts.length} attempts
            </p>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <button className="btn btn-primary" onClick={retake} disabled={retaking}>
              {retaking ? <Spinner size={16} /> : <RotateCcw size={16} />} Retake quiz
            </button>
            {quiz.documents?.length === 1 && (
              <Link to={`/documents/${quiz.documents[0]._id}?tab=quizzes`} className="btn btn-soft">
                Back to document
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="mt-10 mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Question breakdown</h2>
        <div className="flex gap-1 rounded-2xl bg-surface-2 p-1">
          {[
            ['all', `All ${results.length}`],
            ['wrong', `To review ${results.length - correct}`],
            ['right', `Correct ${correct}`],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${filter === k ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {shown.map((r, i) => {
          const diff = DIFFICULTY[r.difficulty];
          return (
            <article key={r.questionIndex} className="card animate-fade-up p-5 sm:p-6" style={{ animationDelay: `${Math.min(i, 10) * 0.03}s` }}>
              <div className="flex items-start gap-3">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                  style={{ background: r.isCorrect ? 'var(--success)' : r.selectedAnswer === null ? 'var(--subtle)' : 'var(--danger)' }}
                >
                  {r.isCorrect ? <Check size={18} strokeWidth={3} /> : r.selectedAnswer === null ? <CircleHelp size={18} /> : <X size={18} strokeWidth={3} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-subtle">Question {r.questionIndex + 1}</span>
                    {diff && (
                      <span className="chip py-0.5" style={{ background: diff.soft, color: diff.color }}>
                        {diff.label}
                      </span>
                    )}
                    {r.selectedAnswer === null && <span className="chip chip-soft py-0.5">Skipped</span>}
                  </div>
                  <h3 className="font-display text-[17px] leading-snug font-bold text-ink">{r.question}</h3>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {r.options.map((opt, oi) => {
                  const isCorrect = opt === r.correctAnswer;
                  const isPicked = opt === r.selectedAnswer;
                  const style = isCorrect
                    ? { borderColor: 'var(--success)', background: 'color-mix(in srgb, var(--success) 12%, transparent)' }
                    : isPicked
                      ? { borderColor: 'var(--danger)', background: 'color-mix(in srgb, var(--danger) 10%, transparent)' }
                      : {};
                  return (
                    <div key={opt} className="flex items-center gap-3 rounded-2xl border-2 border-line px-4 py-3" style={style}>
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                        style={
                          isCorrect
                            ? { background: 'var(--success)', color: '#fff' }
                            : isPicked
                              ? { background: 'var(--danger)', color: '#fff' }
                              : { background: 'var(--surface-2)', color: 'var(--muted)' }
                        }
                      >
                        {isCorrect ? <Check size={15} strokeWidth={3} /> : isPicked ? <X size={15} strokeWidth={3} /> : LETTERS[oi]}
                      </span>
                      <span className="flex-1 text-sm font-semibold text-ink">{opt}</span>
                      {isPicked && (
                        <span className={`text-[11px] font-bold ${isCorrect ? 'text-success' : 'text-danger'}`}>{isCorrect ? 'Your answer · Correct' : 'Your answer'}</span>
                      )}
                      {isCorrect && !isPicked && <span className="text-[11px] font-bold text-success">Correct answer</span>}
                    </div>
                  );
                })}
              </div>

              {r.explanation && (
                <div className="mt-4 flex gap-3 rounded-2xl p-4" style={{ background: 'var(--accent-soft)' }}>
                  <Lightbulb size={18} className="mt-0.5 shrink-0 text-accent" />
                  <div className="text-sm leading-relaxed text-ink">
                    <span className="font-bold">Why: </span>
                    {r.explanation}
                    {r.source && <span className="cite-chip ml-1">{r.source}</span>}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
