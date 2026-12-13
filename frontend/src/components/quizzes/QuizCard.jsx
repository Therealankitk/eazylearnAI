import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarDays, CircleHelp, Eye, Play, RotateCcw, Trash2 } from 'lucide-react';
import ScoreRing from '../common/ScoreRing';
import Menu from '../common/Menu';
import quizService from '../../services/quizService';
import { formatDate, pluralize } from '../../utils/format';

export default function QuizCard({ quiz, onDelete, showDocuments = true, style }) {
  const navigate = useNavigate();
  const completed = Boolean(quiz.completedAt);
  const docs = quiz.documents || [];
  const color = docs[0]?.folderId?.color;
  const attempted = quiz.attemptCount > 0;

  const retake = async () => {
    try {
      await quizService.retake(quiz._id);
      navigate(`/quizzes/${quiz._id}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className={`card card-hover animate-fade-up flex flex-col p-5 ${color ? 'doc-tint' : ''}`} style={{ ...(color && { '--doc-color': color }), ...style }}>
      <div className="flex items-start gap-4">
        <ScoreRing score={completed ? quiz.score : attempted ? quiz.bestScore : null} size={60} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-wider text-subtle uppercase">
            {completed ? 'Score' : attempted ? 'Best score' : 'Not attempted'}
          </p>
          <h3 className="mt-0.5 line-clamp-2 font-display text-[15px] leading-snug font-bold text-ink">{quiz.title}</h3>
        </div>
        <Menu
          className="-mt-1 -mr-2"
          items={[
            attempted && { label: 'Retake quiz', icon: <RotateCcw size={16} />, onClick: retake },
            onDelete && { label: 'Delete quiz', icon: <Trash2 size={16} />, onClick: () => onDelete(quiz), danger: true },
          ]}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <span className="chip chip-soft">
          <CircleHelp size={12} /> {pluralize(quiz.totalQuestions, 'question')}
        </span>
        <span className="chip chip-soft">
          <CalendarDays size={12} /> {formatDate(quiz.createdAt)}
        </span>
        {quiz.attemptCount > 1 && <span className="chip chip-soft">{quiz.attemptCount} attempts</span>}
      </div>

      {showDocuments && docs.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {docs.map((d) => (
            <Link
              key={d._id}
              to={`/documents/${d._id}`}
              className="chip max-w-full truncate hover:opacity-80"
              style={d.folderId?.color ? { background: `color-mix(in srgb, ${d.folderId.color} 14%, transparent)`, color: d.folderId.color } : { background: 'var(--surface-2)', color: 'var(--muted)' }}
            >
              <span className="truncate">{d.title}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-auto flex gap-2 pt-5">
        {completed ? (
          <>
            <Link to={`/quizzes/${quiz._id}/results`} className="btn btn-primary flex-1">
              <Eye size={16} /> View results
            </Link>
            <button className="btn btn-soft" onClick={retake} title="Retake quiz">
              <RotateCcw size={16} /> <span className="hidden sm:inline">Retake</span>
            </button>
          </>
        ) : (
          <Link to={`/quizzes/${quiz._id}`} className="btn btn-primary flex-1">
            <Play size={16} fill="currentColor" /> {attempted ? 'Start again' : 'Start quiz'}
          </Link>
        )}
      </div>
    </div>
  );
}
