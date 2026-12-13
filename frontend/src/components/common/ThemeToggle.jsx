import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      onClick={toggleTheme}
      className={`relative flex h-9 w-[64px] items-center rounded-full border border-line bg-surface-2/70 p-[3px] backdrop-blur transition-colors ${className}`}
      aria-label={`Switch to ${dark ? 'light' : 'dark'} theme`}
      title={`Switch to ${dark ? 'light' : 'dark'} theme`}
    >
      <span
        className="absolute top-[3px] left-[3px] h-[28px] w-[28px] rounded-full bg-primary shadow transition-transform duration-500"
        style={{ transform: dark ? 'translateX(28px)' : 'translateX(0)', transitionTimingFunction: 'cubic-bezier(.34,1.4,.5,1)' }}
      />
      <span className={`relative z-10 flex h-[28px] w-[28px] items-center justify-center transition-colors ${dark ? 'text-muted' : 'text-on-primary'}`}>
        <Sun size={15} />
      </span>
      <span className={`relative z-10 flex h-[28px] w-[28px] items-center justify-center transition-colors ${dark ? 'text-on-primary' : 'text-muted'}`}>
        <Moon size={15} />
      </span>
    </button>
  );
}
