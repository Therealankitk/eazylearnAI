import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Send, MessageCircleHeart } from 'lucide-react';
import Modal from '../common/Modal';
import Spinner from '../common/Spinner';
import supportService from '../../services/supportService';

const MAX = 5000;

/** "Reach out to us" form. Name and email start from the account but can be changed. */
export default function ContactModal({ open, onClose, user }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(user?.username || '');
      setEmail(user?.email || '');
      setError('');
    }
  }, [open, user]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (message.trim().length < 10) return setError('Please write a little more (at least 10 characters).');
    setBusy(true);
    try {
      const res = await supportService.contact({ name: name.trim(), email: email.trim(), message: message.trim() });
      toast.success(res.message || 'Message sent');
      setMessage('');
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
      title="Reach out to us"
      subtitle="Questions, feedback or a problem? We read every message."
      icon={<MessageCircleHeart size={20} />}
      footer={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="contact-form" disabled={busy || !name.trim() || !email.trim() || !message.trim()}>
            {busy ? <Spinner size={16} /> : <Send size={16} />} Send message
          </button>
        </>
      }
    >
      <form id="contact-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="contact-name">
              Your name
            </label>
            <input id="contact-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required />
          </div>
          <div>
            <label className="label" htmlFor="contact-email">
              Email for our reply
            </label>
            <input id="contact-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" required />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="contact-message">
            Message
          </label>
          <textarea
            id="contact-message"
            className="input min-h-36 resize-y py-3 leading-relaxed"
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, MAX))}
            placeholder="Tell us what's on your mind…"
            data-autofocus
            required
          />
          <p className="mt-1 text-right text-xs text-subtle">
            {message.length}/{MAX}
          </p>
        </div>
        {error && (
          <div className="animate-fade-in rounded-lg px-3.5 py-2.5 text-sm font-semibold text-danger" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)' }} role="alert">
            {error}
          </div>
        )}
      </form>
    </Modal>
  );
}
