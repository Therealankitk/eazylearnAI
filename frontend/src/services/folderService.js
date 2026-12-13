import api, { unwrap } from '../utils/api';

const folderService = {
  list: () => unwrap(api.get('/api/folders')).then((r) => r.data),
  create: (payload) => unwrap(api.post('/api/folders', payload)).then((r) => r.data),
  update: (id, payload) => unwrap(api.put(`/api/folders/${id}`, payload)).then((r) => r.data),
  remove: (id) => unwrap(api.delete(`/api/folders/${id}`)),
};

export default folderService;
