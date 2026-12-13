import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, FolderPlus, Palette } from 'lucide-react';
import Modal from '../common/Modal';
import Spinner from '../common/Spinner';
import folderService from '../../services/folderService';
import { FOLDER_COLORS } from '../../utils/constants';

export default function FolderModal({ open, onClose, folder, onSaved }) {
  const editing = Boolean(folder);
  const [name, setName] = useState('');
  const [color, setColor] = useState(FOLDER_COLORS[0].value);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(folder?.name || '');
      setColor(folder?.color || FOLDER_COLORS[Math.floor(Math.random() * FOLDER_COLORS.length)].value);
    }
  }, [open, folder]);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const saved = editing
        ? await folderService.update(folder._id, { name: name.trim(), color })
        : await folderService.create({ name: name.trim(), color });
      toast.success(editing ? 'Folder updated' : 'Folder created');
      onSaved?.(saved);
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
      onClose={onClose}
      title={editing ? 'Edit folder' : 'New folder'}
      subtitle="Group documents by subject. The colour tags everything inside it."
      icon={editing ? <Palette size={22} /> : <FolderPlus size={22} />}
      footer={
        <>
          <button className="btn btn-soft" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="btn btn-primary" form="folder-form" type="submit" disabled={busy || !name.trim()}>
            {busy && <Spinner size={16} />}
            {editing ? 'Save changes' : 'Create folder'}
          </button>
        </>
      }
    >
      <form id="folder-form" onSubmit={submit} className="space-y-5">
        <div>
          <label className="label" htmlFor="folder-name">
            Folder name
          </label>
          <input id="folder-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Organic Chemistry" maxLength={60} />
        </div>
        <div>
          <span className="label">Colour</span>
          <div className="grid grid-cols-6 gap-2.5">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                className="relative aspect-square rounded-2xl transition-transform hover:scale-105"
                style={{ background: c.value, boxShadow: color === c.value ? `0 0 0 3px var(--surface), 0 0 0 5px ${c.value}` : 'none' }}
                aria-label={c.name}
                title={c.name}
              >
                {color === c.value && <Check size={18} className="absolute inset-0 m-auto text-white" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border-2 p-3" style={{ borderColor: color }}>
          <span className="h-3 w-3 rounded-full" style={{ background: color }} />
          <span className="text-sm font-bold text-ink">{name || 'Folder preview'}</span>
          <span className="ml-auto text-xs font-semibold text-muted">Documents get a matching border</span>
        </div>
      </form>
    </Modal>
  );
}
