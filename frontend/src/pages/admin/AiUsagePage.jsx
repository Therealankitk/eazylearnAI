import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import aiService from '../../services/aiService';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import { PageLoader } from '../../components/common/Spinner';

const ZONES = {
  quiet: { label: 'Quiet', note: 'Everyone can go past their allowance.', color: 'var(--success)' },
  busy: { label: 'Busy', note: 'Users past their allowance wait for the reset.', color: 'var(--warning)' },
  reserve: { label: 'Reserve', note: 'Chat only: uploads, summaries, flashcards and quizzes are paused.', color: 'var(--danger)' },
};
const ACTION_NAMES = { chat: 'Chat', explain: 'Explain', summary: 'Summary', flashcards: 'Flashcards', quiz: 'Quiz', upload: 'Upload processing', reprocess: 'Re-processing', system: 'Other' };
const REASONS = { allowance: 'Allowance used up (busy app)', reserve: 'Paused by the reserve', 'day-over': 'Gemini out for the day' };
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function Bar({ value, max, color = 'var(--primary)', marks = [] }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="relative h-2.5 overflow-hidden rounded-full bg-surface-3">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      {marks.map((m) => (
        <span key={m} className="absolute top-0 h-full w-px bg-[var(--ink)] opacity-30" style={{ left: `${m}%` }} />
      ))}
    </div>
  );
}

function Table({ head, rows, empty = 'Nothing yet today.' }) {
  if (!rows.length) return <p className="py-3 text-sm text-muted">{empty}</p>;
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs font-bold tracking-wide text-subtle uppercase">
            {head.map((h, i) => (
              <th key={h} className={`py-2 pr-4 ${i ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-b border-line last:border-0">
              {row.map((cell, i) => (
                <td key={i} className={`py-2.5 pr-4 ${i ? 'text-right tabular-nums' : 'font-semibold text-ink'}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AiUsagePage() {
  const [days, setDays] = useState(7);
  const { data, error, loading, reload } = useFetch(() => aiService.adminUsage(days), [days]);

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error.status === 403 ? { message: 'Only admin accounts (ADMIN_EMAILS) can see AI usage.' } : error} onRetry={reload} />;

  const zone = ZONES[data.zone] || ZONES.quiet;
  const s = data.settings;
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="AI usage"
        subtitle={`Today (${data.day}, Pacific time) · resets at ${time(data.resetsAt)} your time`}
        actions={
          <>
            <select className="input w-auto py-2" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="History length">
              {[7, 14, 30].map((d) => (
                <option key={d} value={d}>
                  Last {d} days
                </option>
              ))}
            </select>
            <button className="btn btn-soft" onClick={() => reload()}>
              <RefreshCw size={16} /> Refresh
            </button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="section-title">Today’s shared pool</h3>
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ color: zone.color, background: `color-mix(in srgb, ${zone.color} 14%, transparent)` }}>
              {zone.label}
            </span>
          </div>
          <p className="mt-3 font-display text-4xl font-bold text-ink tabular-nums">
            {data.poolUsed} <span className="text-xl text-muted">/ {data.pool} AI requests</span>
          </p>
          <div className="mt-4">
            <Bar value={data.poolUsed} max={data.pool} color={zone.color} marks={[s.quietPercent, 100 - s.reservePercent]} />
            <div className="mt-1.5 flex justify-between text-xs text-subtle">
              <span>0</span>
              <span>busy from {Math.round((data.pool * s.quietPercent) / 100)} · reserve from {Math.round(data.pool - (data.pool * s.reservePercent) / 100)}</span>
              <span>{data.pool}</span>
            </div>
          </div>
          <p className="mt-3 text-sm text-muted">{zone.note}</p>
          {data.aiOutForToday && <p className="mt-2 text-sm font-semibold text-danger">Gemini reports every model out for today.</p>}
        </section>

        <section className="card p-6">
          <h3 className="section-title">Settings</h3>
          <dl className="mt-3 space-y-2 text-sm">
            {[
              ['Limits', s.enforced ? 'On' : 'Off (only recording)'],
              ['Credits per user per day', s.allowance],
              ['Busy from', `${s.quietPercent}% of the pool`],
              ['Reserve (chat only)', `last ${s.reservePercent}%`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-muted">{k}</dt>
                <dd className="font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-subtle">Change these with the AI_* settings on your host.</p>
        </section>

        <section className="card p-6 lg:col-span-3">
          <h3 className="section-title">Models today</h3>
          <div className="mt-3 space-y-3">
            {data.models.map((m) => (
              <div key={m.model}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-semibold text-ink">
                    {m.model}
                    <span className="ml-2 text-xs font-normal text-subtle">{m.kind === 'embed' ? 'search' : m.inPool ? 'in pool' : 'overflow, not in pool'}</span>
                  </span>
                  <span className="text-muted tabular-nums">
                    {m.calls}
                    {m.limit ? ` / ${m.limit}` : ''}
                  </span>
                </div>
                {m.limit && (
                  <div className="mt-1.5">
                    <Bar value={m.calls} max={m.limit} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="card p-6 lg:col-span-2">
          <h3 className="section-title">Top users today</h3>
          <Table
            head={['User', 'Credits', 'Biggest use']}
            rows={data.topUsers.map((u) => {
              const [act, n] = Object.entries(u.actions).sort((a, b) => b[1] - a[1])[0] || [];
              return [
                <span key="u">
                  {u.username}
                  <span className="block text-xs font-normal text-subtle">{u.email}</span>
                </span>,
                u.credits,
                act ? `${ACTION_NAMES[act] || act} (${n})` : '—',
              ];
            })}
          />
        </section>

        <section className="card p-6">
          <h3 className="section-title">By action today</h3>
          <Table head={['Action', 'Credits', 'Search']} rows={data.actions.map((a) => [ACTION_NAMES[a.action] || a.action, a.credits, a.embeds])} />
          <h3 className="section-title mt-5">Refused today</h3>
          <Table
            head={['Reason', 'Times']}
            rows={Object.entries(data.blocked).map(([k, v]) => [REASONS[k] || k, v])}
            empty="Nobody was refused today."
          />
        </section>

        <section className="card p-6 lg:col-span-3">
          <h3 className="section-title">Last {days} days</h3>
          <Table
            head={['Day (Pacific)', 'Credits', 'Pool requests', 'Search requests', 'Refused', 'Active users']}
            rows={data.history.map((d) => [d.day, d.credits, `${d.poolCalls} / ${data.pool}`, d.embeds, d.blocked, d.activeUsers])}
          />
        </section>
      </div>
    </div>
  );
}
