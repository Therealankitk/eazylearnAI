import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil } from 'lucide-react';
import Modal from '../common/Modal';
import Spinner from '../common/Spinner';
import documentService from '../../services/documentService';

export default function RenameModal({ open, onClose, document, onRenamed }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setTitle(document?.title || '');
  }, [open, document]);

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const updated = await documentService.update(document._id, { title: title.trim() });
      toast.success('Renamed');
      onRenamed?.(updated);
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
      size="sm"
      title="Rename document"
      icon={<Pencil size={20} />}
      footer={
        <>
          <button className="btn btn-soft" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="rename-form" disabled={busy || !title.trim()}>
            {busy && <Spinner size={16} />} Save
          </button>
        </>
      }
    >
      <form id="rename-form" onSubmit={submit}>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} />
      </form>
    </Modal>
  );
}
