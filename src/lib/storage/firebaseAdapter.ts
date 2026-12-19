import { firebaseMetadata } from '../firebase';
import type { StorageBackendStatus } from './types';

export const FIRESTORE_SCHEMA_BLUEPRINT = [
  { collection: 'users/{uid}', purpose: 'Private student profile, board, grade, goals, and theme preference' },
  { collection: 'users/{uid}/subjects/{subjectId}', purpose: 'Student-owned subjects and exam metadata' },
  { collection: 'users/{uid}/chapters/{chapterId}', purpose: 'Chapters and bounded topic mastery audit arrays' },
  { collection: 'users/{uid}/examAttempts/{attemptId}', purpose: 'Timed mock attempts, marks, negative marking, and reviews' },
  { collection: 'users/{uid}/tasks/{taskId}', purpose: 'Daily tasks, priorities, and completion state' },
  { collection: 'users/{uid}/scheduleBlocks/{blockId}', purpose: 'Weekly recurring study schedule blocks' },
  { collection: 'users/{uid}/examCountdowns/{countdownId}', purpose: 'Upcoming exam milestones and countdowns' },
  { collection: 'users/{uid}/resources/{resourceId}', purpose: 'Bookmarks and custom study library entries' },
  { collection: 'users/{uid}/tutorHistory/{messageId}', purpose: 'Immutable saved AI Tutor conversation history' },
  { collection: 'users/{uid}/activity/{dayKey}', purpose: 'Daily study hours activity logs' },
];

export function getFirebaseIntegrationStatus(): StorageBackendStatus {
  return {
    backend: 'firebase',
    configured: true,
    label: 'Firebase Auth & Cloud Firestore',
    description: `Connected to project ${firebaseMetadata.projectId} (database ${firebaseMetadata.firestoreDatabaseId}). Every record is isolated per authenticated student ID.`,
  };
}
