import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Eye, EyeOff, KeyRound, Link2Off, Lock } from 'lucide-react';
import AuthShell, { AuthField, FormError } from '../../components/auth/AuthShell';
import Spinner from '../../components/common/Spinner';
import authService from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { passwordChecks, strengthOf, STRENGTH } from '../../utils/password';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState(token ? 'checking' : 'invalid'); // checking | ready | invalid
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) return;
    let alive = true;
    authService
      .checkResetToken(token)
      .then((valid) => alive && setStatus(valid ? 'ready' : 'invalid'))
      // If the check itself fails (network), let them try; the server checks again on submit.
      .catch(() => alive && setStatus('ready'));
    return () => {
      alive = false;
    };
  }, [token]);

  const checks = passwordChecks(password);
  const strength = strengthOf(password);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!checks.every((c) => c.ok)) return setError('Your password needs at least 8 characters, a letter and a number.');
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      const res = await authService.resetPassword(token, password);
      // Every session was ended on the server, including this browser's if it was logged in.
      if (isAuthenticated) await logout().catch(() => {});
      toast.success(res.message || 'Password changed. Log in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
      if (/invalid or has expired/i.test(err.message)) setStatus('invalid');
    } finally {
      setBusy(false);
    }
  };

  const eye = (
    <button type="button" className="icon-btn h-9 w-9" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
      {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
    </button>
  );

  if (status === 'checking') {
    return (
      <AuthShell>
        <div className="flex items-center justify-center gap-3 py-10 text-sm text-muted">
          <Spinner size={18} className="text-primary" /> Checking your link…
        </div>
      </AuthShell>
    );
  }

  if (status === 'invalid') {
    return (
      <AuthShell>
        <div className="animate-fade-in">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl text-danger" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)' }}>
            <Link2Off size={22} />
          </div>
          <h1 className="mt-4 font-display text-[28px] leading-tight font-bold text-ink">This link has expired</h1>
          <p className="mt-2 text-sm text-muted">
            Reset links work once, for 30 minutes, and only the newest one you asked for works. Ask for a new link and use it from the latest email.
          </p>
          <Link to="/forgot-password" className="btn btn-primary mt-6 w-full py-3 text-[15px]">
            Send me a new link
          </Link>
          <p className="mt-5 text-center text-sm">
            <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline">
              <ArrowLeft size={15} /> Back to log in
            </Link>
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <p className="eyebrow">Reset password</p>
      <h1 className="mt-1.5 font-display text-[28px] leading-tight font-bold text-ink">Choose a new password</h1>
      <p className="mt-1.5 text-sm text-muted">After this you’ll be signed out everywhere, then you can log in with the new password.</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <AuthField icon={Lock} label="New password" type={showPw ? 'text' : 'password'} value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" right={eye} autoFocus name="new-password" />
          {password && (
            <div className="animate-fade-in mt-2.5">
              <div className="flex gap-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="h-1 flex-1 rounded-full transition-colors duration-300" style={{ background: i < strength ? STRENGTH[strength].color : 'var(--line-strong)' }} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                <span style={{ color: STRENGTH[strength].color }}>{STRENGTH[strength].label}</span>
                {checks.map((c) => (
                  <span key={c.label} className={c.ok ? 'text-success' : 'text-subtle'}>
                    {c.ok ? '✓' : '○'} {c.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
        <AuthField icon={KeyRound} label="Confirm new password" type={showPw ? 'text' : 'password'} value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Repeat your new password" name="confirm-password" />
        <FormError>{error}</FormError>
        <button type="submit" className="btn btn-primary w-full py-3 text-[15px]" disabled={busy}>
          {busy && <Spinner size={17} />}
          Save new password
        </button>
      </form>
    </AuthShell>
  );
}
