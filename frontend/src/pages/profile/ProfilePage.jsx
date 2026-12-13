import { useState } from 'react';
import toast from 'react-hot-toast';
import { BarChart3, CalendarDays, ChevronRight, Eye, EyeOff, FileText, KeyRound, LogOut, Mail, MessageCircleHeart, MonitorSmartphone, Moon, Pencil, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import authService from '../../services/authService';
import useFetch from '../../hooks/useFetch';
import PageHeader from '../../components/common/PageHeader';
import Spinner from '../../components/common/Spinner';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import ContactModal from '../../components/profile/ContactModal';
import TermsModal from '../../components/profile/TermsModal';
import AiCreditsNotice from '../../components/ai/AiCreditsNotice';
import { useAiUsage } from '../../context/AiUsageContext';
import { Link } from 'react-router-dom';
import { formatDate } from '../../utils/format';
import { passwordChecks, strengthOf, STRENGTH } from '../../utils/password';

function PasswordInput({ id, label, value, onChange, autoComplete, show, onToggle }) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input id={id} className="input pr-12" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required />
        <button type="button" className="icon-btn absolute top-1/2 right-1.5 h-9 w-9 -translate-y-1/2" onClick={onToggle} aria-label={show ? 'Hide passwords' : 'Show passwords'}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { user, updateUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { data: profile, reload } = useFetch(() => authService.me(), []);

  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [savingProfile, setSavingProfile] = useState(false);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [contactOpen, setContactOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const ai = useAiUsage();

  const [logoutAllOpen, setLogoutAllOpen] = useState(false);

  const checks = passwordChecks(next);
  const strength = strengthOf(next);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await authService.updateProfile({ username: username.trim(), email: email.trim() });
      updateUser(res.data);
      toast.success('Profile updated');
      setEditing(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (!checks.every((c) => c.ok)) return setPwError('Your new password needs at least 8 characters, a letter and a number.');
    if (next !== confirm) return setPwError('New passwords do not match.');
    setSavingPw(true);
    try {
      const res = await authService.changePassword(current, next);
      toast.success(res.message || 'Password changed');
      setCurrent('');
      setNext('');
      setConfirm('');
      reload({ silent: true });
    } catch (err) {
      setPwError(err.message);
    } finally {
      setSavingPw(false);
    }
  };

  const initial = user.username.charAt(0).toUpperCase();

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Profile" subtitle="Your account details and security settings." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="card animate-fade-up overflow-hidden p-6 text-center">
            <div className="profile-banner pointer-events-none absolute inset-x-0 top-0 h-24" style={{ background: 'linear-gradient(135deg, var(--accent), var(--primary))', opacity: 0.18 }} />
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-2xl bg-primary font-display text-4xl font-bold text-on-primary shadow-lg">
              {initial}
            </div>
            <h2 className="relative mt-4 font-display text-xl font-bold text-ink">{user.username}</h2>
            <p className="relative text-sm font-semibold break-all text-muted">{user.email}</p>
            <div className="relative mt-5 space-y-2 text-left">
              <div className="flex items-center gap-3 rounded-2xl bg-surface-2/70 px-4 py-3 text-sm">
                <CalendarDays size={17} className="text-accent" />
                <span className="text-muted">Member since</span>
                <span className="ml-auto font-bold text-ink">{formatDate(user.createdAt, { month: 'short', year: 'numeric' })}</span>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-surface-2/70 px-4 py-3 text-sm">
                <MonitorSmartphone size={17} className="text-accent" />
                <span className="text-muted">Active sessions</span>
                <span className="ml-auto font-bold text-ink">{profile?.activeSessions ?? '—'}</span>
              </div>
            </div>
          </section>

          <section className="card animate-fade-up p-6" style={{ animationDelay: '0.05s' }}>
            <h3 className="section-title mb-3 text-base">Appearance</h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTheme(id)}
                  className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3 text-sm font-bold transition-all ${theme === id ? 'border-primary text-ink' : 'border-line text-muted hover:border-line-strong'}`}
                >
                  <span className="flex h-12 w-full items-center justify-center rounded-xl" style={{ background: id === 'light' ? '#FBF5E9' : '#07070F', color: id === 'light' ? '#24318A' : '#ECD9A4' }}>
                    <Icon size={20} />
                  </span>
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="card animate-fade-up p-6" style={{ animationDelay: '0.08s' }}>
            <div className="flex items-start gap-3">
              <div className="contact-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
                <MessageCircleHeart size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="section-title text-base">Need help?</h3>
                <p className="mt-0.5 text-sm text-muted">Questions, feedback or a bug to report? We’d love to hear from you.</p>
              </div>
            </div>
            <button className="btn btn-primary mt-4 w-full" onClick={() => setContactOpen(true)}>
              <Mail size={16} /> Reach out to us
            </button>
          </section>

          <AiCreditsNotice />

          {ai.isAdmin && (
            <section className="card animate-fade-up p-2" style={{ animationDelay: '0.09s' }}>
              <Link to="/admin/usage" className="btn btn-ghost w-full justify-between">
                <span className="flex items-center gap-2">
                  <BarChart3 size={17} /> AI usage (admin)
                </span>
                <ChevronRight size={16} className="text-subtle" />
              </Link>
            </section>
          )}

          <section className="card animate-fade-up p-2" style={{ animationDelay: '0.09s' }}>
            <button className="btn btn-ghost w-full justify-between" onClick={() => setTermsOpen(true)}>
              <span className="flex items-center gap-2">
                <FileText size={17} /> Terms &amp; Conditions
              </span>
              <ChevronRight size={16} className="text-subtle" />
            </button>
          </section>

          <section className="card animate-fade-up space-y-2 p-4" style={{ animationDelay: '0.1s' }}>
            <button className="btn btn-soft w-full justify-start" onClick={() => logout()}>
              <LogOut size={17} /> Log out
            </button>
            <button className="btn btn-ghost w-full justify-start text-danger hover:text-danger" onClick={() => setLogoutAllOpen(true)}>
              <ShieldCheck size={17} /> Log out of all devices
            </button>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card animate-fade-up p-6 sm:p-7" style={{ animationDelay: '0.05s' }}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="section-title">Account information</h3>
                <p className="text-sm text-muted">The name and email you sign in with.</p>
              </div>
              {!editing && (
                <button className="btn btn-soft btn-sm" onClick={() => setEditing(true)}>
                  <Pencil size={14} /> Edit
                </button>
              )}
            </div>
            {editing ? (
              <form onSubmit={saveProfile} className="animate-fade-in space-y-4">
                <div>
                  <label className="label" htmlFor="p-username">
                    Username
                  </label>
                  <input id="p-username" className="input" value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={30} required />
                </div>
                <div>
                  <label className="label" htmlFor="p-email">
                    Email
                  </label>
                  <input id="p-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => {
                      setEditing(false);
                      setUsername(user.username);
                      setEmail(user.email);
                    }}
                  >
                    Cancel
                  </button>
                  <button className="btn btn-primary" disabled={savingProfile}>
                    {savingProfile && <Spinner size={16} />} Save changes
                  </button>
                </div>
              </form>
            ) : (
              <dl className="space-y-3">
                <div className="flex items-center gap-4 rounded-2xl bg-surface-2/70 px-4 py-3.5">
                  <UserRound size={18} className="text-muted" />
                  <dt className="w-24 text-xs font-bold tracking-wide text-muted uppercase">Username</dt>
                  <dd className="min-w-0 truncate font-bold text-ink">{user.username}</dd>
                </div>
                <div className="flex items-center gap-4 rounded-2xl bg-surface-2/70 px-4 py-3.5">
                  <Mail size={18} className="text-muted" />
                  <dt className="w-24 text-xs font-bold tracking-wide text-muted uppercase">Email</dt>
                  <dd className="min-w-0 truncate font-bold text-ink">{user.email}</dd>
                </div>
              </dl>
            )}
          </section>

          <section className="card animate-fade-up p-6 sm:p-7" style={{ animationDelay: '0.1s' }}>
            <div className="mb-5 flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
                <KeyRound size={20} />
              </div>
              <div>
                <h3 className="section-title">Change password</h3>
                <p className="text-sm text-muted">For your security, other devices are signed out after a change.</p>
              </div>
            </div>
            <form onSubmit={changePassword} className="space-y-4">
              <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
              <PasswordInput id="pw-current" label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" show={show} onToggle={() => setShow((s) => !s)} />
              <div>
                <PasswordInput id="pw-new" label="New password" value={next} onChange={setNext} autoComplete="new-password" show={show} onToggle={() => setShow((s) => !s)} />
                {next && (
                  <div className="animate-fade-in mt-2.5">
                    <div className="flex gap-1.5">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className="h-1.5 flex-1 rounded-full transition-colors" style={{ background: i < strength ? STRENGTH[strength].color : 'var(--surface-3)' }} />
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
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
              <PasswordInput id="pw-confirm" label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" show={show} onToggle={() => setShow((s) => !s)} />
              {pwError && (
                <p className="animate-fade-in rounded-2xl px-4 py-3 text-sm font-semibold text-danger" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)' }} role="alert">
                  {pwError}
                </p>
              )}
              <div className="flex justify-end">
                <button className="btn btn-primary" disabled={savingPw || !current || !next || !confirm}>
                  {savingPw && <Spinner size={16} />} Update password
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} user={user} />
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
      <ConfirmDialog
        open={logoutAllOpen}
        onClose={() => setLogoutAllOpen(false)}
        title="Log out everywhere?"
        message="You’ll be signed out on every device, including this one."
        confirmLabel="Log out everywhere"
        onConfirm={() => logout({ everywhere: true })}
      />
    </div>
  );
}
