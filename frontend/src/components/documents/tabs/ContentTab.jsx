import { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { Download, ExternalLink, StickyNote } from 'lucide-react';
import useFetch from '../../../hooks/useFetch';
import documentService from '../../../services/documentService';
import { fileUrl } from '../../../utils/api';
import { PageLoader } from '../../common/Spinner';
import ErrorState from '../../common/ErrorState';
import FileMissing from '../FileMissing';

const absolute = (url) => (url.startsWith('http') ? url : `${window.location.origin}${fileUrl(url)}`);

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const standaloneHtml = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:Nunito,system-ui,sans-serif;background:#f4efe4;margin:0;padding:32px;color:#1f2547}
main{max-width:860px;margin:auto;background:#fff;border-radius:24px;padding:48px;box-shadow:0 10px 40px rgba(0,0,0,.08);line-height:1.65}
img{max-width:100%;border-radius:12px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 10px}
.slide{border:1px solid #eee;border-radius:18px;padding:24px;margin:0 0 20px}.slide h2{margin-top:0}.n{color:#999;font-size:12px;font-weight:700}</style>
</head><body><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`;

function SlideView({ slide, tint }) {
  const [title, ...rest] = slide.paragraphs;
  const [showNotes, setShowNotes] = useState(false);
  return (
    <article className={`card overflow-hidden ${tint}`}>
      <div className="flex items-center justify-between border-b border-line px-5 py-2.5 text-xs font-bold tracking-wider text-subtle uppercase">
        <span>Slide {slide.number}</span>
        {slide.notes?.length > 0 && (
          <button className="flex items-center gap-1 normal-case hover:text-ink" onClick={() => setShowNotes((s) => !s)}>
            <StickyNote size={13} /> {showNotes ? 'Hide notes' : 'Speaker notes'}
          </button>
        )}
      </div>
      <div className="grid gap-5 p-6 sm:p-8 md:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <h3 className="font-display text-xl font-bold text-ink">{title || 'Untitled slide'}</h3>
          {rest.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-[15px] text-ink">
              {rest.map((p, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {slide.images.length > 0 && (
          <div className="flex flex-wrap gap-3 md:max-w-[340px]">
            {slide.images.map((src) => (
              <img key={src} src={fileUrl(src)} alt="" className="max-h-56 rounded-2xl border border-line bg-white object-contain" loading="lazy" />
            ))}
          </div>
        )}
      </div>
      {showNotes && <p className="animate-fade-in border-t border-line bg-surface-2/60 px-6 py-4 text-sm text-muted italic">{slide.notes.join(' ')}</p>}
    </article>
  );
}

export default function ContentTab({ doc, onDocChange }) {
  const { data: preview, loading, error, reload } = useFetch(
    () => (doc.fileRemoved ? Promise.resolve({ kind: 'missing', reason: doc.fileRemovedReason }) : documentService.preview(doc._id)),
    [doc._id, doc.fileRemoved, doc.storedName]
  );
  const missing = preview?.kind === 'missing';
  const tint = doc.folder?.color ? 'doc-tint' : '';
  const html = useMemo(() => (preview?.kind === 'html' ? DOMPurify.sanitize(preview.html) : ''), [preview]);

  const downloadUrl = fileUrl(`/api/documents/${doc._id}/file?download=1`);

  const openInNewTab = () => {
    if (!preview) return;
    if (preview.kind === 'pdf') return window.open(fileUrl(preview.url), '_blank', 'noopener');
    if (preview.kind === 'text') return window.open(fileUrl(`/api/documents/${doc._id}/file`), '_blank', 'noopener');
    let body = '';
    if (preview.kind === 'html') body = html;
    if (preview.kind === 'slides') {
      body = preview.slides
        .map(
          (s) =>
            `<section class="slide"><div class="n">Slide ${s.number}</div><h2>${escapeHtml(s.paragraphs[0] || '')}</h2><ul>${s.paragraphs
              .slice(1)
              .map((p) => `<li>${escapeHtml(p)}</li>`)
              .join('')}</ul>${s.images.map((src) => `<img src="${absolute(src)}">`).join('')}</section>`
        )
        .join('');
    }
    const url = URL.createObjectURL(new Blob([standaloneHtml(doc.title, body)], { type: 'text/html' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-muted">
          {doc.fileName}
          {preview?.kind === 'slides' && ` · ${preview.slides.length} slides`}
        </p>
        <div className={`flex gap-2 ${missing ? 'hidden' : ''}`}>
          <a className="btn btn-soft btn-sm" href={downloadUrl}>
            <Download size={15} /> Download
          </a>
          <button className="btn btn-primary btn-sm" onClick={openInNewTab} disabled={!preview || preview.kind === 'unsupported'}>
            <ExternalLink size={15} /> Open in new tab
          </button>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Loading preview…" />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : missing ? (
        <FileMissing doc={doc} reason={preview.reason} onReuploaded={onDocChange} />
      ) : preview.kind === 'pdf' ? (
        <div className={`card overflow-hidden p-0 ${tint}`}>
          <iframe title={doc.title} src={fileUrl(preview.url)} className="block h-[75vh] min-h-[480px] w-full bg-white" />
        </div>
      ) : preview.kind === 'html' ? (
        <div className={`card bg-surface-2/50 p-3 sm:p-6 ${tint}`}>
          <div className="doc-paper" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      ) : preview.kind === 'slides' ? (
        <div className="space-y-4">
          {preview.slides.map((s) => (
            <SlideView key={s.number} slide={s} tint={tint} />
          ))}
        </div>
      ) : preview.kind === 'text' ? (
        <div className={`card p-6 sm:p-10 ${tint}`}>
          <pre className="font-sans text-[15px] leading-relaxed whitespace-pre-wrap text-ink">{preview.text}</pre>
        </div>
      ) : (
        <div className={`card p-10 text-center text-muted ${tint}`}>Preview isn’t available for this file type. Use Download to open it.</div>
      )}
    </div>
  );
}
