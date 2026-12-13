import { BookOpen, FileUp, FolderPlus, Layers, Lightbulb, ListChecks, MessagesSquare, ScrollText, Trophy } from 'lucide-react';

export const ACTIVITY_META = {
  document_uploaded: { icon: FileUp, color: '#3B82F6', label: 'Upload' },
  flashcards_generated: { icon: Layers, color: '#A855F7', label: 'Flashcards' },
  flashcards_studied: { icon: BookOpen, color: '#8B5CF6', label: 'Study' },
  quiz_generated: { icon: ListChecks, color: '#F97316', label: 'Quiz' },
  quiz_completed: { icon: Trophy, color: '#16A34A', label: 'Result' },
  summary_generated: { icon: ScrollText, color: '#0EA5E9', label: 'Summary' },
  concept_explained: { icon: Lightbulb, color: '#EAB308', label: 'Explain' },
  chat: { icon: MessagesSquare, color: '#EC4899', label: 'Chat' },
  folder_created: { icon: FolderPlus, color: '#64748B', label: 'Folder' },
};

export const activityLink = (a) => {
  const doc = a.documentId ? `/documents/${a.documentId}` : null;
  switch (a.type) {
    case 'document_uploaded':
      return doc || '/documents';
    case 'flashcards_generated':
    case 'flashcards_studied':
      return a.flashcardSetId ? `/flashcards/${a.flashcardSetId}` : doc ? `${doc}?tab=flashcards` : '/flashcards';
    case 'quiz_generated':
      return a.quizId ? `/quizzes/${a.quizId}` : '/quizzes';
    case 'quiz_completed':
      return a.quizId ? `/quizzes/${a.quizId}/results` : '/quizzes';
    case 'summary_generated':
    case 'concept_explained':
      return doc ? `${doc}?tab=ai` : '/documents';
    case 'chat':
      return doc ? `${doc}?tab=chat` : '/documents';
    case 'folder_created':
      return a.folderId ? `/documents?folder=${a.folderId}` : '/documents';
    default:
      return '/dashboard';
  }
};
