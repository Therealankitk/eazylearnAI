import api, { unwrap } from '../utils/api';

const documentService = {
  list: (folder) => unwrap(api.get('/api/documents', { params: folder ? { folder } : {} })).then((r) => r.data),
  get: (id) => unwrap(api.get(`/api/documents/${id}`)).then((r) => r.data),
  upload: ({ file, title, folderId }, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    if (title) form.append('title', title);
    if (folderId) form.append('folderId', folderId);
    return unwrap(
      api.post('/api/documents/upload', form, {
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      })
    );
  },
  update: (id, payload) => unwrap(api.patch(`/api/documents/${id}`, payload)).then((r) => r.data),
  remove: (id) => unwrap(api.delete(`/api/documents/${id}`)),
  reprocess: (id) => unwrap(api.post(`/api/documents/${id}/reprocess`)).then((r) => r.data),
  preview: (id) => unwrap(api.get(`/api/documents/${id}/preview`)).then((r) => r.data),
  // Puts the original file back when it's no longer stored (study data is kept).
  reupload: (id, file, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    return unwrap(
      api.post(`/api/documents/${id}/file`, form, {
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      })
    );
  },
};

export default documentService;
