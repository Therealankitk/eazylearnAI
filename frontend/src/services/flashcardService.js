import api, { unwrap } from '../utils/api';

const flashcardService = {
  listAll: () => unwrap(api.get('/api/flashcards')).then((r) => r.data),
  listForDocument: (documentId) => unwrap(api.get(`/api/flashcards/document/${documentId}`)).then((r) => r.data),
  get: (id) => unwrap(api.get(`/api/flashcards/${id}`)).then((r) => r.data),
  review: (cardId) => unwrap(api.post(`/api/flashcards/cards/${cardId}/review`)).then((r) => r.data),
  toggleStar: (cardId) => unwrap(api.put(`/api/flashcards/cards/${cardId}/star`)).then((r) => r.data),
  reset: (id) => unwrap(api.post(`/api/flashcards/${id}/reset`)).then((r) => r.data),
  remove: (id) => unwrap(api.delete(`/api/flashcards/${id}`)),
};

export default flashcardService;
