import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Download, ExternalLink, FileText, Minus, Plus, ScanLine } from 'lucide-react';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PageLoader } from '../../common/Spinner';

/**
 * PDF viewer drawn with pdf.js, for browsers that can't show a PDF inside the page
 * (phones and tablets show an error icon or only the first page in an <iframe>).
 * Pages are drawn only near the visible area and cleared when far away, so long
 * PDFs stay light on phone memory.
 */

// cmaps, fonts and decoders that pdf.js loads on demand (copied to /pdfjs/ by vite.config.js).
const ASSETS = `${import.meta.env.BASE_URL}pdfjs/`;
let pdfjsPromise;
const loadPdfjs = () =>
  (pdfjsPromise ??= import('pdfjs-dist').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    return pdfjs;
  }));

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const GAP = 12; // px between pages
const PAD = 12; // px around the pages
// Phones crash on huge canvases; past this many pixels a page is drawn at a lower resolution.
const MAX_CANVAS_PIXELS = 6_000_000;

function PdfPage({ pdf, number, width, ratio, rootRef, onRatio, setRef }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const [near, setNear] = useState(false);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    const root = rootRef.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root, rootMargin: '150% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [rootRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!near || !width || !canvas) {
      // Far from view: free the canvas memory.
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      setDrawn(false);
      return;
    }
    let task;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdf.getPage(number);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        onRatio(number, base.height / base.width);
        const viewport = page.getViewport({ scale: width / base.width });
        let scale = Math.min(window.devicePixelRatio || 1, 2);
        const area = viewport.width * viewport.height;
        if (area * scale * scale > MAX_CANVAS_PIXELS) scale = Math.sqrt(MAX_CANVAS_PIXELS / area);
        const drawCanvas = document.createElement('canvas');
        drawCanvas.width = Math.floor(viewport.width * scale);
        drawCanvas.height = Math.floor(viewport.height * scale);
        task = page.render({ canvas: drawCanvas, viewport, transform: scale !== 1 ? [scale, 0, 0, scale, 0, 0] : undefined });
        await task.promise;
        if (cancelled) return;
        // Swap in the finished drawing at once, so zooming never shows a blank page.
        canvas.width = drawCanvas.width;
        canvas.height = drawCanvas.height;
        canvas.getContext('2d').drawImage(drawCanvas, 0, 0);
        drawCanvas.width = 0;
        drawCanvas.height = 0;
        setDrawn(true);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) console.warn(`[pdf] page ${number} could not be drawn:`, err);
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [near, width, pdf, number, onRatio]);

  return (
    <div
      ref={(el) => {
        boxRef.current = el;
        setRef(number, el);
      }}
      data-page={number}
      className="relative mx-auto shrink-0 overflow-hidden rounded-md bg-white shadow-[0_2px_12px_rgba(0,0,0,0.12)]"
      style={{ width, height: Math.round(width * ratio) }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-label={`Page ${number}`} />
      {!drawn && <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-400">{number}</div>}
    </div>
  );
}

export default function PdfViewer({ url, title, downloadUrl, className = '' }) {
  const scrollRef = useRef(null);
  const pageEls = useRef(new Map());
  const keepScroll = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [error, setError] = useState(null);
  const [ratios, setRatios] = useState({});
  const [baseRatio, setBaseRatio] = useState(1.414);
  const [boxWidth, setBoxWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [current, setCurrent] = useState(1);

  useEffect(() => {
    let task;
    let doc;
    let cancelled = false;
    setPdf(null);
    setError(null);
    setRatios({});
    setCurrent(1);
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        task = pdfjs.getDocument({
          url,
          withCredentials: true,
          cMapUrl: `${ASSETS}cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${ASSETS}standard_fonts/`,
          wasmUrl: `${ASSETS}wasm/`,
          // The site's security policy doesn't allow WebAssembly; pdf.js uses its JavaScript image decoders instead.
          useWasm: false,
          iccUrl: `${ASSETS}iccs/`,
          isEvalSupported: false,
        });
        doc = await task.promise;
        const first = await doc.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        if (cancelled) return;
        setBaseRatio(vp.height / vp.width);
        setPdf(doc);
      } catch (err) {
        if (!cancelled) {
          console.warn('[pdf] could not open the PDF:', err);
          setError(err);
        }
      }
    })();
    return () => {
      cancelled = true;
      task?.destroy();
      doc?.destroy();
    };
  }, [url]);

  // Fit pages to the viewer's width (and follow rotations / window resizes).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBoxWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pdf]);

  const onRatio = useCallback((n, r) => setRatios((prev) => (prev[n] !== undefined && Math.abs(prev[n] - r) < 0.001 ? prev : { ...prev, [n]: r })), []);
  const setRef = useCallback((n, el) => (el ? pageEls.current.set(n, el) : pageEls.current.delete(n)), []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el || !pdf) return;
    const line = el.scrollTop + el.clientHeight / 3;
    let page = 1;
    for (let n = 1; n <= pdf.numPages; n++) {
      const pageEl = pageEls.current.get(n);
      if (pageEl && pageEl.offsetTop <= line) page = n;
      else break;
    }
    setCurrent(page);
  };

  const changeZoom = (next) => {
    const el = scrollRef.current;
    if (el) keepScroll.current = { top: el.scrollTop / Math.max(1, el.scrollHeight), left: el.scrollLeft / Math.max(1, el.scrollWidth) };
    setZoom(next);
  };

  // Keep the same spot in view after zooming.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !keepScroll.current) return;
    el.scrollTop = keepScroll.current.top * el.scrollHeight;
    el.scrollLeft = keepScroll.current.left * el.scrollWidth;
    keepScroll.current = null;
  }, [zoom]);

  const zoomIndex = ZOOMS.indexOf(zoom);
  const pageWidth = Math.max(0, Math.floor((boxWidth - PAD * 2) * zoom));

  if (error) {
    return (
      <div className={`card flex flex-col items-center px-6 py-12 text-center ${className}`}>
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
          <FileText size={26} />
        </div>
        <p className="font-display text-base font-bold text-ink">This file can’t be shown here right now</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Open it in your device’s viewer instead — nothing is lost.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {downloadUrl && (
            <a className="btn btn-soft btn-sm" href={downloadUrl}>
              <Download size={15} /> Download
            </a>
          )}
          <a className="btn btn-primary btn-sm" href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={15} /> Open
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={`card overflow-hidden p-0 ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
        <span className="text-xs font-bold text-muted tabular-nums">{pdf ? `Page ${current} / ${pdf.numPages}` : ' '}</span>
        <div className="flex items-center gap-1">
          <button type="button" className="icon-btn" onClick={() => changeZoom(ZOOMS[zoomIndex - 1])} disabled={!pdf || zoomIndex <= 0} aria-label="Zoom out">
            <Minus size={17} />
          </button>
          <button
            type="button"
            className="min-w-[3.25rem] rounded-lg px-1.5 py-1 text-xs font-bold text-ink tabular-nums hover:bg-surface-2"
            onClick={() => changeZoom(1)}
            disabled={!pdf}
            title="Fit to width"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => changeZoom(ZOOMS[zoomIndex + 1])}
            disabled={!pdf || zoomIndex >= ZOOMS.length - 1}
            aria-label="Zoom in"
          >
            <Plus size={17} />
          </button>
          <button type="button" className="icon-btn" onClick={() => changeZoom(1)} disabled={!pdf || zoom === 1} aria-label="Fit to width" title="Fit to width">
            <ScanLine size={16} />
          </button>
        </div>
      </div>
      <div ref={scrollRef} onScroll={onScroll} className="h-[75vh] min-h-[420px] overflow-auto overscroll-contain bg-surface-2" aria-label={title}>
        {!pdf ? (
          <PageLoader label="Loading document…" />
        ) : (
          <div className="flex w-max min-w-full flex-col items-center" style={{ padding: PAD, gap: GAP }}>
            {pageWidth > 0 &&
              Array.from({ length: pdf.numPages }, (_, i) => (
                <PdfPage
                  key={i + 1}
                  pdf={pdf}
                  number={i + 1}
                  width={pageWidth}
                  ratio={ratios[i + 1] ?? baseRatio}
                  rootRef={scrollRef}
                  onRatio={onRatio}
                  setRef={setRef}
                />
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
