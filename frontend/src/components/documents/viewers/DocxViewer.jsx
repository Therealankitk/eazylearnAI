/* global __VENDOR_FILES__ -- set by vite.config.js (viewer libraries are bundled separately) */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Download, FileText, Minus, Plus, ScanLine } from 'lucide-react';
import api from '../../../utils/api';
import { PageLoader } from '../../common/Spinner';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const PAD = 12; // px around the pages

// Word writes bullets as private characters of its Symbol/Wingdings fonts, which browsers don't have (the
// bullet would be invisible). Word and LibreOffice translate them; so does this, for the common ones.
const SYMBOL_BULLETS = {
  '\uf0b7': '•', '\uf0a7': '▪', '\uf0a8': '◆', '\uf06e': '■', '\uf06f': '□', '\uf071': '❑', '\uf075': '◆',
  '\uf076': '❖', '\uf0d8': '➢', '\uf0e0': '➔', '\uf0e8': '➔', '\uf0fc': '✓', '\uf0fe': '☑', '\uf0a1': '○', '\uf06c': '●',
};
const fixSymbolBullets = (styleRoot) => {
  for (const el of styleRoot.querySelectorAll('style')) {
    const css = el.textContent.replace(/\{[^{}]*[\uf000-\uf0ff][^{}]*\}/g, (rule) =>
      rule.replace(/[\uf000-\uf0ff]/g, (c) => SYMBOL_BULLETS[c] || '•').replace(/font-family:\s*["']?(Symbol|Wingdings[^;"']*)["']?;?/gi, '')
    );
    if (css !== el.textContent) el.textContent = css;
  }
};

/**
 * Shows the original Word file page by page with its own fonts, colours, tables, headers and pictures,
 * drawn in the browser by docx-preview. Used when the server can't convert the file to PDF (no LibreOffice).
 * Pages keep their real size and are scaled to fit the screen, so phones see the same layout as desktops.
 */
export default function DocxViewer({ url, title, downloadUrl, className = '' }) {
  const scrollRef = useRef(null);
  const bodyRef = useRef(null);
  const styleRef = useRef(null);
  const keepScroll = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [pageWidth, setPageWidth] = useState(0); // widest page, in CSS px at 100 %
  const [boxWidth, setBoxWidth] = useState(0);
  const [zoom, setZoom] = useState(1); // relative to "fit to width"

  useEffect(() => {
    const body = bodyRef.current;
    const styles = styleRef.current;
    if (!body || !styles) return;
    let cancelled = false;
    setStatus('loading');
    setZoom(1);
    (async () => {
      try {
        const [{ data }, { renderAsync }] = await Promise.all([
          api.get(url, { responseType: 'arraybuffer' }),
          // Bundled separately into /vendor/ (see vite.config.js), so it isn't part of the app's own build.
          import(/* @vite-ignore */ `${import.meta.env.BASE_URL}vendor/${__VENDOR_FILES__['docx-preview']}`),
        ]);
        if (cancelled) return;
        body.innerHTML = '';
        styles.innerHTML = '';
        await renderAsync(data, body, styles, {
          className: 'docx',
          inWrapper: true,
          breakPages: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreLastRenderedPageBreak: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          renderComments: false,
          renderChanges: false,
          // Pictures and embedded fonts as data: URLs, which the site's security policy allows.
          useBase64URL: true,
          experimental: false,
        });
        if (cancelled) return;
        fixSymbolBullets(styles);
        const pages = [...body.querySelectorAll('section.docx')];
        if (!pages.length) throw new Error('No pages were drawn');
        setPageWidth(Math.max(...pages.map((p) => p.offsetWidth)));
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        console.warn('[docx] could not draw the document:', err);
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBoxWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit the page width to the screen (never enlarge past 100 % at "fit"), then apply the user's zoom.
  const fit = pageWidth && boxWidth ? Math.min(1, (boxWidth - PAD * 2) / pageWidth) : 1;
  const scale = fit * zoom;

  const changeZoom = (next) => {
    const el = scrollRef.current;
    if (el) keepScroll.current = { top: el.scrollTop / Math.max(1, el.scrollHeight), left: el.scrollLeft / Math.max(1, el.scrollWidth) };
    setZoom(next);
  };

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !keepScroll.current) return;
    el.scrollTop = keepScroll.current.top * el.scrollHeight;
    el.scrollLeft = keepScroll.current.left * el.scrollWidth;
    keepScroll.current = null;
  }, [zoom]);

  const zoomIndex = ZOOMS.indexOf(zoom);

  if (status === 'error') {
    return (
      <div className={`card flex flex-col items-center px-6 py-12 text-center ${className}`}>
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
          <FileText size={26} />
        </div>
        <p className="font-display text-base font-bold text-ink">This document can’t be shown here right now</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Download it to open it in Word, Pages or Google Docs.</p>
        {downloadUrl && (
          <a className="btn btn-primary btn-sm mt-5" href={downloadUrl}>
            <Download size={15} /> Download
          </a>
        )}
      </div>
    );
  }

  return (
    <div className={`card overflow-hidden p-0 ${className}`}>
      <div className="flex items-center justify-end gap-1 border-b border-line bg-surface px-3 py-2">
        <button type="button" className="icon-btn" onClick={() => changeZoom(ZOOMS[zoomIndex - 1])} disabled={status !== 'ready' || zoomIndex <= 0} aria-label="Zoom out">
          <Minus size={17} />
        </button>
        <button
          type="button"
          className="min-w-[3.25rem] rounded-lg px-1.5 py-1 text-xs font-bold text-ink tabular-nums hover:bg-surface-2"
          onClick={() => changeZoom(1)}
          disabled={status !== 'ready'}
          title="Fit to width"
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => changeZoom(ZOOMS[zoomIndex + 1])}
          disabled={status !== 'ready' || zoomIndex >= ZOOMS.length - 1}
          aria-label="Zoom in"
        >
          <Plus size={17} />
        </button>
        <button type="button" className="icon-btn" onClick={() => changeZoom(1)} disabled={status !== 'ready' || zoom === 1} aria-label="Fit to width" title="Fit to width">
          <ScanLine size={16} />
        </button>
      </div>
      <div ref={scrollRef} className="relative h-[75vh] min-h-[420px] overflow-auto overscroll-contain bg-surface-2" aria-label={title}>
        {status === 'loading' && (
          <div className="absolute inset-0 z-10 bg-surface-2">
            <PageLoader label="Loading document…" />
          </div>
        )}
        <div ref={styleRef} hidden />
        {/* The library's grey wrapper is replaced by the app's background; pages keep the document's own look. */}
        <div
          ref={bodyRef}
          className="w-max min-w-full [&_.docx-wrapper]:!items-center [&_.docx-wrapper]:!bg-transparent [&_.docx-wrapper]:!p-3 [&_section.docx]:!mb-3 [&_section.docx]:!rounded-md [&_section.docx]:!shadow-[0_2px_12px_rgba(0,0,0,0.12)]"
          style={{ zoom: scale }}
        />
      </div>
    </div>
  );
}
