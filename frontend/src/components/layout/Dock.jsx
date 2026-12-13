import { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { FileText, Layers, LayoutDashboard, ListChecks, UserRound } from 'lucide-react';

const ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/documents', label: 'Documents', icon: FileText },
  { to: '/flashcards', label: 'Flashcards', icon: Layers },
  { to: '/quizzes', label: 'Quizzes', icon: ListChecks },
  { to: '/profile', label: 'Profile', icon: UserRound },
];

export default function Dock() {
  const { pathname } = useLocation();
  const refs = useRef([]);
  const dockRef = useRef(null);
  const [indicator, setIndicator] = useState(null);

  const activeIndex = ITEMS.findIndex((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));

  // Slide the active "tile" to whichever item is current.
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[activeIndex];
      if (!el) return setIndicator(null);
      setIndicator({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (dockRef.current) ro.observe(dockRef.current);
    return () => ro.disconnect();
  }, [activeIndex]);

  return (
    <nav className="dock-wrap" aria-label="Main navigation">
      <div className="dock" ref={dockRef}>
        {indicator && (
          <span className="dock-indicator" style={{ transform: `translateX(${indicator.x}px)`, width: indicator.w }} aria-hidden />
        )}
        {ITEMS.map(({ to, label, icon: Icon }, i) => (
          <NavLink
            key={to}
            to={to}
            ref={(el) => (refs.current[i] = el)}
            className={() => `dock-item ${i === activeIndex ? 'active' : ''}`}
            aria-label={label}
            title={label}
          >
            <Icon size={20} strokeWidth={2.1} />
            <span className="dock-label">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
