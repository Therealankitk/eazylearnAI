export const MAX_FILE_SIZE_MB = 25;
export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.pptx', '.doc', '.ppt', '.txt', '.md', '.jpg', '.jpeg', '.png', '.webp'];
export const MAX_FLASHCARD_SETS = 5;
export const MAX_QUIZ_QUESTIONS = 30;
export const MAX_QUIZ_DOCUMENTS = 5;

export const FOLDER_COLORS = [
  { value: '#6366F1', name: 'Indigo' },
  { value: '#3B82F6', name: 'Blue' },
  { value: '#06B6D4', name: 'Cyan' },
  { value: '#10B981', name: 'Emerald' },
  { value: '#84CC16', name: 'Lime' },
  { value: '#EAB308', name: 'Gold' },
  { value: '#F97316', name: 'Orange' },
  { value: '#EF4444', name: 'Red' },
  { value: '#EC4899', name: 'Pink' },
  { value: '#A855F7', name: 'Purple' },
  { value: '#14B8A6', name: 'Teal' },
  { value: '#64748B', name: 'Slate' },
];

export const DIFFICULTY = {
  easy: { label: 'Easy', color: '#16A34A', soft: 'rgba(22,163,74,0.14)' },
  medium: { label: 'Medium', color: '#D97706', soft: 'rgba(217,119,6,0.15)' },
  hard: { label: 'Hard', color: '#E11D48', soft: 'rgba(225,29,72,0.14)' },
};

export const FILE_TYPE_META = {
  pdf: { label: 'PDF', color: '#E5484D' },
  docx: { label: 'DOCX', color: '#2F6FEB' },
  doc: { label: 'DOC', color: '#2F6FEB' },
  pptx: { label: 'PPTX', color: '#E8772E' },
  ppt: { label: 'PPT', color: '#E8772E' },
  txt: { label: 'TXT', color: '#64748B' },
  image: { label: 'IMG', color: '#0E9F8E' },
};

export const scoreTone = (score) => {
  if (score === null || score === undefined) return { color: 'var(--muted)', label: 'Not attempted' };
  if (score >= 80) return { color: '#16A34A', label: 'Excellent' };
  if (score >= 60) return { color: '#65A30D', label: 'Good' };
  if (score >= 40) return { color: '#D97706', label: 'Keep going' };
  return { color: '#E11D48', label: 'Needs review' };
};
