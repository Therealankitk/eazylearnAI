import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/common/Logo';
import ThemeToggle from '../../components/common/ThemeToggle';
import Spinner from '../../components/common/Spinner';
import AuthBackground, { AuthWalkersStrip } from '../../components/auth/AuthBackground';
import { passwordChecks, strengthOf, STRENGTH } from '../../utils/password';

function Field({ icon: Icon, label, type = 'text', value, onChange, autoComplete, placeholder, right, autoFocus, name }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <Icon size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle" />
        <input
          name={name}
          className="input glass-input py-3 pl-10"
          style={right ? { paddingRight: 46 } : undefined}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          autoFocus={autoFocus}
          required
        />
        {right && <div className="absolute top-1/2 right-1.5 -translate-y-1/2">{right}</div>}
      </div>
    </label>
  );
}

export default function AuthPage({ mode: initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => setMode(initialMode), [initialMode]);

  const switchMode = (m) => {
    if (m === mode) return;
    setMode(m);
    setError('');
    navigate(m === 'login' ? '/login' : '/register', { replace: true, state: location.state });
  };

  const isLogin = mode === 'login';
  const checks = passwordChecks(password);
  const strength = strengthOf(password);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isLogin) {
      if (!checks.every((c) => c.ok)) return setError('Your password needs at least 8 characters, a letter and a number.');
      if (password !== confirm) return setError('Passwords do not match.');
    }
    setBusy(true);
    try {
      const user = isLogin ? await login(identifier.trim(), password) : await register(username.trim(), email.trim(), password);
      toast.success(isLogin ? `Welcome back, ${user.username}` : `Welcome aboard, ${user.username}`);
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const eye = (
    <button type="button" className="icon-btn h-9 w-9" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
      {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
    </button>
  );

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-bg">
      <AuthBackground />

      <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
        <Logo size="md" />
        <ThemeToggle />
      </header>

      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pt-[4vh] pb-6 sm:items-center sm:pt-0 md:pb-[16vh]">
        <div className="w-full max-w-[420px]">
          {/* A little more solid than plain glass, so the figures walking behind it don't compete with the text. */}
          <div
            className="glass animate-pop-in rounded-[18px] p-7 sm:p-8"
            style={{ background: 'color-mix(in srgb, var(--surface) 82%, transparent)' }}
          >
            <p className="eyebrow">{isLogin ? 'Welcome back' : 'Get started'}</p>
            <h1 className="mt-1.5 font-display text-[28px] leading-tight font-bold text-ink">
              {isLogin ? "Let's keep learning" : 'Start learning smarter'}
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              {isLogin
                ? 'Sign in to continue to your study space.'
                : 'Create an account to turn your notes into summaries, flashcards and quizzes.'}
            </p>

            <div className="relative mt-6 grid grid-cols-2 rounded-xl border border-[var(--glass-border)] p-1" style={{ background: 'var(--glass-input)' }}>
              <span
                className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-surface shadow-sm transition-transform duration-500"
                style={{ transform: isLogin ? 'translateX(0)' : 'translateX(100%)', transitionTimingFunction: 'cubic-bezier(.34,1.3,.5,1)' }}
              />
              {['login', 'register'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={`relative z-10 rounded-lg py-2 text-sm font-semibold transition-colors ${mode === m ? 'text-ink' : 'text-muted hover:text-ink'}`}
                >
                  {m === 'login' ? 'Log in' : 'Register'}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="mt-6 space-y-4" key={mode}>
              {isLogin ? (
                <>
                  <Field icon={Mail} label="Email or username" value={identifier} onChange={setIdentifier} autoComplete="username" placeholder="you@example.com" autoFocus name="identifier" />
                  <Field icon={Lock} label="Password" type={showPw ? 'text' : 'password'} value={password} onChange={setPassword} autoComplete="current-password" placeholder="Enter your password" right={eye} name="password" />
                  <div className="-mt-1.5 flex justify-end">
                    <Link
                      to="/forgot-password"
                      state={{ email: identifier.includes('@') ? identifier.trim() : '' }}
                      className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <Field icon={UserRound} label="Username" value={username} onChange={setUsername} autoComplete="username" placeholder="Choose a username" autoFocus name="username" />
                  <Field icon={Mail} label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" name="email" />
                  <div>
                    <Field icon={Lock} label="Password" type={showPw ? 'text' : 'password'} value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" right={eye} name="new-password" />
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
                  <Field icon={KeyRound} label="Confirm password" type={showPw ? 'text' : 'password'} value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Repeat your password" name="confirm-password" />
                </>
              )}

              {error && (
                <div className="animate-fade-in rounded-lg px-3.5 py-2.5 text-sm font-semibold text-danger" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)' }} role="alert">
                  {error}
                </div>
              )}

              <button type="submit" className="btn btn-primary w-full py-3 text-[15px]" disabled={busy}>
                {busy && <Spinner size={17} />}
                {isLogin ? 'Log in' : 'Create account'}
                {!busy && <ArrowRight size={17} />}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-muted">
              {isLogin ? "Don't have an account? " : 'Already have an account? '}
              <Link
                to={isLogin ? '/register' : '/login'}
                onClick={(e) => {
                  e.preventDefault();
                  switchMode(isLogin ? 'register' : 'login');
                }}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {isLogin ? 'Create one' : 'Log in'}
              </Link>
            </p>
          </div>
        </div>
      </main>

      <AuthWalkersStrip />
    </div>
  );
}
