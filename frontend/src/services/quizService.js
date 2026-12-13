import api, { unwrap } from '../utils/api';

const quizService = {
  listAll: () => unwrap(api.get('/api/quizzes')).then((r) => r.data),
  listForDocument: (documentId) => unwrap(api.get(`/api/quizzes/document/${documentId}`)).then((r) => r.data),
  get: (id) => unwrap(api.get(`/api/quizzes/${id}`)).then((r) => r.data),
  submit: (id, answers) => unwrap(api.post(`/api/quizzes/${id}/submit`, { answers })).then((r) => r.data),
  results: (id) => unwrap(api.get(`/api/quizzes/${id}/results`)).then((r) => r.data),
  retake: (id) => unwrap(api.post(`/api/quizzes/${id}/retake`)),
  remove: (id) => unwrap(api.delete(`/api/quizzes/${id}`)),
};

export default quizService;
