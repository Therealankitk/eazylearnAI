import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, ListChecks, Search, Sparkles } from 'lucide-react';
import Modal from '../common/Modal';
import Spinner from '../common/Spinner';
import FileTypeBadge from '../common/FileTypeBadge';
import aiService from '../../services/aiService';
import documentService from '../../services/documentService';
import { DIFFICULTY, MAX_QUIZ_DOCUMENTS, MAX_QUIZ_QUESTIONS } from '../../utils/constants';
import { useAiUsage } from '../../context/AiUsageContext';
import AiCreditsNotice from '../ai/AiCreditsNotice';

const PRESETS = [5, 10, 15, 20, 30];
const LEVELS = ['easy', 'medium', 'hard'];

export default function CreateQuizModal({ open, onClose, document: fixedDoc, onCreated }) {
  const ai = useAiUsage();
  const pickMode = !fixedDoc;
  const [docs, setDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [count, setCount] = useState(10);
  // Any of easy/medium/hard, or ['mix'] for the usual blend of all three.
  const [difficulty, setDifficulty] = useState(['mix']);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setCount(10);
    setDifficulty(['mix']);
    setSearch('');
    setSelected([]);
    if (pickMode) {
      setDocsLoading(true);
      documentService
        .list()
        .then((d) => setDocs(d.filter((x) => x.status === 'ready')))
        .catch((err) => toast.error(err.message))
        .finally(() => setDocsLoading(false));
    }
  }, [open, pickMode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? docs.filter((d) => d.title.toLowerCase().includes(q) || d.folder?.name?.toLowerCase().includes(q)) : docs;
  }, [docs, search]);

  const toggle = (id) =>
    setSelected((s) => {
      if (s.includes(id)) return s.filter((x) => x !== id);
      if (s.length >= MAX_QUIZ_DOCUMENTS) {
        toast.error(`You can combine up to ${MAX_QUIZ_DOCUMENTS} documents`);
        return s;
      }
      return [...s, id];
    });

  const toggleLevel = (level) =>
    setDifficulty((d) => {
      if (level === 'mix') return ['mix'];
      const levels = d.filter((x) => x !== 'mix');
      const next = levels.includes(level) ? levels.filter((x) => x !== level) : LEVELS.filter((x) => x === level || levels.includes(x));
      return next.length ? next : ['mix'];
    });

  const documentIds = pickMode ? selected : [fixedDoc?._id];
  const valid = documentIds.length > 0 && count >= 1 && count <= MAX_QUIZ_QUESTIONS;

  const placeholder = pickMode
    ? selected.length > 1
      ? 'Mixed revision quiz'
      : docs.find((d) => d._id === selected[0])?.title
        ? `${docs.find((d) => d._id === selected[0]).title} — Quiz`
        : 'Give your quiz a name'
    : `${fixedDoc?.title} — Quiz`;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      const res = await aiService.generateQuiz({ documentIds, title: title.trim() || undefined, numQuestions: count, difficulty });
      toast.success(res.message || 'Quiz ready!');
      onCreated?.(res.data);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      size={pickMode ? 'lg' : 'md'}
      title="Generate a quiz"
      subtitle={pickMode ? `Pick up to ${MAX_QUIZ_DOCUMENTS} documents to mix into one quiz.` : `Multiple-choice questions from “${fixedDoc?.title}”.`}
      icon={<ListChecks size={22} />}
      footer={
        <>
          <button className="btn btn-soft" onClick={onClose} disabled={busy} type="button">
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="quiz-form" disabled={!valid || busy || !ai.canCreate}>
            {busy ? <Spinner size={16} /> : <Sparkles size={16} />}
            {busy ? 'Writing questions…' : 'Generate quiz'}
          </button>
        </>
      }
    >
      <form id="quiz-form" onSubmit={submit} className="space-y-5">
        <AiCreditsNotice />
        {pickMode && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label mb-0">Documents</span>
              <span className={`text-xs font-bold ${selected.length ? 'text-primary' : 'text-subtle'}`}>
                {selected.length}/{MAX_QUIZ_DOCUMENTS} selected
              </span>
            </div>
            <div className="relative mb-2">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle" />
              <input className="input py-2.5 pl-10" placeholder="Search documents…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="scrollbar-thin max-h-64 space-y-1.5 overflow-y-auto rounded-2xl border border-line p-1.5">
              {docsLoading ? (
                <div className="flex justify-center py-8">
                  <Spinner className="text-primary" />
                </div>
              ) : filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">{docs.length ? 'No matching documents' : 'No ready documents yet — upload one first.'}</p>
              ) : (
                filtered.map((d) => {
                  const on = selected.includes(d._id);
                  return (
                    <button
                      type="button"
                      key={d._id}
                      onClick={() => toggle(d._id)}
                      className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition-all ${on ? 'border-primary bg-[var(--primary-soft)]' : 'border-transparent hover:bg-surface-2'}`}
                    >
                      <FileTypeBadge type={d.fileType} size={26} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">{d.title}</p>
                        {d.folder && (
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: d.folder.color }} />
                            {d.folder.name}
                          </p>
                        )}
                      </div>
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${on ? 'border-primary bg-primary text-on-primary' : 'border-line-strong'}`}>
                        {on && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div>
          <label className="label" htmlFor="quiz-title">
            Quiz title
          </label>
          <input id="quiz-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} maxLength={150} />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0" id="quiz-difficulty">
              Difficulty
            </span>
            <span className="text-xs font-semibold text-subtle">Pick one or more, or Mix</span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="quiz-difficulty">
            {[...LEVELS, 'mix'].map((level) => {
              const on = difficulty.includes(level);
              const tone = DIFFICULTY[level];
              return (
                <button
                  type="button"
                  key={level}
                  onClick={() => toggleLevel(level)}
                  aria-pressed={on}
                  className={`chip px-3.5 py-1.5 ${on ? (tone ? '' : 'chip-primary') : 'chip-soft'}`}
                  style={on && tone ? { background: tone.soft, color: tone.color, boxShadow: `inset 0 0 0 1.5px ${tone.color}` } : undefined}
                >
                  {on && <Check size={13} strokeWidth={3} />}
                  {tone ? tone.label : 'Mix'}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="label mb-0" htmlFor="quiz-count">
              Number of questions
            </label>
            <input
              id="quiz-count"
              type="number"
              min={1}
              max={MAX_QUIZ_QUESTIONS}
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(MAX_QUIZ_QUESTIONS, Number(e.target.value) || 1)))}
              className="input w-20 py-1.5 text-center font-bold"
            />
          </div>
          <input
            type="range"
            min={1}
            max={MAX_QUIZ_QUESTIONS}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="w-full accent-[var(--primary)]"
            aria-label="Number of questions"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button type="button" key={p} onClick={() => setCount(p)} className={`chip px-3 py-1.5 ${count === p ? 'chip-primary' : 'chip-soft'}`}>
                {p}
              </button>
            ))}
          </div>
        </div>

        {busy && (
          <p className="animate-fade-in rounded-2xl bg-[var(--primary-soft)] px-4 py-3 text-sm font-semibold text-primary">
            Reading your material and writing {count} questions — this can take up to a minute for long documents.
          </p>
        )}
      </form>
    </Modal>
  );
}
