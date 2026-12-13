import { useEffect, useRef, useState } from 'react';
import { EllipsisVertical } from 'lucide-react';

export default function Menu({ items, label = 'More options', className = '', align = 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={`relative ${className}`} ref={ref} onClick={(e) => e.stopPropagation()}>
      <button
        className="icon-btn h-9 w-9"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          setOpen((o) => !o);
        }}
      >
        <EllipsisVertical size={18} />
      </button>
      {open && (
        <div
          className={`float-panel animate-pop-in absolute top-full z-30 mt-1 min-w-[180px] rounded-2xl p-1.5 ${align === 'right' ? 'right-0' : 'left-0'}`}
          role="menu"
        >
          {items.filter(Boolean).map((item) => (
            <button
              key={item.label}
              role="menuitem"
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-surface-2 ${
                item.danger ? 'text-danger' : 'text-ink'
              }`}
              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
                item.onClick();
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
