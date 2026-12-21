/* global __VENDOR_FILES__ -- set by vite.config.js (viewer libraries are bundled separately) */
import { useEffect, useRef, useState } from 'react';
import { Download, Presentation } from 'lucide-react';
import api from '../../../utils/api';
import { PageLoader } from '../../common/Spinner';

const PAD = 12; // px around the slides
const MAX_WIDTH = 1000; // px; wider slides are just harder to take in

/**
 * Shows the original PowerPoint file, slide by slide with its own layout, colours and pictures,
 * drawn in the browser. Used when the server can't convert the file to PDF (no LibreOffice).
 */
export default function PptxViewer({ url, title, downloadUrl, className = '' }) {
  const scrollRef = useRef(null);
  const hostRef = useRef(null);
  const [file, setFile] = useState(null);
  const [width, setWidth] = useState(0);
  const [status, setStatus] = useState('loading'); // loading | ready | error

  // Download the original file once.
  useEffect(() => {
    let cancelled = false;
    setFile(null);
    setStatus('loading');
    api
      .get(url, { responseType: 'arraybuffer' })
      .then((res) => !cancelled && setFile(res.data))
      .catch((err) => {
        if (cancelled) return;
        console.warn('[pptx] could not download the file:', err);
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  // Slides are drawn to fit the viewer's width; redraw only when the width really changes (rotation, resize).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let timer;
    let first = true;
    const ro = new ResizeObserver(([entry]) => {
      const next = Math.min(MAX_WIDTH, Math.floor(entry.contentRect.width) - PAD * 2);
      const apply = () => setWidth((w) => (Math.abs(w - next) > 24 ? next : w));
      clearTimeout(timer);
      // First measurement at once; later ones (rotation, resizing) once they settle.
      if (first) apply();
      else timer = setTimeout(apply, 250);
      first = false;
    });
    ro.observe(el);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!file || !host || width <= 0) return;
    let cancelled = false;
    let previewer;
    (async () => {
      try {
        // Bundled separately into /vendor/ (see vite.config.js), so it isn't part of the app's own build.
        const { init } = await import(/* @vite-ignore */ `${import.meta.env.BASE_URL}vendor/${__VENDOR_FILES__['pptx-preview']}`);
        if (cancelled) return;
        host.innerHTML = '';
        previewer = init(host, { width, mode: 'list' });
        // The library reads (and may detach) the buffer, so give it a copy.
        await previewer.preview(file.slice(0));
        if (cancelled) return;
        const wrapper = host.querySelector('.pptx-preview-wrapper');
        if (wrapper) wrapper.style.background = 'transparent';
        host.querySelectorAll('[class^="pptx-preview-slide-wrapper"], [class*=" pptx-preview-slide-wrapper"]').forEach((slide) => {
          slide.style.borderRadius = '6px';
          slide.style.boxShadow = '0 2px 12px rgba(0,0,0,0.12)';
          slide.style.marginBottom = '12px';
        });
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        console.warn('[pptx] could not draw the presentation:', err);
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      try {
        previewer?.destroy();
      } catch {
        // already gone
      }
    };
  }, [file, width]);

  if (status === 'error') {
    return (
      <div className={`card flex flex-col items-center px-6 py-12 text-center ${className}`}>
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
          <Presentation size={26} />
        </div>
        <p className="font-display text-base font-bold text-ink">This presentation can’t be shown here right now</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Download it to open it in PowerPoint, Keynote or Google Slides.</p>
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
      <div ref={scrollRef} className="relative h-[75vh] min-h-[420px] overflow-auto overscroll-contain bg-surface-2" aria-label={title}>
        {status === 'loading' && (
          <div className="absolute inset-0 z-10 bg-surface-2">
            <PageLoader label="Loading slides…" />
          </div>
        )}
        <div ref={hostRef} className="mx-auto" style={{ padding: PAD, maxWidth: MAX_WIDTH + PAD * 2 }} />
      </div>
    </div>
  );
}
