import api, { unwrap } from '../utils/api';

const aiService = {
  generateFlashcards: (documentId, count) => unwrap(api.post('/api/ai/generate-flashcards', { documentId, count })),
  generateQuiz: ({ documentIds, title, numQuestions, difficulty }) =>
    unwrap(api.post('/api/ai/generate-quiz', { documentIds, title, numQuestions, difficulty })),
  summary: (documentId, regenerate = false) =>
    unwrap(api.post('/api/ai/summary', { documentId, regenerate })).then((r) => r.data),
  chat: (documentId, question) => unwrap(api.post('/api/ai/chat', { documentId, question })).then((r) => r.data),
  chatHistory: (documentId) => unwrap(api.get(`/api/ai/chat/${documentId}`)).then((r) => r.data),
  clearChat: (documentId) => unwrap(api.delete(`/api/ai/chat/${documentId}`)),
  explain: (documentId, concept) => unwrap(api.post('/api/ai/explain', { documentId, concept })).then((r) => r.data),
  usage: () => unwrap(api.get('/api/ai/usage')).then((r) => r.data),
  adminUsage: (days = 7) => unwrap(api.get('/api/admin/ai-usage', { params: { days } })).then((r) => r.data),
};

export default aiService;
