import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CloudUpload, FileUp, X } from 'lucide-react';
import Modal from '../common/Modal';
import Spinner from '../common/Spinner';
import ProgressBar from '../common/ProgressBar';
import FileTypeBadge from '../common/FileTypeBadge';
import documentService from '../../services/documentService';
import { ACCEPTED_EXTENSIONS, MAX_FILE_SIZE_MB } from '../../utils/constants';
import { formatBytes, titleFromFile } from '../../utils/format';
import { useAiUsage } from '../../context/AiUsageContext';
import AiCreditsNotice from '../ai/AiCreditsNotice';

const extOf = (name) => (name.match(/\.[^.]+$/)?.[0] || '').toLowerCase();
const typeOf = (name) => ({ '.md': 'txt', '.jpg': 'image', '.jpeg': 'image', '.png': 'image', '.webp': 'image' })[extOf(name)] || extOf(name).slice(1);

export default function UploadModal({ open, onClose, folders = [], defaultFolderId = '', onUploaded }) {
  const ai = useAiUsage();
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [titleEdited, setTitleEdited] = useState(false);
  const [folderId, setFolderId] = useState(defaultFolderId);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setFile(null);
      setTitle('');
      setTitleEdited(false);
      setFolderId(defaultFolderId || '');
      setProgress(0);
      setError('');
    }
  }, [open, defaultFolderId]);

  const pick = (f) => {
    if (!f) return;
    setError('');
    if (!ACCEPTED_EXTENSIONS.includes(extOf(f.name))) {
      setError('Unsupported file. Upload a PDF, Word (.docx), PowerPoint (.pptx) or text file, or a photo (JPG, PNG, WEBP).');
      return;
    }
    if (f.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setError(`This file is ${formatBytes(f.size)}. The limit is ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }
    if (f.size === 0) {
      setError('This file is empty.');
      return;
    }
    setFile(f);
    if (!titleEdited || !title.trim()) {
      setTitle(titleFromFile(f.name));
      setTitleEdited(false);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files?.[0]);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return setError('Choose a file to upload.');
    if (!title.trim()) return setError('Give your document a title.');
    setBusy(true);
    setError('');
    try {
      const res = await documentService.upload({ file, title: title.trim(), folderId }, setProgress);
      toast.success('Uploaded! We’re analysing it now.');
      onUploaded?.(res.data);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      title="Upload a document"
      subtitle="PDF, Word, PowerPoint or a photo of your notes — text, images and diagrams are all understood."
      icon={<FileUp size={22} />}
      footer={
        <>
          <button className="btn btn-soft" onClick={onClose} disabled={busy} type="button">
            Cancel
          </button>
          <button className="btn btn-primary" form="upload-form" type="submit" disabled={busy || !file || !ai.canCreate}>
            {busy && <Spinner size={16} />}
            {busy ? `Uploading ${progress}%` : 'Upload'}
          </button>
        </>
      }
    >
      <form id="upload-form" onSubmit={submit} className="space-y-5">
        <AiCreditsNotice />
        {!file ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all ${
              dragging ? 'scale-[1.01] border-primary bg-[var(--primary-soft)]' : 'border-line-strong hover:border-primary hover:bg-surface-2/60'
            }`}
          >
            <div className={`mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary transition-transform ${dragging ? 'scale-110 -rotate-6' : ''}`}>
              <CloudUpload size={30} />
            </div>
            <p className="font-display text-base font-bold text-ink">{dragging ? 'Drop it here!' : 'Drag & drop your file here'}</p>
            <p className="mt-1 text-sm text-muted">
              or <span className="font-bold text-primary">browse</span> from your device
            </p>
            <p className="mt-3 text-xs font-semibold text-subtle">PDF · DOCX · PPTX · TXT · JPG · PNG — up to {MAX_FILE_SIZE_MB} MB</p>
            <input
              ref={inputRef}
              type="file"
              hidden
              accept={ACCEPTED_EXTENSIONS.join(',')}
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        ) : (
          <div className="flex items-center gap-4 rounded-2xl bg-surface-2/70 p-4">
            <FileTypeBadge type={typeOf(file.name)} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink">{file.name}</p>
              <p className="text-xs font-semibold text-muted">{formatBytes(file.size)}</p>
              {busy && <ProgressBar value={progress} className="mt-2" height={6} />}
            </div>
            {!busy && (
              <button type="button" className="icon-btn" onClick={() => setFile(null)} aria-label="Remove file">
                <X size={18} />
              </button>
            )}
          </div>
        )}

        <div>
          <label className="label" htmlFor="doc-title">
            Document title
          </label>
          <input
            id="doc-title"
            className="input"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleEdited(true);
            }}
            placeholder="Filled in from the file name — edit as you like"
            maxLength={150}
          />
        </div>

        {folders.length > 0 && (
          <div>
            <label className="label" htmlFor="doc-folder">
              Folder
            </label>
            <select id="doc-folder" className="input" value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              <option value="">No folder</option>
              {folders.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && (
          <p className="animate-fade-in rounded-2xl px-4 py-3 text-sm font-semibold text-danger" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)' }}>
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
