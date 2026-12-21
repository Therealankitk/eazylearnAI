import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImageOff, Maximize2, Minus, Plus, ScanLine, X } from 'lucide-react';
import Spinner from '../../common/Spinner';

const ZOOMS = [1, 1.5, 2, 3, 4, 6];

/** Shows an uploaded photo fitted to the box; zoom with the buttons or a double-tap, then scroll/drag to pan. */
function ZoomableImage({ src, alt, dark = false, heightClass, onClose, onFullscreen }) {
  const boxRef = useRef(null);
  const keepCenter = useRef(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Size that fits the box (never enlarged past the photo's own size), times the zoom.
  const fit = natural && box.w && box.h ? Math.min(box.w / natural.w, box.h / natural.h, 1) : 0;
  const width = natural ? Math.round(natural.w * fit * zoom) : 0;
  const height = natural ? Math.round(natural.h * fit * zoom) : 0;

  const changeZoom = (next) => {
    const el = boxRef.current;
    if (el) {
      keepCenter.current = {
        x: (el.scrollLeft + el.clientWidth / 2) / Math.max(1, el.scrollWidth),
        y: (el.scrollTop + el.clientHeight / 2) / Math.max(1, el.scrollHeight),
      };
    }
    setZoom(next);
  };

  // Zoom around the middle of what's on screen.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || !keepCenter.current) return;
    el.scrollLeft = keepCenter.current.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = keepCenter.current.y * el.scrollHeight - el.clientHeight / 2;
    keepCenter.current = null;
  }, [zoom]);

  const i = ZOOMS.indexOf(zoom);
  const btn = dark ? 'icon-btn text-white/90 hover:bg-white/10' : 'icon-btn';

  return (
    <div className="flex h-full flex-col">
      <div className={`flex items-center justify-between gap-2 px-3 py-2 ${dark ? 'text-white' : 'border-b border-line bg-surface'}`}>
        <span className={`truncate text-xs font-bold ${dark ? 'text-white/80' : 'text-muted'}`}>{natural ? `${natural.w} × ${natural.h}` : ' '}</span>
        <div className="flex items-center gap-1">
          <button type="button" className={btn} onClick={() => changeZoom(ZOOMS[i - 1])} disabled={!natural || i <= 0} aria-label="Zoom out">
            <Minus size={17} />
          </button>
          <button
            type="button"
            className={`min-w-[3.25rem] rounded-lg px-1.5 py-1 text-xs font-bold tabular-nums ${dark ? 'text-white hover:bg-white/10' : 'text-ink hover:bg-surface-2'}`}
            onClick={() => changeZoom(1)}
            disabled={!natural}
            title="Fit to screen"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className={btn} onClick={() => changeZoom(ZOOMS[i + 1])} disabled={!natural || i >= ZOOMS.length - 1} aria-label="Zoom in">
            <Plus size={17} />
          </button>
          <button type="button" className={btn} onClick={() => changeZoom(1)} disabled={!natural || zoom === 1} aria-label="Fit to screen" title="Fit to screen">
            <ScanLine size={16} />
          </button>
          {onFullscreen && (
            <button type="button" className={btn} onClick={onFullscreen} aria-label="Full screen" title="Full screen">
              <Maximize2 size={16} />
            </button>
          )}
          {onClose && (
            <button type="button" className={btn} onClick={onClose} aria-label="Close">
              <X size={19} />
            </button>
          )}
        </div>
      </div>
      <div ref={boxRef} className={`relative flex-1 overflow-auto overscroll-contain ${heightClass || ''} ${dark ? '' : 'bg-surface-2'}`}>
        {failed ? (
          <div className={`flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm font-semibold ${dark ? 'text-white/80' : 'text-muted'}`}>
            <ImageOff size={28} /> This photo couldn’t be loaded. Use Download to open it.
          </div>
        ) : (
          <div className="flex min-h-full min-w-full items-center justify-center" style={{ width: width > box.w ? width : undefined, height: height > box.h ? height : undefined }}>
            {!natural && <Spinner className={dark ? 'text-white' : 'text-primary'} />}
            <img
              src={src}
              alt={alt}
              draggable={false}
              onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => setFailed(true)}
              onDoubleClick={() => changeZoom(zoom === 1 ? 2 : 1)}
              className={`block max-w-none select-none ${natural ? '' : 'invisible absolute'} ${zoom === 1 ? 'cursor-zoom-in' : 'cursor-zoom-out'}`}
              style={natural ? { width, height } : undefined}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function ImageViewer({ src, title, className = '' }) {
  const [full, setFull] = useState(false);

  useEffect(() => {
    if (!full) return;
    const onKey = (e) => e.key === 'Escape' && setFull(false);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [full]);

  return (
    <>
      <div className={`card overflow-hidden p-0 ${className}`}>
        <ZoomableImage src={src} alt={title} heightClass="h-[70vh] min-h-[360px]" onFullscreen={() => setFull(true)} />
      </div>
      {full &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm"
            style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <ZoomableImage src={src} alt={title} dark onClose={() => setFull(false)} />
          </div>,
          document.body
        )}
    </>
  );
}
