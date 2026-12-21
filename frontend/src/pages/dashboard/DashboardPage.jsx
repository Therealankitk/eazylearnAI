import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronRight, Flame, Inbox, ListChecks, Play, Plus, Star, Upload } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import progressService from '../../services/progressService';
import { useAuth } from '../../context/AuthContext';
import { pluralize, timeAgo } from '../../utils/format';
import { ACTIVITY_META, activityLink } from '../../utils/activity';
import { scoreTone } from '../../utils/constants';
import Skeleton from '../../components/common/Skeleton';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import FileTypeBadge from '../../components/common/FileTypeBadge';
import Spinner from '../../components/common/Spinner';
import { DocumentsArt, FlashcardsArt, QuizArt } from '../../components/dashboard/StatArt';

// `tone` colours the illustration panel: strong in dark mode, a pale tint in light mode (see .stat-art-* in index.css).
function StatCard({ to, art: Art, label, value, detail, delay, tone }) {
  return (
    <Link to={to} className={`stat-card stat-card-${tone} card card-hover group animate-fade-up flex flex-col p-3 sm:p-4`} style={{ animationDelay: `${delay}s` }}>
      <div className={`stat-art stat-art-${tone} relative hidden min-h-28 flex-1 items-center justify-center overflow-hidden rounded-xl bg-surface-2 py-3 text-primary sm:flex`}>
        <Art className="h-24 w-auto transition-transform duration-500 group-hover:scale-105 xl:h-28" />
        <span className="stat-arrow absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-surface text-muted shadow-sm transition-colors group-hover:bg-primary group-hover:text-on-primary">
          <ArrowUpRight size={16} />
        </span>
      </div>
      <div className="px-1 pt-1 sm:pt-4">
        <p className="text-[11px] font-semibold text-muted sm:text-sm">{label}</p>
        <p className="mt-0.5 font-display text-2xl font-bold text-ink sm:text-[32px] sm:leading-tight">{value}</p>
        <p className="mt-0.5 hidden truncate text-xs text-subtle sm:block">{detail}</p>
      </div>
    </Link>
  );
}

function Ring({ value, color, size = 84, stroke = 8, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-3)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <span className="absolute font-display text-lg font-bold text-ink">{children}</span>
    </div>
  );
}

