import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ChevronRight, FileText, FolderPlus, Palette, Search, Trash2, Upload } from 'lucide-react';
import documentService from '../../services/documentService';
import folderService from '../../services/folderService';
import PageHeader from '../../components/common/PageHeader';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { CardGridSkeleton } from '../../components/common/Skeleton';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import DocumentCard from '../../components/documents/DocumentCard';
import FolderCard from '../../components/documents/FolderCard';
import UploadModal from '../../components/documents/UploadModal';
import FolderModal from '../../components/documents/FolderModal';
import MoveDocumentModal from '../../components/documents/MoveDocumentModal';
import RenameModal from '../../components/documents/RenameModal';
import { pluralize } from '../../utils/format';

const SORTS = {
  recent: { label: 'Recently uploaded', fn: (a, b) => new Date(b.uploadDate) - new Date(a.uploadDate) },
  used: { label: 'Recently used', fn: (a, b) => new Date(b.lastAccessed) - new Date(a.lastAccessed) },
  name: { label: 'Name (A–Z)', fn: (a, b) => a.title.localeCompare(b.title) },
};

export default function DocumentListPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const folderParam = params.get('folder') || '';

  const [docs, setDocs] = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');

  const [uploadOpen, setUploadOpen] = useState(params.get('upload') === '1');
  const [folderModal, setFolderModal] = useState({ open: false, folder: null });
  const [moveDoc, setMoveDoc] = useState(null);
  const [renameDoc, setRenameDoc] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [d, f] = await Promise.all([documentService.list(), folderService.list()]);
      setDocs(d);
      setFolders(f);
      setError(null);
    } catch (err) {
      if (!silent) setError(err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Poll while any document is still being analysed.
  const processing = docs.some((d) => d.status === 'processing');
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(() => load({ silent: true }), 3500);
    return () => clearInterval(t);
  }, [processing, load]);

  useEffect(() => {
    if (params.get('upload') === '1') {
      params.delete('upload');
      setParams(params, { replace: true });
    }
  }, [params, setParams]);

  const currentFolder = folders.find((f) => f._id === folderParam) || null;
  const q = query.trim().toLowerCase();

  const visibleDocs = useMemo(() => {
    let list = docs;
    if (currentFolder) list = list.filter((d) => d.folderId === currentFolder._id);
    else if (!q) list = list.filter((d) => !d.folderId);
    if (q) list = list.filter((d) => d.title.toLowerCase().includes(q) || d.fileName.toLowerCase().includes(q));
    return [...list].sort(SORTS[sort].fn);
  }, [docs, currentFolder, q, sort]);

  const visibleFolders = useMemo(
    () => (currentFolder ? [] : folders.filter((f) => !q || f.name.toLowerCase().includes(q))),
    [folders, currentFolder, q]
  );

  const openFolder = (f) => {
    setQuery('');
    setParams(f ? { folder: f._id } : {});
  };

  const upsertDoc = (doc) => {
    setDocs((list) => (list.some((d) => d._id === doc._id) ? list.map((d) => (d._id === doc._id ? doc : d)) : [doc, ...list]));
    folderService.list().then(setFolders).catch(() => {});
  };

  const deleteDoc = (doc) =>
    setConfirm({
      title: 'Delete document?',
      message: `“${doc.title}” and all of its flashcards, quizzes and chat history will be permanently deleted.`,
      onConfirm: async () => {
        try {
          await documentService.remove(doc._id);
          setDocs((list) => list.filter((d) => d._id !== doc._id));
          folderService.list().then(setFolders).catch(() => {});
          toast.success('Document deleted');
        } catch (err) {
          toast.error(err.message);
          throw err;
        }
      },
    });

  const deleteFolder = (folder) =>
    setConfirm({
      title: 'Delete folder?',
      message: `“${folder.name}” will be removed. Its ${pluralize(folder.documentCount || 0, 'document')} will move to All documents — nothing else is deleted.`,
      onConfirm: async () => {
        try {
          const res = await folderService.remove(folder._id);
          toast.success(res.message || 'Folder deleted');
          if (folderParam === folder._id) setParams({});
          await load({ silent: true });
        } catch (err) {
          toast.error(err.message);
          throw err;
        }
      },
    });

  const reprocess = async (doc) => {
    try {
      upsertDoc(await documentService.reprocess(doc._id));
      toast.success('Trying again…');
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (error) return <ErrorState error={error} onRetry={load} />;

  const empty = !loading && docs.length === 0 && folders.length === 0;

  return (
    <div>
      <PageHeader
        eyebrow={
          currentFolder ? (
            <nav className="flex items-center gap-1.5 text-sm font-bold text-muted">
              <Link to="/documents" onClick={() => setQuery('')} className="hover:text-ink">
                All documents
              </Link>
              <ChevronRight size={15} />
              <span className="flex items-center gap-1.5 text-ink">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: currentFolder.color }} />
                {currentFolder.name}
              </span>
            </nav>
          ) : null
        }
        title={currentFolder ? currentFolder.name : 'Documents'}
        subtitle={
          currentFolder
            ? `${pluralize(currentFolder.documentCount || 0, 'document')} in this folder`
            : 'Upload study material and organise it into colour-coded folders.'
        }
        actions={
          <>
            {currentFolder ? (
              <>
                <button className="btn btn-soft" onClick={() => setFolderModal({ open: true, folder: currentFolder })}>
                  <Palette size={17} /> Edit folder
                </button>
                <button className="btn btn-soft text-danger" onClick={() => deleteFolder(currentFolder)} aria-label="Delete folder">
                  <Trash2 size={17} />
                </button>
              </>
            ) : (
              <button className="btn btn-soft" onClick={() => setFolderModal({ open: true, folder: null })}>
                <FolderPlus size={17} /> New folder
              </button>
            )}
            <button className="btn btn-primary" onClick={() => setUploadOpen(true)}>
              <Upload size={17} /> Upload
            </button>
          </>
        }
      />

      {!empty && (
        <div className="animate-fade-up mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-subtle" />
            <input
              className="input pl-11"
              placeholder={currentFolder ? `Search in ${currentFolder.name}…` : 'Search all documents and folders…'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select className="input sm:w-56" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort documents">
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <CardGridSkeleton />
      ) : empty ? (
        <EmptyState
          icon={<FileText size={30} />}
          title="Your library is empty"
          message="Upload a PDF, Word document or PowerPoint and EazyLearn will turn it into summaries, flashcards and quizzes."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-soft" onClick={() => setFolderModal({ open: true, folder: null })}>
                <FolderPlus size={17} /> New folder
              </button>
              <button className="btn btn-primary" onClick={() => setUploadOpen(true)}>
                <Upload size={17} /> Upload your first document
              </button>
            </div>
          }
        />
      ) : (
        <div className="space-y-10">
          {visibleFolders.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-bold tracking-wider text-subtle uppercase">Folders · {visibleFolders.length}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {visibleFolders.map((f, i) => (
                  <FolderCard
                    key={f._id}
                    folder={f}
                    style={{ animationDelay: `${i * 0.03}s` }}
                    onOpen={openFolder}
                    onEdit={(folder) => setFolderModal({ open: true, folder })}
                    onDelete={deleteFolder}
                  />
                ))}
              </div>
            </section>
          )}

          <section>
            {(visibleFolders.length > 0 || q) && (
              <h2 className="mb-3 text-xs font-bold tracking-wider text-subtle uppercase">
                {q ? 'Matching documents' : 'Documents'} · {visibleDocs.length}
              </h2>
            )}
            {visibleDocs.length === 0 ? (
              <EmptyState
                compact
                icon={<FileText size={26} />}
                title={q ? 'No matches' : currentFolder ? 'This folder is empty' : 'No loose documents'}
                message={
                  q
                    ? 'Try a different search term.'
                    : currentFolder
                      ? 'Upload a document here, or move existing ones into this folder.'
                      : 'Everything is neatly filed in folders.'
                }
                action={
                  !q && (
                    <button className="btn btn-primary" onClick={() => setUploadOpen(true)}>
                      <Upload size={17} /> Upload
                    </button>
                  )
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {visibleDocs.map((d, i) => (
                  <DocumentCard
                    key={d._id}
                    doc={d}
                    showFolder={Boolean(q) && !currentFolder}
                    style={{ animationDelay: `${Math.min(i, 12) * 0.03}s` }}
                    onRename={setRenameDoc}
                    onMove={setMoveDoc}
                    onDelete={deleteDoc}
                    onReprocess={reprocess}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        folders={folders}
        defaultFolderId={currentFolder?._id || ''}
        onUploaded={(doc) => {
          upsertDoc(doc);
          if (doc.folderId && doc.folderId !== folderParam) navigate(`/documents?folder=${doc.folderId}`);
        }}
      />
      <FolderModal
        open={folderModal.open}
        folder={folderModal.folder}
        onClose={() => setFolderModal({ open: false, folder: null })}
        onSaved={() => load({ silent: true })}
      />
      <MoveDocumentModal open={Boolean(moveDoc)} document={moveDoc} folders={folders} onClose={() => setMoveDoc(null)} onMoved={upsertDoc} />
      <RenameModal open={Boolean(renameDoc)} document={renameDoc} onClose={() => setRenameDoc(null)} onRenamed={upsertDoc} />
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} {...confirm} />
    </div>
  );
}
