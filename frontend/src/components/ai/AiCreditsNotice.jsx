import { Hourglass, MessageCircle, Sparkles } from 'lucide-react';
import { useAiUsage } from '../../context/AiUsageContext';

const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'the daily reset');

/** Quiet unless it matters: appears from 80% of today's AI credits, or when AI actions are paused. */
export default function AiCreditsNotice({ className = '' }) {
  const ai = useAiUsage();
  if (!ai.loaded || !ai.showMeter) return null;

  const at = timeOf(ai.resetsAt);
  let Icon = Sparkles;
  let paused = true;
  let title;
  let text;
  if (!ai.canChat) {
    Icon = Hourglass;
    if (ai.reason === 'day-over') {
      title = 'AI is resting for today';
      text = `The app has used today's AI limit. It's back at ${at}. Everything you've already made is still here.`;
    } else {
      title = 'You’ve used today’s AI credits';
      text = `They refresh at ${at}. Your documents, flashcards, quizzes and chats are all still here.`;
    }
  } else if (!ai.canCreate) {
    Icon = MessageCircle;
    title = 'Chat only for the rest of today';
    text = `New uploads, summaries, flashcards and quizzes are paused until ${at} so chat stays available for everyone. You can still ask questions.`;
  } else {
    paused = false;
    if (ai.remaining === 0) {
      title = `You’ve used today’s ${ai.allowance} AI credits`;
      text = `You can keep going while the app is quiet. If it gets busy, AI pauses for you until ${at}.`;
    } else {
      title = `${ai.remaining} AI credit${ai.remaining === 1 ? '' : 's'} left today`;
      text = `They refresh at ${at}.`;
    }
  }
  const tone = paused ? 'var(--warning)' : 'var(--primary)';
  const pct = Math.min(100, Math.round(((ai.credits || 0) / (ai.allowance || 1)) * 100));

  return (
    <div
      role="status"
      className={`animate-fade-in flex items-start gap-3 rounded-2xl border px-4 py-3 ${className}`}
      style={{ background: `color-mix(in srgb, ${tone} 9%, transparent)`, borderColor: `color-mix(in srgb, ${tone} 22%, transparent)` }}
    >
      <Icon size={18} className="mt-0.5 shrink-0" style={{ color: tone }} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-sm text-muted">{text}</p>
        {!paused && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: tone }} />
          </div>
        )}
      </div>
    </div>
  );
}
