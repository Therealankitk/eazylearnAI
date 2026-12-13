import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, BookOpen, CircleX, FolderInput, Layers, ListChecks, MessagesSquare, Pencil, RefreshCw, Trash2, WandSparkles } from 'lucide-react';
import documentService from '../../services/documentService';
import folderService from '../../services/folderService';
import { PageLoader } from '../../components/common/Spinner';
import Spinner from '../../components/common/Spinner';
import ErrorState from '../../components/common/ErrorState';
import Menu from '../../components/common/Menu';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import FileTypeBadge from '../../components/common/FileTypeBadge';
import MoveDocumentModal from '../../components/documents/MoveDocumentModal';
import RenameModal from '../../components/documents/RenameModal';
import ContentTab from '../../components/documents/tabs/ContentTab';
import FileMissing from '../../components/documents/FileMissing';
import ChatTab from '../../components/documents/tabs/ChatTab';
import AIActionsTab from '../../components/documents/tabs/AIActionsTab';
import FlashcardsTab from '../../components/documents/tabs/FlashcardsTab';
import QuizzesTab from '../../components/documents/tabs/QuizzesTab';
import AiCreditsNotice from '../../components/ai/AiCreditsNotice';
import { formatBytes, pluralize, timeAgo } from '../../utils/format';

const TABS = [
  { id: 'content', label: 'Content', icon: BookOpen },
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'ai', label: 'AI Actions', icon: WandSparkles },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'quizzes', label: 'Quizzes', icon: ListChecks },
];

const STAGES = [
  { id: 'extracting', label: 'Reading the text' },
  { id: 'analyzing visuals', label: 'Understanding images & diagrams' },
  { id: 'embedding', label: 'Building the AI index' },
];

