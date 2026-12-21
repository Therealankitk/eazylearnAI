import { useMemo } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import useFetch from '../../../hooks/useFetch';
import documentService from '../../../services/documentService';
import { fileUrl } from '../../../utils/api';
import { PageLoader } from '../../common/Spinner';
import ErrorState from '../../common/ErrorState';
import FileMissing from '../FileMissing';
import PdfViewer from '../viewers/PdfViewer';
import PptxViewer from '../viewers/PptxViewer';
import DocxViewer from '../viewers/DocxViewer';
import ImageViewer from '../viewers/ImageViewer';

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
  const embedPdf = useMemo(() => canEmbedPdf(), []);

  const downloadUrl = fileUrl(`/api/documents/${doc._id}/file?download=1`);

  const openInNewTab = () => {
    if (!preview) return;
    if (preview.kind === 'pdf') return window.open(fileUrl(preview.url), '_blank', 'noopener');
    if (preview.kind === 'text' || preview.kind === 'image') window.open(fileUrl(`/api/documents/${doc._id}/file`), '_blank', 'noopener');
  };
  // Browsers can't open Word/PowerPoint files themselves, so those only offer Download.
  const canOpenInNewTab = preview && !['pptx', 'docx'].includes(preview.kind);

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
          {canOpenInNewTab && (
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
      ) : preview.kind === 'docx' ? (
        <DocxViewer url={preview.url} title={doc.title} downloadUrl={downloadUrl} className={tint} />
      ) : preview.kind === 'image' ? (
        <ImageViewer src={fileUrl(preview.url)} title={doc.title} className={tint} />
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
