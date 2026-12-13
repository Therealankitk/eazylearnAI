import { useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowRight, BookOpen, Copy, Info, Lightbulb, RefreshCw, ScrollText, Sparkles } from 'lucide-react';
import aiService from '../../../services/aiService';
import Modal from '../../common/Modal';
import Markdown from '../../common/Markdown';
import Spinner from '../../common/Spinner';
import { timeAgo } from '../../../utils/format';
import { useAiUsage } from '../../../context/AiUsageContext';

function Thinking({ label }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-14 text-center">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-2xl bg-[var(--primary-soft)]" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl text-white" style={{ background: 'linear-gradient(135deg, var(--accent), var(--primary))' }}>
          <Sparkles size={28} />
        </div>
      </div>
      <p className="font-display font-bold text-ink">{label}</p>
      <p className="max-w-xs text-sm text-muted">Reading through your document. This can take a few seconds.</p>
    </div>
  );
}

export default function AIActionsTab({ doc, onSummaryChange }) {
  const ai = useAiUsage();
  const tint = doc.folder?.color ? 'doc-tint' : '';

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summary, setSummary] = useState(doc.summary ? { summary: doc.summary, generatedAt: doc.summaryGeneratedAt } : null);
  const [summaryBusy, setSummaryBusy] = useState(false);

  const [concept, setConcept] = useState('');
  const [explainOpen, setExplainOpen] = useState(false);
  const [explanation, setExplanation] = useState(null);
  const [explainBusy, setExplainBusy] = useState(false);
  const [history, setHistory] = useState([]);

  const runSummary = async (regenerate = false) => {
    setSummaryOpen(true);
    if (summary && !regenerate) return;
    setSummaryBusy(true);
    try {
      const data = await aiService.summary(doc._id, regenerate);
      setSummary(data);
      onSummaryChange?.(data.summary);
    } catch (err) {
      toast.error(err.message);
      if (!summary) setSummaryOpen(false);
    } finally {
      setSummaryBusy(false);
    }
  };

  const runExplain = async (topic = concept) => {
    const c = topic.trim();
    if (c.length < 2) return;
    setConcept(c);
    setExplanation(null);
    setExplainOpen(true);
    setExplainBusy(true);
    try {
      const data = await aiService.explain(doc._id, c);
      setExplanation(data);
      setHistory((h) => [c, ...h.filter((x) => x.toLowerCase() !== c.toLowerCase())].slice(0, 6));
    } catch (err) {
      toast.error(err.message);
      setExplainOpen(false);
    } finally {
      setExplainBusy(false);
    }
  };

  const copy = (text) => navigator.clipboard.writeText(text).then(() => toast.success('Copied to clipboard'));

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <section className={`card card-hover flex flex-col overflow-hidden p-7 ${tint}`}>
        <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-25 blur-3xl" style={{ background: '#0EA5E9' }} />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg" style={{ background: 'linear-gradient(135deg,#0EA5E9,#6366F1)' }}>
          <ScrollText size={26} />
        </div>
        <h2 className="mt-5 font-display text-xl font-bold text-ink">Generate summary</h2>
        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">
          Get a clear, structured overview of the whole document — key concepts, important details and a quick recap for revision.
        </p>
        {summary?.generatedAt && <p className="mt-3 text-xs font-semibold text-subtle">Last generated {timeAgo(summary.generatedAt)}</p>}
        <button className="btn btn-primary mt-5 self-start" onClick={() => runSummary(false)} disabled={!summary && !ai.canCreate}>
          {summary ? <BookOpen size={17} /> : <Sparkles size={17} />}
          {summary ? 'View summary' : 'Generate summary'}
        </button>
      </section>

      <section className={`card card-hover flex flex-col overflow-hidden p-7 ${tint}`}>
        <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-25 blur-3xl" style={{ background: '#EAB308' }} />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg" style={{ background: 'linear-gradient(135deg,#EAB308,#F97316)' }}>
          <Lightbulb size={26} />
        </div>
        <h2 className="mt-5 font-display text-xl font-bold text-ink">Explain a concept</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Type any topic from your document and get a simple, step-by-step explanation based on what your material says.
        </p>
        <form
          className="mt-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            runExplain();
          }}
        >
          <input className="input" value={concept} onChange={(e) => setConcept(e.target.value)} placeholder="e.g. Laplace smoothing" maxLength={300} />
          <button className="btn btn-primary shrink-0" disabled={concept.trim().length < 2 || explainBusy || !ai.canChat}>
            Explain <ArrowRight size={16} />
          </button>
        </form>
        {history.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {history.map((h) => (
              <button key={h} className="chip chip-soft hover:text-ink" onClick={() => runExplain(h)}>
                {h}
              </button>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        size="lg"
        title="Document summary"
        subtitle={doc.title}
        icon={<ScrollText size={22} />}
        footer={
          summary &&
          !summaryBusy && (
            <>
              <button className="btn btn-soft" onClick={() => copy(summary.summary)}>
                <Copy size={16} /> Copy
              </button>
              <button className="btn btn-soft" onClick={() => runSummary(true)} disabled={!ai.canCreate}>
                <RefreshCw size={16} /> Regenerate
              </button>
              <button className="btn btn-primary" onClick={() => setSummaryOpen(false)}>
                Done
              </button>
            </>
          )
        }
      >
        {summaryBusy ? <Thinking label="Summarising your document…" /> : summary && <Markdown>{summary.summary}</Markdown>}
      </Modal>

      <Modal
        open={explainOpen}
        onClose={() => !explainBusy && setExplainOpen(false)}
        size="lg"
        title={concept}
        subtitle={`Explained from “${doc.title}”`}
        icon={<Lightbulb size={22} />}
        footer={
          explanation &&
          !explainBusy && (
            <>
              <button className="btn btn-soft" onClick={() => copy(explanation.explanation)}>
                <Copy size={16} /> Copy
              </button>
              <button className="btn btn-primary" onClick={() => setExplainOpen(false)}>
                Done
              </button>
            </>
          )
        }
      >
        {explainBusy ? (
          <Thinking label={`Explaining “${concept}”…`} />
        ) : (
          explanation && (
            <>
              {!explanation.grounded && (
                <div className="mb-4 flex items-start gap-2.5 rounded-2xl p-4 text-sm font-semibold" style={{ background: 'color-mix(in srgb, var(--warning) 13%, transparent)', color: 'var(--warning)' }}>
                  <Info size={18} className="mt-0.5 shrink-0" />
                  <span>This topic isn’t covered in your document, so EazyLearn won’t make anything up. Try a concept that appears in the material.</span>
                </div>
              )}
              <Markdown>{explanation.explanation}</Markdown>
            </>
          )
        )}
      </Modal>
      {summaryBusy && !summaryOpen && <Spinner />}
    </div>
  );
}