function ProcessingPanel({ doc, onRetry, onDocChange }) {
  // A failed document whose file is gone can only be retried with a re-upload.
  if (doc.status === 'failed' && doc.fileRemoved) return <FileMissing doc={doc} onReuploaded={onDocChange} />;
  if (doc.status === 'failed') {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-danger" style={{ background: 'color-mix(in srgb, var(--danger) 14%, transparent)' }}>
          <CircleX size={26} />
        </div>
        <h3 className="font-display text-lg font-bold">We couldn’t process this document</h3>
        <p className="mt-2 text-sm text-muted">{doc.processingError || 'Something went wrong while reading the file.'}</p>
        <button className="btn btn-primary mt-5" onClick={onRetry}>
          <RefreshCw size={16} /> Try again
        </button>
      </div>
    );
  }
  const current = STAGES.findIndex((s) => s.id === doc.processingStage);
  return (
    <div className="card mx-auto max-w-lg p-8">
      <div className="flex items-center gap-3">
        <Spinner size={22} className="text-primary" />
        <h3 className="font-display text-lg font-bold">Analysing your document…</h3>
      </div>
      <p className="mt-2 text-sm text-muted">This usually takes a few seconds to a minute. AI features unlock once it’s ready.</p>
      <ol className="mt-5 space-y-3">
        {STAGES.map((s, i) => {
          const done = current > i;
          const active = current === i;
          return (
            <li key={s.id} className={`flex items-center gap-3 text-sm font-bold ${done ? 'text-success' : active ? 'text-ink' : 'text-subtle'}`}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${done ? 'bg-success text-white' : active ? 'bg-primary text-on-primary' : 'bg-surface-2'}`}>
                {done ? '✓' : active ? <Spinner size={12} /> : i + 1}
              </span>
              {s.label}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function DocumentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'content';

  const [doc, setDoc] = useState(null);
  const [error, setError] = useState(null);
  const [folders, setFolders] = useState([]);
  const [moveOpen, setMoveOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setDoc(await documentService.get(id));
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [id]);

  useEffect(() => {
    setDoc(null);
    load();
  }, [load]);

  useEffect(() => {
    if (doc?.status !== 'processing') return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [doc?.status, load]);

  const setTab = (t) => setParams(t === 'content' ? {} : { tab: t }, { replace: true });

  // Keeps flashcard/quiz badges in the header in sync with tab actions.
  const refreshCounts = useCallback(() => documentService.get(id).then(setDoc).catch(() => {}), [id]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!doc) return <PageLoader label="Opening document…" />;

  const color = doc.folder?.color;
  const ready = doc.status === 'ready';

  const retry = async () => {
    try {
      setDoc(await documentService.reprocess(doc._id));
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div style={color ? { '--doc-color': color } : undefined}>
      <div className="animate-fade-up mb-6">
        <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/documents'))} className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
          <ArrowLeft size={16} /> Back
        </button>
        <div className="flex items-start gap-4">
          <FileTypeBadge type={doc.fileType} size={48} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl leading-tight font-bold text-ink sm:text-3xl">{doc.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted">
              {doc.folder && (
                <Link
                  to={`/documents?folder=${doc.folder._id}`}
                  className="chip"
                  style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
                  {doc.folder.name}
                </Link>
              )}
              <span className="chip chip-soft">{formatBytes(doc.fileSize)}</span>
              {doc.pageCount > 0 && <span className="chip chip-soft">{pluralize(doc.pageCount, doc.pageLabel.toLowerCase())}</span>}
              {doc.visualCount > 0 && <span className="chip chip-soft">{pluralize(doc.visualCount, 'visual')} understood</span>}
              <span className="chip chip-soft">Uploaded {timeAgo(doc.uploadDate)}</span>
            </div>
          </div>
          <Menu
            items={[
              { label: 'Rename', icon: <Pencil size={16} />, onClick: () => setRenameOpen(true) },
              {
                label: 'Move to folder',
                icon: <FolderInput size={16} />,
                onClick: () => folderService.list().then((f) => {
                  setFolders(f);
                  setMoveOpen(true);
                }),
              },
              { label: 'Delete document', icon: <Trash2 size={16} />, onClick: () => setConfirmOpen(true), danger: true },
            ]}
          />
        </div>
      </div>

      <div className="animate-fade-up sticky top-[var(--sticky-top)] z-20 mb-6 flex justify-center" style={{ animationDelay: '0.05s' }}>
        <nav
          className={`scrollbar-thin flex max-w-full gap-1 overflow-x-auto rounded-full border bg-surface/80 p-1.5 shadow-md backdrop-blur-xl ${color ? 'doc-tint' : 'border-line'}`}
          aria-label="Document sections"
        >
          {TABS.map(({ id: tid, label, icon: Icon }) => {
            const active = tab === tid;
            const count = tid === 'flashcards' ? doc.flashcardSetCount : tid === 'quizzes' ? doc.quizCount : null;
            return (
              <button
                key={tid}
                onClick={() => setTab(tid)}
                className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition-all ${
                  active ? 'bg-primary text-on-primary shadow-md' : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={16} />
                <span className="hidden sm:inline">{label}</span>
                {count > 0 && (
                  <span className={`rounded-full px-1.5 text-[10px] ${active ? 'bg-on-primary/20' : 'bg-surface-2'}`}>{count}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {tab !== 'content' && ready && <AiCreditsNotice className="mb-4" />}

      <div key={tab} className="animate-fade-up">
        {tab === 'content' ? (
          <ContentTab doc={doc} onDocChange={setDoc} />
        ) : !ready ? (
          <ProcessingPanel doc={doc} onRetry={retry} onDocChange={setDoc} />
        ) : tab === 'chat' ? (
          <ChatTab doc={doc} />
        ) : tab === 'ai' ? (
          <AIActionsTab doc={doc} onSummaryChange={(summary) => setDoc((d) => ({ ...d, summary }))} />
        ) : tab === 'flashcards' ? (
          <FlashcardsTab doc={doc} onChange={refreshCounts} />
        ) : (
          <QuizzesTab doc={doc} onChange={refreshCounts} />
        )}
      </div>

      <MoveDocumentModal open={moveOpen} document={doc} folders={folders} onClose={() => setMoveOpen(false)} onMoved={setDoc} />
      <RenameModal open={renameOpen} document={doc} onClose={() => setRenameOpen(false)} onRenamed={setDoc} />
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete document?"
        message={`“${doc.title}” and all of its flashcards, quizzes and chat history will be permanently deleted.`}
        onConfirm={async () => {
          try {
            await documentService.remove(doc._id);
            toast.success('Document deleted');
            navigate('/documents', { replace: true });
          } catch (err) {
            toast.error(err.message);
            throw err;
          }
        }}
      />
    </div>
  );
}
