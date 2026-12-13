import { Link } from 'react-router-dom';
import { CircleX, Clock, FolderInput, History, Layers, ListChecks, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import FileTypeBadge from '../common/FileTypeBadge';
import Menu from '../common/Menu';
import Spinner from '../common/Spinner';
import { formatBytes, pluralize, timeAgo, formatDateTime } from '../../utils/format';

const STAGE_LABEL = {
  queued: 'Queued…',
  extracting: 'Reading text…',
  'analyzing visuals': 'Understanding images…',
  embedding: 'Indexing for AI…',
};

export default function DocumentCard({ doc, onRename, onMove, onDelete, onReprocess, showFolder = false, style }) {
  const color = doc.folder?.color;
  const processing = doc.status === 'processing';
  const failed = doc.status === 'failed';

  return (
    <Link
      to={`/documents/${doc._id}`}
      className={`card card-hover group animate-fade-up flex flex-col p-5 ${color ? 'doc-tint' : ''}`}
      style={{ ...(color && { '--doc-color': color }), ...style }}
    >
      <div className="flex items-start gap-3.5">
        <FileTypeBadge type={doc.fileType} size={40} />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-display text-[15px] leading-snug font-bold text-ink">{doc.title}</h3>
          <p className="mt-1 text-xs font-semibold text-muted">
            {formatBytes(doc.fileSize)}
            {doc.pageCount > 0 && ` · ${pluralize(doc.pageCount, (doc.pageLabel || 'page').toLowerCase())}`}
          </p>
        </div>
        <Menu
          className="-mt-1 -mr-2 opacity-70 transition-opacity group-hover:opacity-100"
          items={[
            { label: 'Rename', icon: <Pencil size={16} />, onClick: () => onRename(doc) },
            { label: 'Move to folder', icon: <FolderInput size={16} />, onClick: () => onMove(doc) },
            failed && { label: 'Try again', icon: <RefreshCw size={16} />, onClick: () => onReprocess(doc) },
            { label: 'Delete', icon: <Trash2 size={16} />, onClick: () => onDelete(doc), danger: true },
          ]}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {showFolder && doc.folder && (
          <span className="chip" style={{ background: `color-mix(in srgb, ${doc.folder.color} 15%, transparent)`, color: doc.folder.color }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: doc.folder.color }} />
            {doc.folder.name}
          </span>
        )}
        {processing ? (
          <span className="chip chip-accent">
            <Spinner size={12} /> {STAGE_LABEL[doc.processingStage] || 'Processing…'}
          </span>
        ) : failed ? (
          <span className="chip" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' }} title={doc.processingError}>
            <CircleX size={12} /> Failed
          </span>
        ) : (
          <>
            <span className="chip chip-primary">
              <Layers size={12} /> {pluralize(doc.flashcardCount || 0, 'flashcard')}
            </span>
            <span className="chip chip-accent">
              <ListChecks size={12} /> {pluralize(doc.quizCount || 0, 'quiz', 'quizzes')}
            </span>
          </>
        )}
      </div>

      {failed && doc.processingError && <p className="mt-2 line-clamp-2 text-xs text-danger">{doc.processingError}</p>}

      <div className="mt-auto grid grid-cols-2 gap-2 border-t border-line pt-3.5 text-[11px] font-semibold text-subtle" style={{ marginTop: 16 }}>
        <span className="flex items-center gap-1.5" title={`Uploaded ${formatDateTime(doc.uploadDate)}`}>
          <Clock size={12} /> Uploaded {timeAgo(doc.uploadDate)}
        </span>
        <span className="flex items-center justify-end gap-1.5" title={`Last opened ${formatDateTime(doc.lastAccessed)}`}>
          <History size={12} /> Used {timeAgo(doc.lastAccessed)}
        </span>
      </div>
    </Link>
  );
}
