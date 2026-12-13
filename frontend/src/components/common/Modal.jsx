import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

export default function Modal({ open, onClose, title, subtitle, icon, children, footer, size = 'md', dismissible = true }) {
  const panelRef = useRef(null);
  // Parents often pass inline callbacks; keep them in refs so the effect below
  // only runs when the modal opens (re-running it would steal input focus).
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
    dismissibleRef.current = dismissible;
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && dismissibleRef.current) onCloseRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const el = panelRef.current?.querySelector(
        '[data-autofocus], input:not([type=hidden]):not([type=file]):not([hidden]), textarea, select'
      );
      el?.focus();
    }, 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      clearTimeout(t);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div
        className="modal-backdrop animate-fade-in absolute inset-0 bg-[#000025]/45 backdrop-blur-sm"
        onClick={() => dismissible && onClose?.()}
      />
      <div
        ref={panelRef}
        className={`float-panel animate-pop-in relative flex max-h-[92dvh] w-full ${widths[size]} flex-col rounded-b-none sm:rounded-2xl`}
      >
        {(title || dismissible) && (
          <div className="flex items-start gap-3 px-6 pt-6 pb-2">
            {icon && (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
                {icon}
              </div>
            )}
            <div className="min-w-0 flex-1">
              {title && <h2 className="font-display text-xl font-bold text-ink">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
            </div>
            {dismissible && (
              <button className="icon-btn -mt-1 -mr-2 shrink-0" onClick={onClose} aria-label="Close">
                <X size={20} />
              </button>
            )}
          </div>
        )}
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
