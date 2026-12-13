import Logo from '../common/Logo';
import ThemeToggle from '../common/ThemeToggle';
import AuthBackground, { AuthWalkersStrip } from './AuthBackground';

/** Same page frame as the login/register page, for the forgot / reset password pages. */
export default function AuthShell({ children }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-bg">
      <AuthBackground />

      <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
        <Logo size="md" />
        <ThemeToggle />
      </header>

      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pt-[4vh] pb-6 sm:items-center sm:pt-0 md:pb-[16vh]">
        <div className="w-full max-w-[420px]">
          <div
            className="glass animate-pop-in rounded-[18px] p-7 sm:p-8"
            style={{ background: 'color-mix(in srgb, var(--surface) 82%, transparent)' }}
          >
            {children}
          </div>
        </div>
      </main>

      <AuthWalkersStrip />
    </div>
  );
}

export function AuthField({ icon: Icon, label, type = 'text', value, onChange, autoComplete, placeholder, right, autoFocus, name }) {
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

export function FormError({ children }) {
  if (!children) return null;
  return (
    <div
      className="animate-fade-in rounded-lg px-3.5 py-2.5 text-sm font-semibold text-danger"
      style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)' }}
      role="alert"
    >
      {children}
    </div>
  );
}
