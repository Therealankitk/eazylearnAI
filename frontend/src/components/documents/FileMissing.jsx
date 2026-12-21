import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileWarning, Upload } from 'lucide-react';
import Spinner from '../common/Spinner';
import documentService from '../../services/documentService';
import { MAX_FILE_SIZE_MB } from '../../utils/constants';

const ACCEPT = { pdf: '.pdf', docx: '.docx', pptx: '.pptx', doc: '.doc', ppt: '.ppt', txt: '.txt,.md', image: '.jpg,.jpeg,.png,.webp' };

/**
 * Shown when a document's original file is no longer in storage (removed to free
 * space, or never moved over). The user re-uploads the same file; chat,
 * flashcards and quizzes are kept.
 */
export default function FileMissing({ doc, reason, onReuploaded }) {
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);
  const removedForSpace = (reason || doc.fileRemovedReason) === 'storage-cleanup';

  const upload = async (file) => {
    if (!file) return;
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      toast.error(`This file is too large. The limit is ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }
    setProgress(0);
    try {
      const { data } = await documentService.reupload(doc._id, file, setProgress);
      toast.success('File re-uploaded');
      onReuploaded?.(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="card mx-auto flex max-w-lg flex-col items-center gap-3 p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
        <FileWarning size={26} />
      </div>
      <h3 className="font-display text-lg font-bold">Please re-upload this document</h3>
      <p className="text-sm text-muted">
        {removedForSpace
          ? 'Its original file was removed to free up storage space because it hadn’t been opened for a while.'
          : 'We couldn’t find its original file in storage.'}{' '}
        Upload <span className="font-bold text-ink">{doc.fileName}</span> again to view it here.
      </p>
      {doc.status === 'ready' && (
        <p className="text-xs text-subtle">Your chat, flashcards and quizzes for this document are still here.</p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT[doc.fileType] || ''}
        className="hidden"
        onChange={(e) => upload(e.target.files?.[0])}
      />
      <button className="btn btn-primary mt-2" onClick={() => inputRef.current?.click()} disabled={progress !== null}>
        {progress !== null ? (
          <>
            <Spinner size={16} /> Uploading… {progress}%
          </>
        ) : (
          <>
            <Upload size={16} /> Re-upload file
          </>
        )}
      </button>
    </div>
  );
}
