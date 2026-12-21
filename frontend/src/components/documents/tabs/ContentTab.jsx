import { useMemo } from 'react';
import DOMPurify from 'dompurify';
import { Download, ExternalLink } from 'lucide-react';
import useFetch from '../../../hooks/useFetch';
import documentService from '../../../services/documentService';
import { fileUrl } from '../../../utils/api';
import { PageLoader } from '../../common/Spinner';
import ErrorState from '../../common/ErrorState';
import FileMissing from '../FileMissing';
import PdfViewer from '../viewers/PdfViewer';
import PptxViewer from '../viewers/PptxViewer';
import ImageViewer from '../viewers/ImageViewer';

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const standaloneHtml = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:Nunito,system-ui,sans-serif;background:#f4efe4;margin:0;padding:32px;color:#1f2547}
main{max-width:860px;margin:auto;background:#fff;border-radius:24px;padding:48px;box-shadow:0 10px 40px rgba(0,0,0,.08);line-height:1.65}
img{max-width:100%;border-radius:12px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 10px}
.slide{border:1px solid #eee;border-radius:18px;padding:24px;margin:0 0 20px}.slide h2{margin-top:0}.n{color:#999;font-size:12px;font-weight:700}</style>
</head><body><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`;

// Desktop browsers show PDFs inside the page with their own viewer. Phones and tablets can't (an error icon or
// just the first page), so there the app draws the PDF itself.
const canEmbedPdf = () =>
  typeof navigator !== 'undefined' && navigator.pdfViewerEnabled === true && !window.matchMedia?.('(pointer: coarse)').matches;

export default function ContentTab({ doc, onDocChange }) {
  const { data: preview, loading, error, reload } = useFetch(
    () => (doc.fileRemoved ? Promise.resolve({ kind: 'missing', reason: doc.fileRemovedReason }) : documentService.preview(doc._id)),
    [doc._id, doc.fileRemoved, doc.storedName]
  );
  const missing = preview?.kind === 'missing';
  const tint = doc.folder?.color ? 'doc-tint' : '';
  const html = useMemo(() => (preview?.kind === 'html' ? DOMPurify.sanitize(preview.html) : ''), [preview]);
  const embedPdf = useMemo(() => canEmbedPdf(), []);

  const downloadUrl = fileUrl(`/api/documents/${doc._id}/file?download=1`);

  const openInNewTab = () => {
    if (!preview) return;
    if (preview.kind === 'pdf') return window.open(fileUrl(preview.url), '_blank', 'noopener');
    if (preview.kind === 'text' || preview.kind === 'image') return window.open(fileUrl(`/api/documents/${doc._id}/file`), '_blank', 'noopener');
    const body = preview.kind === 'html' ? html : '';
    const url = URL.createObjectURL(new Blob([standaloneHtml(doc.title, body)], { type: 'text/html' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-muted">
          {doc.fileName}
          {doc.fileType === 'pptx' && doc.pageCount > 0 && ` · ${doc.pageCount} slide${doc.pageCount === 1 ? '' : 's'}`}
        </p>
        <div className={`flex gap-2 ${missing ? 'hidden' : ''}`}>
          <a className="btn btn-soft btn-sm" href={downloadUrl}>
            <Download size={15} /> Download
          </a>
          {preview?.kind !== 'pptx' && (
            <button className="btn btn-primary btn-sm" onClick={openInNewTab} disabled={!preview || preview.kind === 'unsupported'}>
              <ExternalLink size={15} /> Open in new tab
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <PageLoader label={doc.fileType === 'docx' || doc.fileType === 'pptx' ? 'Preparing preview…' : 'Loading preview…'} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : missing ? (
        <FileMissing doc={doc} reason={preview.reason} onReuploaded={onDocChange} />
      ) : preview.kind === 'pdf' ? (
        embedPdf ? (
          <div className={`card overflow-hidden p-0 ${tint}`}>
            <iframe title={doc.title} src={fileUrl(preview.url)} className="block h-[75vh] min-h-[480px] w-full bg-white" />
          </div>
        ) : (
          <PdfViewer url={fileUrl(preview.url)} title={doc.title} downloadUrl={downloadUrl} className={tint} />
        )
      ) : preview.kind === 'pptx' ? (
        <PptxViewer url={preview.url} title={doc.title} downloadUrl={downloadUrl} className={tint} />
      ) : preview.kind === 'image' ? (
        <ImageViewer src={fileUrl(preview.url)} title={doc.title} className={tint} />
      ) : preview.kind === 'html' ? (
        <div className={`card bg-surface-2/50 p-3 sm:p-6 ${tint}`}>
          <div className="doc-paper" dangerouslySetInnerHTML={{ __html: html }} />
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