function WeekStrip({ days, streak }) {
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const total = days.reduce((n, d) => n + d.count, 0);
  const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date());
  return (
    <section className="card animate-fade-up p-5" style={{ animationDelay: '0.2s' }}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="section-title">{month}</h2>
        <span className="chip chip-accent">
          <Flame size={12} /> {pluralize(streak, 'day')} streak
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          const [y, m, dd] = d.date.split('-').map(Number);
          const date = new Date(y, m - 1, dd);
          const today = i === days.length - 1;
          return (
            <div key={d.date} className="flex flex-col items-center gap-1.5" title={`${pluralize(d.count, 'activity', 'activities')}`}>
              <span className="text-[10px] font-semibold text-subtle uppercase">{weekday.format(date).slice(0, 3)}</span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-semibold ${
                  today ? 'bg-primary text-on-primary' : d.count ? 'bg-[var(--accent-soft)] text-ink' : 'text-muted'
                }`}
              >
                {dd}
              </span>
              <span className={`h-1 w-1 rounded-full ${d.count && !today ? 'bg-accent' : 'bg-transparent'}`} />
            </div>
          );
        })}
      </div>
      <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
        <span className="font-semibold text-ink">{pluralize(total, 'activity', 'activities')}</span> in the last 7 days
      </p>
    </section>
  );
}

function ProgressCard({ o }) {
  const reviewedPct = o.totalFlashcards ? Math.round((o.reviewedFlashcards / o.totalFlashcards) * 100) : 0;
  const tone = scoreTone(o.averageScore);
  return (
    <section className="card animate-fade-up p-5" style={{ animationDelay: '0.25s' }}>
      <h2 className="section-title mb-4">Progress</h2>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col items-center rounded-xl bg-surface-2/70 p-3 text-center">
          <Ring value={reviewedPct} color="var(--ring-flashcards, var(--primary))">
            {reviewedPct}%
          </Ring>
          <p className="eyebrow mt-2.5">Flashcards</p>
          <p className="mt-0.5 text-xs text-muted">
            {o.reviewedFlashcards}/{o.totalFlashcards} reviewed
          </p>
        </div>
        <div className="flex flex-col items-center rounded-xl bg-surface-2/70 p-3 text-center">
          <Ring value={o.averageScore ?? 0} color={tone.color}>
            {o.averageScore === null ? '—' : `${o.averageScore}%`}
          </Ring>
          <p className="eyebrow mt-2.5">Quizzes</p>
          <p className="mt-0.5 text-xs text-muted">Average best score</p>
        </div>
      </div>
      <Link to="/flashcards" className="mt-3 flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm transition-colors hover:bg-surface-2">
        <Star size={16} className="text-[#CA8A04]" fill="currentColor" />
        <span className="text-muted">Starred cards</span>
        <span className="ml-auto font-semibold text-ink">{o.starredFlashcards}</span>
      </Link>
    </section>
  );
}

function ContinueLearning({ docs, quizzes }) {
  return (
    <section className="card animate-fade-up flex flex-col p-5" style={{ animationDelay: '0.15s' }}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="section-title">Continue learning</h2>
        <Link to="/documents" className="text-xs font-semibold text-muted hover:text-ink">
          All documents
        </Link>
      </div>
      {docs.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Documents you open will appear here.</p>
      ) : (
        <ul className="-mx-1.5 space-y-1">
          {docs.map((d) => (
            <li key={d._id}>
              <Link to={`/documents/${d._id}`} className="group flex items-center gap-3 rounded-xl px-1.5 py-2 transition-colors hover:bg-surface-2">
                <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: d.folder?.color || 'var(--line-strong)' }} />
                <FileTypeBadge type={d.fileType} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{d.title}</p>
                  <p className="truncate text-xs text-subtle">
                    {d.status === 'processing' ? (
                      <span className="inline-flex items-center gap-1 text-accent">
                        <Spinner size={11} /> Processing
                      </span>
                    ) : d.status === 'failed' ? (
                      <span className="text-danger">Processing failed</span>
                    ) : (
                      <>
                        {d.pageCount ? `${pluralize(d.pageCount, d.pageLabel.toLowerCase())} · ` : ''}
                        {d.folder ? `${d.folder.name} · ` : ''}opened {timeAgo(d.lastAccessed)}
                      </>
                    )}
                  </p>
                </div>
                <ChevronRight size={16} className="shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="eyebrow">Up next</h3>
          <Link to="/quizzes" className="text-xs font-semibold text-muted hover:text-ink">
            All quizzes
          </Link>
        </div>
        {quizzes.length === 0 ? (
          <p className="py-3 text-sm text-muted">No pending quizzes — you’re all caught up.</p>
        ) : (
          <ul className="space-y-2">
            {quizzes.map((q) => (
              <li key={q._id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5" style={q.folderColor ? { borderLeft: `3px solid ${q.folderColor}` } : undefined}>
                <ListChecks size={17} className="shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{q.title}</p>
                  <p className="truncate text-xs text-subtle">
                    {pluralize(q.totalQuestions, 'question')}
                    {q.documentTitle && ` · ${q.documentTitle}`}
                  </p>
                </div>
                <Link to={`/quizzes/${q._id}`} className="btn btn-primary btn-sm shrink-0">
                  <Play size={12} fill="currentColor" /> {q.attempted ? 'Retry' : 'Start'}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function RecentActivity({ items, onUpload }) {
  return (
    <section className="card animate-fade-up p-5" style={{ animationDelay: '0.1s' }}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="section-title">Recent activity</h2>
        {items.length > 0 && <span className="chip chip-soft">{items.length} latest</span>}
      </div>
      {items.length === 0 ? (
        <EmptyState
          compact
          icon={<Inbox size={26} />}
          title="Nothing here yet"
          message="Upload your first document and your study activity will show up here."
          action={
            <button className="btn btn-primary" onClick={onUpload}>
              <Upload size={16} /> Upload a document
            </button>
          }
        />
      ) : (
        <ul className="-mx-1.5">
          {items.map((a) => {
            const meta = ACTIVITY_META[a.type] || ACTIVITY_META.document_uploaded;
            const Icon = meta.icon;
            return (
              <li key={a._id}>
                <Link to={activityLink(a)} className="group flex items-center gap-3 rounded-xl px-1.5 py-2 transition-colors hover:bg-surface-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${meta.color} 14%, transparent)`, color: meta.color }}>
                    <Icon size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{a.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-subtle">
                      {a.folderColor && <span className="h-1.5 w-1.5 rounded-full" style={{ background: a.folderColor }} />}
                      {meta.label} · {timeAgo(a.timestamp)}
                      {a.meta?.count > 1 && ` · ${a.meta.count}×`}
                    </p>
                  </div>
                  <ArrowRight size={15} className="shrink-0 text-subtle opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useFetch(() => progressService.dashboard(), []);

  if (error) return <ErrorState error={error} onRetry={reload} />;

  const o = data?.overview;
  const reviewedPct = o?.totalFlashcards ? Math.round((o.reviewedFlashcards / o.totalFlashcards) * 100) : 0;
  const today = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        <section className="animate-fade-up flex flex-col justify-center py-2 lg:col-span-5 lg:pr-6 xl:col-span-4">
          <p className="eyebrow">{today}</p>
          <h1 className="mt-2 font-display text-[30px] leading-[1.12] font-bold text-ink sm:text-[40px]">
            Hi, {user?.username}!
            <br />
            <span className="text-muted">What will you learn today?</span>
          </h1>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
            Your documents become summaries, flashcards, quizzes and a tutor that answers only from your notes.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => navigate('/documents?upload=1')}>
              <Upload size={16} /> Upload document
            </button>
            <button className="btn btn-soft" onClick={() => navigate('/quizzes?create=1')}>
              <Plus size={16} /> Create quiz
            </button>
          </div>
        </section>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-4 lg:col-span-7 xl:col-span-8">
          {loading && !data ? (
            [0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl sm:h-60" />)
          ) : (
            <>
              <StatCard
                to="/documents"
                art={DocumentsArt}
                label="Documents"
                value={o.totalDocuments}
                detail={o.processingDocuments ? `${o.processingDocuments} processing · ${pluralize(o.totalFolders, 'folder')}` : pluralize(o.totalFolders, 'folder')}
                delay={0.05}
                tone="mustard"
              />
              <StatCard
                to="/flashcards"
                art={FlashcardsArt}
                label="Flashcards"
                value={o.totalFlashcards}
                detail={`${pluralize(o.totalFlashcardSets, 'set')} · ${reviewedPct}% reviewed`}
                delay={0.1}
                tone="lavender"
              />
              <StatCard to="/quizzes" art={QuizArt} label="Quizzes" value={o.totalQuizzes} detail={`${o.completedQuizzes} completed`} delay={0.15} tone="lime" />
            </>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-5">
            <RecentActivity items={data.recentActivity.slice(0, 8)} onUpload={() => navigate('/documents?upload=1')} />
          </div>
          <div className="xl:col-span-4">
            <ContinueLearning docs={data.recentDocuments || []} quizzes={data.upNextQuizzes || []} />
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-2 xl:col-span-3 xl:grid-cols-1 xl:content-start">
            <WeekStrip days={data.weeklyActivity} streak={o.studyStreak} />
            <ProgressCard o={o} />
          </div>
        </div>
      )}
    </div>
  );
}
