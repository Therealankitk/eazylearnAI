import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Mail, MailCheck } from 'lucide-react';
import AuthShell, { AuthField, FormError } from '../../components/auth/AuthShell';
import Spinner from '../../components/common/Spinner';
import authService from '../../services/authService';

export default function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authService.forgotPassword(email.trim());
      setSentTo(email.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      {sentTo ? (
        <div className="animate-fade-in">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
            <MailCheck size={22} />
          </div>
          <h1 className="mt-4 font-display text-[28px] leading-tight font-bold text-ink">Check your inbox</h1>
          <p className="mt-2 text-sm text-muted">
            If an account uses <span className="font-semibold break-all text-ink">{sentTo}</span>, we’ve sent it a link to choose a new
            password. The link works for 30 minutes.
          </p>
          <p className="mt-3 text-sm text-muted">Nothing after a few minutes? Check your spam or junk folder, then try again.</p>
          <Link to="/login" className="btn btn-primary mt-6 w-full py-3 text-[15px]">
            Back to log in
          </Link>
          <button type="button" className="btn btn-soft mt-3 w-full" onClick={() => setSentTo('')}>
            Use a different email
          </button>
        </div>
      ) : (
        <>
          <p className="eyebrow">Forgot password</p>
          <h1 className="mt-1.5 font-display text-[28px] leading-tight font-bold text-ink">Reset your password</h1>
          <p className="mt-1.5 text-sm text-muted">Enter the email you signed up with and we’ll send you a link to choose a new password.</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <AuthField icon={Mail} label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" autoFocus name="email" />
            <FormError>{error}</FormError>
            <button type="submit" className="btn btn-primary w-full py-3 text-[15px]" disabled={busy || !email.trim()}>
              {busy && <Spinner size={17} />}
              Send reset link
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="mt-6 text-center text-sm">
            <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline">
              <ArrowLeft size={15} /> Back to log in
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
