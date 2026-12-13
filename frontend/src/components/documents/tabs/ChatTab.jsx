import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { BookOpen, Copy, Info, Send, Sparkles, Trash2 } from 'lucide-react';
import aiService from '../../../services/aiService';
import Markdown from '../../common/Markdown';
import ConfirmDialog from '../../common/ConfirmDialog';
import { PageLoader } from '../../common/Spinner';
import { useAuth } from '../../../context/AuthContext';
import { useAiUsage } from '../../../context/AiUsageContext';

const SUGGESTIONS = [
  'Summarise the key ideas in simple words',
  'What are the most important definitions?',
  'Explain the diagrams or tables in this document',
  'What should I focus on for an exam?',
];

const sourceLabel = (s, pageLabel) => {
  if (!s.pageNumber) return s.kind === 'visual' ? 'Figure' : 'Document';
  return `${s.kind === 'visual' ? 'Figure · ' : ''}${pageLabel} ${s.pageNumber}`;
};

function Message({ m, pageLabel, initial }) {
  const isUser = m.role === 'user';
  const uniqueSources = [...new Map((m.sources || []).map((s) => [sourceLabel(s, pageLabel), s])).keys()];

  if (isUser) {
    return (
      <div className="animate-fade-up flex justify-end gap-2.5">
        <div className="max-w-[85%] rounded-2xl rounded-br-lg bg-primary px-4 py-3 text-[15px] font-semibold whitespace-pre-wrap text-on-primary shadow-md sm:max-w-[75%]">
          {m.content}
        </div>
        <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-surface-2 font-display text-sm font-bold text-ink sm:flex">{initial}</div>
      </div>
    );
  }

  return (
    <div className="group animate-fade-up flex gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white shadow-md" style={{ background: 'linear-gradient(135deg, var(--accent), var(--primary))' }}>
        <Sparkles size={17} />
      </div>
      <div className="min-w-0 max-w-[92%] sm:max-w-[80%]">
        <div className="rounded-2xl rounded-tl-lg border border-line bg-surface px-5 py-4 shadow-sm">
          {m.grounded === false && (
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-warning">
              <Info size={14} /> Not found in your material
            </p>
          )}
          <Markdown>{m.content}</Markdown>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1">
          {uniqueSources.length > 0 && (
            <>
              <span className="flex items-center gap-1 text-[11px] font-bold text-subtle">
                <BookOpen size={12} /> Sources:
              </span>
              {uniqueSources.map((label) => (
                <span key={label} className="chip chip-soft py-0.5">
                  {label}
                </span>
              ))}
            </>
          )}
          <button
            className="ml-auto flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-bold text-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink"
            onClick={() => navigator.clipboard.writeText(m.content).then(() => toast.success('Copied'))}
          >
            <Copy size={12} /> Copy
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ChatTab({ doc }) {
  const ai = useAiUsage();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const tint = doc.folder?.color ? 'doc-tint' : '';
  const initial = (user?.username || '?')[0].toUpperCase();

  useEffect(() => {
    aiService
      .chatHistory(doc._id)
      .then(setMessages)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [doc._id]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const send = async (text = input) => {
    const question = text.trim();
    if (!question || sending || !ai.canChat) return;
    setInput('');
    const temp = { _id: `tmp-${Date.now()}`, role: 'user', content: question };
    setMessages((m) => [...m, temp]);
    setSending(true);
    try {
      const { userMessage, assistantMessage } = await aiService.chat(doc._id, question);
      setMessages((m) => [...m.filter((x) => x._id !== temp._id), userMessage, assistantMessage]);
    } catch (err) {
      toast.error(err.message);
      setMessages((m) => m.filter((x) => x._id !== temp._id));
      setInput(question);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const clear = async () => {
    try {
      await aiService.clearChat(doc._id);
      setMessages([]);
      toast.success('Conversation cleared');
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  };

  return (
    <div className={`card flex h-[calc(100dvh-400px)] min-h-[460px] flex-col overflow-hidden ${tint}`}>
      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md" style={{ background: 'linear-gradient(135deg, var(--accent), var(--primary))' }}>
          <Sparkles size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-bold text-ink">EazyLearn Tutor</p>
          <p className="truncate text-xs font-semibold text-muted">Answers only from “{doc.title}”, with sources</p>
        </div>
        {messages.length > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>
            <Trash2 size={15} /> <span className="hidden sm:inline">Clear</span>
          </button>
        )}
      </div>

      <div ref={listRef} className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-6">
        {loading ? (
          <PageLoader label="Loading conversation…" />
        ) : messages.length === 0 ? (
          <div className="animate-fade-up mx-auto flex max-w-lg flex-col items-center pt-6 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-lg" style={{ background: 'linear-gradient(135deg, var(--accent), var(--primary))' }}>
              <Sparkles size={28} />
            </div>
            <h3 className="font-display text-xl font-bold">Ask anything about this document</h3>
            <p className="mt-1.5 text-sm text-muted">I read every page — including images and diagrams — and only answer from your material, citing where I found it.</p>
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} disabled={!ai.canChat} className="rounded-2xl border border-line bg-surface-2/50 px-4 py-3 text-left text-sm font-semibold text-ink transition-all enabled:hover:-translate-y-0.5 enabled:hover:border-line-strong enabled:hover:bg-surface-2 disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => <Message key={m._id} m={m} pageLabel={doc.pageLabel} initial={initial} />)
        )}
        {sending && (
          <div className="animate-fade-in flex gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: 'linear-gradient(135deg, var(--accent), var(--primary))' }}>
              <Sparkles size={17} />
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-lg border border-line bg-surface px-5 py-4">
              {[0, 1, 2].map((i) => (
                <span key={i} className="typing-dot h-2 w-2 rounded-full bg-accent" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
              <span className="ml-2 text-xs font-semibold text-muted">Reading your document…</span>
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="border-t border-line p-3 sm:p-4"
      >
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface-2/60 p-2 transition-colors focus-within:border-primary">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Ask a question about your document…"
            maxLength={2000}
            className="max-h-40 flex-1 resize-none bg-transparent px-3 py-2 text-[15px] text-ink outline-none placeholder:text-subtle"
          />
          <button type="submit" className="btn btn-primary h-11 w-11 shrink-0 rounded-2xl p-0" disabled={!input.trim() || sending || !ai.canChat} aria-label="Send">
            <Send size={18} />
          </button>
        </div>
        <p className="mt-2 px-2 text-[11px] font-semibold text-subtle">Enter to send · Shift + Enter for a new line</p>
      </form>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear this conversation?"
        message="All messages in this chat will be deleted. Your document is not affected."
        confirmLabel="Clear chat"
        onConfirm={clear}
      />
    </div>
  );
}
