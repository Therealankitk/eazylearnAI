import { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, FolderInput, FolderOpen } from 'lucide-react';
import Modal from '../common/Modal';
import documentService from '../../services/documentService';

export default function MoveDocumentModal({ open, onClose, document, folders, onMoved }) {
  const [busyId, setBusyId] = useState(null);
  const current = document?.folderId || '';

  const move = async (folderId) => {
    if (folderId === current) return onClose();
    setBusyId(folderId || 'none');
    try {
      const updated = await documentService.update(document._id, { folderId: folderId || null });
      toast.success(folderId ? 'Moved to folder' : 'Removed from folder');
      onMoved?.(updated);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const options = [{ _id: '', name: 'No folder', color: null }, ...folders];

  return (
    <Modal open={open} onClose={onClose} size="sm" title="Move to folder" subtitle={document?.title} icon={<FolderInput size={22} />}>
      <div className="space-y-1.5 pb-2">
        {options.map((f) => (
          <button
            key={f._id || 'none'}
            onClick={() => move(f._id)}
            disabled={Boolean(busyId)}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-surface-2"
          >
            {f.color ? (
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${f.color} 18%, transparent)`, color: f.color }}>
                <FolderOpen size={18} />
              </span>
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-2 text-muted">
                <FolderOpen size={18} />
              </span>
            )}
            <span className="flex-1 text-sm font-bold text-ink">{f.name}</span>
            {current === f._id && <Check size={18} className="text-primary" />}
          </button>
        ))}
      </div>
    </Modal>
  );
}
