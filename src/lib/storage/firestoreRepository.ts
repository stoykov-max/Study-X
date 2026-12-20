import {
  type Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  startAfter,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  INITIAL_EXAM_COUNTDOWNS,
  INITIAL_TASKS,
  STUDENT_AVATAR_URL,
  createBoardTemplateSubjects,
} from '../../data/seedData';
import type {
  Chapter,
  EducationBoard,
  ExamAttempt,
  ExamCountdown,
  ScheduleBlock,
  StudentProfile,
  StudyResource,
  StudyTask,
  Subject,
  ThemeMode,
  TutorMessage,
  WeeklyActivityPoint,
} from '../../types/study';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { createStudyXBackup, parseStudyXBackup, type ActivityBackupRecord, type StudyXBackup } from './backup';
import { deleteAllPages, splitIntoBatches } from './pagination';

export const EMPTY_WEEKLY_ACTIVITY: WeeklyActivityPoint[] = [
  { day: 'Mon', hours: 0, target: 4, topicsCompleted: 0 },
  { day: 'Tue', hours: 0, target: 4, topicsCompleted: 0 },
  { day: 'Wed', hours: 0, target: 4, topicsCompleted: 0 },
  { day: 'Thu', hours: 0, target: 4, topicsCompleted: 0 },
  { day: 'Fri', hours: 0, target: 4, topicsCompleted: 0 },
  { day: 'Sat', hours: 0, target: 4, topicsCompleted: 0 },
  { day: 'Sun', hours: 0, target: 4, topicsCompleted: 0 },
];

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export interface StudentFirestoreProfile extends StudentProfile {
  uid: string;
  theme: ThemeMode;
  sampleSeeded: boolean;
}

export interface FirestoreChapterDoc extends Chapter {
  subjectId: string;
}

export interface FirestoreActivityDoc extends WeeklyActivityPoint {
  dayKey: string;
}

export interface StudentSnapshotCallbacks {
  onProfile: (profile: StudentFirestoreProfile | null) => void;
  onSubjects: (subjects: Omit<Subject, 'chapters'>[]) => void;
  onChapters: (chapters: FirestoreChapterDoc[]) => void;
  onAttempts: (attempts: ExamAttempt[]) => void;
  onTasks: (tasks: StudyTask[]) => void;
  onScheduleBlocks: (blocks: ScheduleBlock[]) => void;
  onCountdowns: (countdowns: ExamCountdown[]) => void;
  onResources: (resources: StudyResource[]) => void;
  onTutorHistory: (messages: TutorMessage[]) => void;
  onActivity: (days: FirestoreActivityDoc[]) => void;
  onError: (error: unknown) => void;
}

export async function ensureStudentProfile(user: User): Promise<StudentFirestoreProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        name: typeof d.name === 'string' && d.name ? d.name : user.displayName || 'Student',
        email: typeof d.email === 'string' && d.email ? d.email : user.email || '',
        grade: typeof d.grade === 'string' && d.grade ? d.grade : 'Class 12',
        board: (d.board as EducationBoard) || 'CBSE',
        targetExam: typeof d.targetExam === 'string' ? d.targetExam : 'Board & Competitive Finals',
        dailyGoalHours: typeof d.dailyGoalHours === 'number' ? d.dailyGoalHours : 4,
        weeklyGoalHours: typeof d.weeklyGoalHours === 'number' ? d.weeklyGoalHours : 28,
        theme: d.theme === 'light' ? 'light' : 'dark',
        avatarUrl: typeof d.avatarUrl === 'string' && d.avatarUrl ? d.avatarUrl : user.photoURL || STUDENT_AVATAR_URL,
        streakDays: typeof d.streakDays === 'number' ? d.streakDays : 0,
        sampleSeeded: Boolean(d.sampleSeeded),
      };
    }

    const email = user.email || '';
    const displayName = (user.displayName || email.split('@')[0] || 'Student').slice(0, 120);
    const created: StudentFirestoreProfile = {
      uid: user.uid,
      name: displayName,
      email,
      grade: 'Class 12',
      board: 'CBSE',
      targetExam: 'Board Finals',
      dailyGoalHours: 4,
      weeklyGoalHours: 28,
      theme: 'dark',
      avatarUrl: (user.photoURL || STUDENT_AVATAR_URL).slice(0, 500),
      streakDays: 0,
      sampleSeeded: false,
    };

    await setDoc(ref, {
      ...created,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToStudentData(uid: string, cb: StudentSnapshotCallbacks): () => void {
  const unsubscribers: Unsubscribe[] = [];

  const safeErr = (op: OperationType, path: string) => (err: unknown) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      cb.onError(wrapped);
    }
  };

  unsubscribers.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) {
          cb.onProfile(null);
          return;
        }
        const d = snap.data();
        cb.onProfile({
          uid,
          name: typeof d.name === 'string' ? d.name : 'Student',
          email: typeof d.email === 'string' ? d.email : '',
          grade: typeof d.grade === 'string' ? d.grade : 'Class 12',
          board: (d.board as EducationBoard) || 'CBSE',
          targetExam: typeof d.targetExam === 'string' ? d.targetExam : 'Board Finals',
          dailyGoalHours: typeof d.dailyGoalHours === 'number' ? d.dailyGoalHours : 4,
          weeklyGoalHours: typeof d.weeklyGoalHours === 'number' ? d.weeklyGoalHours : 28,
          theme: d.theme === 'light' ? 'light' : 'dark',
          avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : STUDENT_AVATAR_URL,
          streakDays: typeof d.streakDays === 'number' ? d.streakDays : 0,
          sampleSeeded: Boolean(d.sampleSeeded),
        });
      },
      safeErr(OperationType.GET, `users/${uid}`),
    ),
  );

  const watchCol = <T,>(
    sub: string,
    maxDocs: number,
    mapDoc: (id: string, data: Record<string, unknown>) => T,
    deliver: (items: T[]) => void,
  ) => {
    const colPath = `users/${uid}/${sub}`;
    const q = query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(maxDocs));
    unsubscribers.push(
      onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((docSnap) => mapDoc(docSnap.id, docSnap.data()));
          deliver(items);
        },
        safeErr(OperationType.LIST, colPath),
      ),
    );
  };

  watchCol<Omit<Subject, 'chapters'>>(
    'subjects',
    50,
    (id, d) => ({
      id,
      name: String(d.name ?? ''),
      code: String(d.code ?? ''),
      instructor: typeof d.instructor === 'string' ? d.instructor : '',
      color: typeof d.color === 'string' ? d.color : '#3B82F6',
      description: typeof d.description === 'string' ? d.description : '',
      examDate: typeof d.examDate === 'string' ? d.examDate : '',
    }),
    cb.onSubjects,
  );

  watchCol<FirestoreChapterDoc>(
    'chapters',
    100,
    (id, d) => ({
      id,
      subjectId: String(d.subjectId ?? ''),
      title: String(d.title ?? ''),
      order: typeof d.order === 'number' ? d.order : 1,
      weightageMarks: typeof d.weightageMarks === 'number' ? d.weightageMarks : 0,
      targetDate: typeof d.targetDate === 'string' ? d.targetDate : '',
      topics: Array.isArray(d.topics) ? (d.topics as Chapter['topics']) : [],
    }),
    cb.onChapters,
  );

  watchCol<ExamAttempt>(
    'examAttempts',
    50,
    (id, d) => ({
      id,
      examTitle: String(d.examTitle ?? ''),
      subjectIds: Array.isArray(d.subjectIds) ? (d.subjectIds as string[]) : [],
      date: typeof d.date === 'string' ? d.date : '',
      durationMinutes: typeof d.durationMinutes === 'number' ? d.durationMinutes : 0,
      timeSpentSeconds: typeof d.timeSpentSeconds === 'number' ? d.timeSpentSeconds : 0,
      totalMarks: typeof d.totalMarks === 'number' ? d.totalMarks : 0,
      obtainedMarks: typeof d.obtainedMarks === 'number' ? d.obtainedMarks : 0,
      negativeMarksTotal: typeof d.negativeMarksTotal === 'number' ? d.negativeMarksTotal : 0,
      percentage: typeof d.percentage === 'number' ? d.percentage : 0,
      correctCount: typeof d.correctCount === 'number' ? d.correctCount : 0,
      incorrectCount: typeof d.incorrectCount === 'number' ? d.incorrectCount : 0,
      unattemptedCount: typeof d.unattemptedCount === 'number' ? d.unattemptedCount : 0,
      pendingReviewCount: typeof d.pendingReviewCount === 'number' ? d.pendingReviewCount : 0,
      negativeMarkingEnabled: Boolean(d.negativeMarkingEnabled),
      negativeMarksMcq: typeof d.negativeMarksMcq === 'number' ? d.negativeMarksMcq : 0,
      reviews: Array.isArray(d.reviews) ? (d.reviews as ExamAttempt['reviews']) : [],
    }),
    (items) => {
      items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      cb.onAttempts(items);
    },
  );

  watchCol<StudyTask>(
    'tasks',
    100,
    (id, d) => ({
      id,
      title: String(d.title ?? ''),
      subjectId: String(d.subjectId ?? ''),
      chapterTitle: typeof d.chapterTitle === 'string' ? d.chapterTitle : undefined,
      dueDate: typeof d.dueDate === 'string' ? d.dueDate : '',
      durationMinutes: typeof d.durationMinutes === 'number' ? d.durationMinutes : 30,
      priority: (d.priority as StudyTask['priority']) || 'Medium',
      completed: Boolean(d.completed),
      type: (d.type as StudyTask['type']) || 'Revision',
    }),
    (items) => {
      items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      cb.onTasks(items);
    },
  );

  watchCol<ScheduleBlock>(
    'scheduleBlocks',
    100,
    (id, d) => ({
      id,
      dayOfWeek: typeof d.dayOfWeek === 'number' ? d.dayOfWeek : 0,
      startTime: String(d.startTime ?? '08:00'),
      endTime: String(d.endTime ?? '09:00'),
      subjectId: String(d.subjectId ?? ''),
      title: String(d.title ?? ''),
      completed: Boolean(d.completed),
    }),
    cb.onScheduleBlocks,
  );

  watchCol<ExamCountdown>(
    'examCountdowns',
    50,
    (id, d) => ({
      id,
      title: String(d.title ?? ''),
      subjectId: typeof d.subjectId === 'string' ? d.subjectId : undefined,
      date: typeof d.date === 'string' ? d.date : '',
      syllabusNote: typeof d.syllabusNote === 'string' ? d.syllabusNote : '',
    }),
    (items) => {
      items.sort((a, b) => a.date.localeCompare(b.date));
      cb.onCountdowns(items);
    },
  );

  watchCol<StudyResource>(
    'resources',
    100,
    (id, d) => ({
      id,
      title: String(d.title ?? ''),
      subjectId: String(d.subjectId ?? ''),
      category: (d.category as StudyResource['category']) || 'Lecture Notes',
      format: (d.format as StudyResource['format']) || 'Notes',
      sizeLabel: typeof d.sizeLabel === 'string' ? d.sizeLabel : 'Note',
      updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
      summary: typeof d.summary === 'string' ? d.summary : '',
      bookmarked: Boolean(d.bookmarked),
      isCustom: typeof d.isCustom === 'boolean' ? d.isCustom : undefined,
      externalUrl: typeof d.externalUrl === 'string' ? d.externalUrl : undefined,
    }),
    cb.onResources,
  );

  watchCol<TutorMessage>(
    'tutorHistory',
    60,
    (id, d) => ({
      id,
      role: (d.role as TutorMessage['role']) || 'assistant',
      mode: (d.mode as TutorMessage['mode']) || 'concept',
      content: String(d.content ?? ''),
      timestamp: typeof d.timestamp === 'string' ? d.timestamp : '',
      subjectName: typeof d.subjectName === 'string' ? d.subjectName : 'General',
      chapterTitle: typeof d.chapterTitle === 'string' ? d.chapterTitle : undefined,
      model: typeof d.model === 'string' ? d.model : undefined,
    }),
    (items) => {
      items.sort((a, b) => a.id.localeCompare(b.id));
      cb.onTutorHistory(items);
    },
  );

  watchCol<FirestoreActivityDoc>(
    'activity',
    90,
    (id, d) => ({
      dayKey: id,
      day: String(d.day ?? id),
      hours: typeof d.hours === 'number' ? d.hours : 0,
      target: typeof d.target === 'number' ? d.target : 4,
      topicsCompleted: typeof d.topicsCompleted === 'number' ? d.topicsCompleted : 0,
    }),
    (items) => {
      items.sort((a, b) => a.dayKey.localeCompare(b.dayKey));
      cb.onActivity(items);
    },
  );

  return () => {
    for (const unsub of unsubscribers) unsub();
  };
}

export async function updateStudentProfileDoc(
  uid: string,
  patch: Partial<Pick<StudentProfile, 'name' | 'grade' | 'board' | 'targetExam' | 'dailyGoalHours' | 'weeklyGoalHours' | 'avatarUrl'>> & {
    theme?: ThemeMode;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean = stripUndefined({
      ...patch,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudentThemeDoc(uid: string, theme: ThemeMode): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), { theme, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudentStreakDoc(uid: string, streakDays: number): Promise<void> {
  const path = `users/${uid}`;
  const clamped = Math.max(0, Math.min(3650, Math.floor(streakDays)));
  try {
    await updateDoc(doc(db, 'users', uid), {
      streakDays: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertActivityDayDoc(
  uid: string,
  dayKey: string,
  day: string,
  hours: number,
  target: number,
  topicsCompleted: number,
): Promise<void> {
  const safeKey = sanitizeId(dayKey, 'day');
  const path = `users/${uid}/activity/${safeKey}`;
  const clampedHours = Math.max(0, Math.min(24, Math.round(hours * 100) / 100));
  const clampedTarget = Math.max(0, Math.min(24, Math.round(target * 100) / 100));
  const clampedTopics = Math.max(0, Math.min(200, Math.floor(topicsCompleted)));
  try {
    await setDoc(doc(db, 'users', uid, 'activity', safeKey), {
      dayKey: safeKey,
      ownerId: uid,
      day: day.slice(0, 12),
      hours: clampedHours,
      target: clampedTarget,
      topicsCompleted: clampedTopics,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createSubjectDoc(uid: string, subject: Omit<Subject, 'chapters'>): Promise<void> {
  const id = sanitizeId(subject.id, 'sub');
  const path = `users/${uid}/subjects/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'subjects', id),
      stripUndefined({
        id,
        ownerId: uid,
        name: subject.name.slice(0, 100),
        code: subject.code.slice(0, 10),
        instructor: (subject.instructor || '').slice(0, 120),
        color: /^#[0-9a-fA-F]{6}$/.test(subject.color) ? subject.color : '#3B82F6',
        description: (subject.description || '').slice(0, 400),
        examDate: (subject.examDate || '').slice(0, 32),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSubjectAndChaptersDoc(
  uid: string,
  subjectId: string,
  chapterIds: string[],
): Promise<void> {
  const path = `users/${uid}/subjects/${subjectId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'subjects', subjectId));
    for (const chId of chapterIds) {
      batch.delete(doc(db, 'users', uid, 'chapters', chId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createChapterDoc(uid: string, subjectId: string, chapter: Chapter): Promise<void> {
  const id = sanitizeId(chapter.id, 'ch');
  const path = `users/${uid}/chapters/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chapters', id), {
      id,
      ownerId: uid,
      subjectId: sanitizeId(subjectId, 'sub'),
      title: chapter.title.slice(0, 160),
      order: chapter.order,
      weightageMarks: Math.max(0, Math.min(200, chapter.weightageMarks)),
      targetDate: (chapter.targetDate || '').slice(0, 32),
      topics: chapter.topics.slice(0, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChapterTopicsDoc(
  uid: string,
  chapterId: string,
  topics: Chapter['topics'],
): Promise<void> {
  const path = `users/${uid}/chapters/${chapterId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chapters', chapterId), {
      topics: topics.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChapterDoc(uid: string, chapterId: string): Promise<void> {
  const path = `users/${uid}/chapters/${chapterId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'chapters', chapterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createExamAttemptDoc(uid: string, attempt: ExamAttempt): Promise<void> {
  const id = sanitizeId(attempt.id, 'att');
  const path = `users/${uid}/examAttempts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'examAttempts', id), {
      ...attempt,
      id,
      ownerId: uid,
      examTitle: attempt.examTitle.slice(0, 160),
      subjectIds: attempt.subjectIds.slice(0, 20),
      reviews: attempt.reviews.slice(0, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExamAttemptReviewDoc(uid: string, attempt: ExamAttempt): Promise<void> {
  const path = `users/${uid}/examAttempts/${attempt.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'examAttempts', attempt.id), {
      obtainedMarks: attempt.obtainedMarks,
      negativeMarksTotal: attempt.negativeMarksTotal,
      percentage: attempt.percentage,
      correctCount: attempt.correctCount,
      incorrectCount: attempt.incorrectCount,
      unattemptedCount: attempt.unattemptedCount,
      pendingReviewCount: attempt.pendingReviewCount,
      reviews: attempt.reviews.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTaskDoc(uid: string, task: StudyTask): Promise<void> {
  const id = sanitizeId(task.id, 'task');
  const path = `users/${uid}/tasks/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'tasks', id),
      stripUndefined({
        ...task,
        id,
        ownerId: uid,
        title: task.title.slice(0, 200),
        durationMinutes: Math.max(10, Math.min(480, task.durationMinutes)),
        chapterTitle: task.chapterTitle ? task.chapterTitle.slice(0, 160) : undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleTaskDoc(uid: string, taskId: string, completed: boolean): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTaskDoc(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createScheduleBlockDoc(uid: string, block: ScheduleBlock): Promise<void> {
  const id = sanitizeId(block.id, 'sb');
  const path = `users/${uid}/scheduleBlocks/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'scheduleBlocks', id), {
      ...block,
      id,
      ownerId: uid,
      title: block.title.slice(0, 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleScheduleBlockDoc(uid: string, blockId: string, completed: boolean): Promise<void> {
  const path = `users/${uid}/scheduleBlocks/${blockId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'scheduleBlocks', blockId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteScheduleBlockDoc(uid: string, blockId: string): Promise<void> {
  const path = `users/${uid}/scheduleBlocks/${blockId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'scheduleBlocks', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCountdownDoc(uid: string, countdown: ExamCountdown): Promise<void> {
  const id = sanitizeId(countdown.id, 'cd');
  const path = `users/${uid}/examCountdowns/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'examCountdowns', id),
      stripUndefined({
        ...countdown,
        id,
        ownerId: uid,
        title: countdown.title.slice(0, 160),
        syllabusNote: countdown.syllabusNote.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCountdownDoc(uid: string, countdownId: string): Promise<void> {
  const path = `users/${uid}/examCountdowns/${countdownId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'examCountdowns', countdownId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createResourceDoc(uid: string, resource: StudyResource): Promise<void> {
  const id = sanitizeId(resource.id, 'res');
  const path = `users/${uid}/resources/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'resources', id),
      stripUndefined({
        ...resource,
        id,
        ownerId: uid,
        title: resource.title.slice(0, 180),
        summary: resource.summary.slice(0, 600),
        updatedAt: resource.updatedAt.slice(0, 32),
        createdAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleBookmarkResourceDoc(
  uid: string,
  resourceId: string,
  bookmarked: boolean,
): Promise<void> {
  const path = `users/${uid}/resources/${resourceId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'resources', resourceId), {
      bookmarked,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResourceDoc(uid: string, resourceId: string): Promise<void> {
  const path = `users/${uid}/resources/${resourceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'resources', resourceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function appendTutorMessagesDocs(uid: string, messages: TutorMessage[]): Promise<void> {
  const path = `users/${uid}/tutorHistory`;
  try {
    const batch = writeBatch(db);
    for (const msg of messages.slice(0, 10)) {
      const id = sanitizeId(msg.id, 'msg');
      batch.set(
        doc(db, 'users', uid, 'tutorHistory', id),
        stripUndefined({
          id,
          ownerId: uid,
          role: msg.role,
          mode: msg.mode,
          content: msg.content.slice(0, 12000),
          timestamp: msg.timestamp.slice(0, 40),
          subjectName: msg.subjectName.slice(0, 120),
          chapterTitle: msg.chapterTitle ? msg.chapterTitle.slice(0, 160) : undefined,
          model: msg.model ? msg.model.slice(0, 80) : undefined,
          createdAt: serverTimestamp(),
        }),
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteSnapshotsInBatches<T extends { ref: ReturnType<typeof doc> }>(
  snapshots: readonly T[],
): Promise<void> {
  for (const page of splitIntoBatches(snapshots)) {
    const batch = writeBatch(db);
    for (const snapshot of page) batch.delete(snapshot.ref);
    await batch.commit();
  }
}

async function deleteOwnedCollection(uid: string, subcollection: string): Promise<number> {
  const colPath = `users/${uid}/${subcollection}`;
  return deleteAllPages(
    async (pageSize) => {
      const snap = await getDocs(query(
        collection(db, 'users', uid, subcollection),
        where('ownerId', '==', uid),
        limit(pageSize),
      ));
      return snap.docs;
    },
    async (page) => {
      const batch = writeBatch(db);
      for (const snapshot of page) batch.delete(snapshot.ref);
      await batch.commit();
    },
  );
}

async function readAllOwnedDocs(uid: string, subcollection: string): Promise<QueryDocumentSnapshot[]> {
  const all: QueryDocumentSnapshot[] = [];
  const col = collection(db, 'users', uid, subcollection);
  let cursor: QueryDocumentSnapshot | undefined;
  for (let pageNumber = 0; pageNumber < 100_000; pageNumber += 1) {
    const snap = cursor
      ? await getDocs(query(col, where('ownerId', '==', uid), startAfter(cursor), limit(400)))
      : await getDocs(query(col, where('ownerId', '==', uid), limit(400)));
    if (snap.empty) return all;
    all.push(...snap.docs);
    if (snap.docs.length < 400) return all;
    cursor = snap.docs[snap.docs.length - 1];
  }
  throw new Error(`Reading ${subcollection} stopped after reaching the safety page limit.`);
}

export async function clearTutorHistoryDocs(uid: string): Promise<void> {
  const path = `users/${uid}/tutorHistory`;
  try {
    await deleteOwnedCollection(uid, 'tutorHistory');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replaceStudentSyllabus(
  uid: string,
  board: EducationBoard,
  grade: string,
): Promise<void> {
  const path = `users/${uid}`;
  let replacementStaged = false;
  try {
    const templates = createBoardTemplateSubjects(board, grade).slice(0, 3);
    const newSubjects: Array<{ id: string; data: Record<string, unknown> }> = [];
    const newChapters: Array<{ id: string; data: Record<string, unknown> }> = [];

    for (const subject of templates) {
      const subjectId = doc(collection(db, 'users', uid, 'subjects')).id;
      newSubjects.push({
        id: subjectId,
        data: stripUndefined({
          id: subjectId,
          ownerId: uid,
          name: subject.name.slice(0, 100),
          code: subject.code.slice(0, 10),
          instructor: subject.instructor.slice(0, 120),
          color: /^#[0-9a-fA-F]{6}$/.test(subject.color) ? subject.color : '#3B82F6',
          description: subject.description.slice(0, 400),
          examDate: subject.examDate.slice(0, 32),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      });

      const firstChapter = subject.chapters[0];
      if (firstChapter) {
        const chapterId = doc(collection(db, 'users', uid, 'chapters')).id;
        newChapters.push({
          id: chapterId,
          data: {
            id: chapterId,
            ownerId: uid,
            subjectId,
            title: firstChapter.title.slice(0, 160),
            order: firstChapter.order,
            weightageMarks: Math.max(0, Math.min(200, firstChapter.weightageMarks)),
            targetDate: firstChapter.targetDate.slice(0, 32),
            topics: firstChapter.topics.slice(0, 50),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    await replaceOnlySyllabusCollections({
      readPreviousSubjects: () => readAllOwnedDocs(uid, 'subjects'),
      readPreviousChapters: () => readAllOwnedDocs(uid, 'chapters'),
      stageReplacement: async () => {
        const stagedBatch = writeBatch(db);
        for (const subject of newSubjects) {
          stagedBatch.set(doc(db, 'users', uid, 'subjects', subject.id), subject.data);
        }
        for (const chapter of newChapters) {
          stagedBatch.set(doc(db, 'users', uid, 'chapters', chapter.id), chapter.data);
        }
        stagedBatch.update(doc(db, 'users', uid), {
          board,
          grade,
          sampleSeeded: true,
          updatedAt: serverTimestamp(),
        });
        await stagedBatch.commit();
      },
      markReplacementStaged: () => { replacementStaged = true; },
      deletePreviousSubjects: (records) => deleteSnapshotsInBatches(records),
      deletePreviousChapters: (records) => deleteSnapshotsInBatches(records),
    });
  } catch (error) {
    if (replacementStaged) {
      throw new Error('The new syllabus was saved, but cleanup of some previous syllabus records failed. No non-syllabus collections were targeted; retry the replacement to finish cleanup.');
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedStarterCurriculumBatch(
  uid: string,
  board: EducationBoard,
  grade: string,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const templateSubjects = createBoardTemplateSubjects(board, grade).slice(0, 3);
    const batch = writeBatch(db);

    // Explicitly bounded to <= 10 documents total:
    // up to 3 subjects + up to 3 chapters + 2 tasks + 1 countdown + 1 profile update = 10 writes max.
    for (const subject of templateSubjects) {
      const subId = sanitizeId(subject.id, 'sub');
      batch.set(
        doc(db, 'users', uid, 'subjects', subId),
        stripUndefined({
          id: subId,
          ownerId: uid,
          name: subject.name.slice(0, 100),
          code: subject.code.slice(0, 10),
          instructor: subject.instructor.slice(0, 120),
          color: /^#[0-9a-fA-F]{6}$/.test(subject.color) ? subject.color : '#3B82F6',
          description: subject.description.slice(0, 400),
          examDate: subject.examDate.slice(0, 32),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      const firstChapter = subject.chapters[0];
      if (firstChapter) {
        const chId = sanitizeId(firstChapter.id, 'ch');
        batch.set(doc(db, 'users', uid, 'chapters', chId), {
          id: chId,
          ownerId: uid,
          subjectId: subId,
          title: firstChapter.title.slice(0, 160),
          order: firstChapter.order,
          weightageMarks: Math.max(0, Math.min(200, firstChapter.weightageMarks)),
          targetDate: firstChapter.targetDate.slice(0, 32),
          topics: firstChapter.topics.slice(0, 50),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const task of INITIAL_TASKS.slice(0, 2)) {
      const taskId = sanitizeId(task.id, 'task');
      batch.set(
        doc(db, 'users', uid, 'tasks', taskId),
        stripUndefined({
          ...task,
          id: taskId,
          ownerId: uid,
          subjectId: templateSubjects[0]?.id ?? task.subjectId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    const countdown = INITIAL_EXAM_COUNTDOWNS[0];
    if (countdown) {
      const cdId = sanitizeId(countdown.id, 'cd');
      batch.set(
        doc(db, 'users', uid, 'examCountdowns', cdId),
        stripUndefined({
          ...countdown,
          id: cdId,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    batch.update(doc(db, 'users', uid), {
      board,
      grade,
      sampleSeeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearAllStudentSubcollections(uid: string): Promise<void> {
  const subcollections = [
    'subjects',
    'chapters',
    'examAttempts',
    'tasks',
    'scheduleBlocks',
    'examCountdowns',
    'resources',
    'tutorHistory',
    'activity',
  ];

  try {
    for (const sub of subcollections) {
      await deleteOwnedCollection(uid, sub);
    }
    await updateDoc(doc(db, 'users', uid), {
      sampleSeeded: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

type BackupDocument = {
  collectionName: string;
  id: string;
  data: Record<string, unknown>;
};

function backupDocument(uid: string, collectionName: string, id: string, fields: object): BackupDocument {
  const fieldRecord = fields as Record<string, unknown>;
  return {
    collectionName,
    id,
    data: stripUndefined({
      ...fieldRecord,
      id,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: fieldRecord.updatedAt ?? serverTimestamp(),
    }),
  };
}

function buildBackupDocuments(uid: string, backup: StudyXBackup): BackupDocument[] {
  const rows: BackupDocument[] = [];
  for (const subject of backup.collections.subjects) {
    const { chapters, ...subjectFields } = subject;
    rows.push(backupDocument(uid, 'subjects', subject.id, subjectFields));
    for (const chapter of chapters) {
      const { id, ...chapterFields } = chapter;
      rows.push(backupDocument(uid, 'chapters', id, { ...chapterFields, subjectId: subject.id }));
    }
  }
  for (const attempt of backup.collections.examAttempts) rows.push(backupDocument(uid, 'examAttempts', attempt.id, attempt));
  for (const task of backup.collections.tasks) rows.push(backupDocument(uid, 'tasks', task.id, task));
  for (const block of backup.collections.scheduleBlocks) rows.push(backupDocument(uid, 'scheduleBlocks', block.id, block));
  for (const countdown of backup.collections.examCountdowns) rows.push(backupDocument(uid, 'examCountdowns', countdown.id, countdown));
  for (const resource of backup.collections.resources) rows.push(backupDocument(uid, 'resources', resource.id, resource));
  for (const message of backup.collections.tutorHistory) rows.push(backupDocument(uid, 'tutorHistory', message.id, message));
  for (const activity of backup.collections.activity) {
    rows.push({
      collectionName: 'activity',
      id: activity.dayKey,
      data: {
        dayKey: activity.dayKey,
        ownerId: uid,
        day: activity.day,
        hours: activity.hours,
        target: activity.target,
        topicsCompleted: activity.topicsCompleted,
        updatedAt: serverTimestamp(),
      },
    });
  }
  return rows;
}

function pickedDocument<T>(snapshot: QueryDocumentSnapshot, keys: readonly string[]): T {
  const raw = snapshot.data();
  const result: Record<string, unknown> = { id: snapshot.id };
  for (const key of keys) {
    if (raw[key] !== undefined) result[key] = raw[key];
  }
  return result as T;
}

export async function exportStudentBackup(uid: string): Promise<string> {
  try {
    const profileSnapshot = await getDoc(doc(db, 'users', uid));
    if (!profileSnapshot.exists()) throw new Error('Student profile is unavailable for backup.');
    const profileData = profileSnapshot.data();
    const subjectDocs = await readAllOwnedDocs(uid, 'subjects');
    const chapterDocs = await readAllOwnedDocs(uid, 'chapters');
    const attempts = (await readAllOwnedDocs(uid, 'examAttempts')).map((d) => pickedDocument(d, [
      'examTitle', 'subjectIds', 'date', 'durationMinutes', 'timeSpentSeconds', 'totalMarks',
      'obtainedMarks', 'negativeMarksTotal', 'percentage', 'correctCount', 'incorrectCount',
      'unattemptedCount', 'pendingReviewCount', 'negativeMarkingEnabled', 'negativeMarksMcq', 'reviews',
    ]));
    const tasks = (await readAllOwnedDocs(uid, 'tasks')).map((d) => pickedDocument(d, [
      'title', 'subjectId', 'chapterTitle', 'dueDate', 'durationMinutes', 'priority', 'completed', 'type',
    ]));
    const scheduleBlocks = (await readAllOwnedDocs(uid, 'scheduleBlocks')).map((d) => pickedDocument(d, [
      'dayOfWeek', 'startTime', 'endTime', 'subjectId', 'title', 'completed',
    ]));
    const examCountdowns = (await readAllOwnedDocs(uid, 'examCountdowns')).map((d) => pickedDocument(d, [
      'title', 'subjectId', 'date', 'syllabusNote',
    ]));
    const resources = (await readAllOwnedDocs(uid, 'resources')).map((d) => pickedDocument(d, [
      'title', 'subjectId', 'category', 'format', 'sizeLabel', 'updatedAt', 'summary', 'bookmarked', 'isCustom', 'externalUrl',
    ]));
    const tutorHistory = (await readAllOwnedDocs(uid, 'tutorHistory')).map((d) => pickedDocument(d, [
      'role', 'mode', 'content', 'timestamp', 'subjectName', 'chapterTitle', 'model',
    ]));
    const activity: ActivityBackupRecord[] = (await readAllOwnedDocs(uid, 'activity')).map((d) => {
      const raw = d.data();
      return {
        dayKey: d.id,
        day: String(raw.day ?? ''),
        hours: Number(raw.hours),
        target: Number(raw.target),
        topicsCompleted: Number(raw.topicsCompleted),
      };
    });

    const chaptersBySubject = new Map<string, Array<Record<string, unknown>>>();
    const knownSubjectIds = new Set(subjectDocs.map((d) => d.id));
    for (const chapterDoc of chapterDocs) {
      const raw = chapterDoc.data();
      const subjectId = String(raw.subjectId ?? '');
      if (!knownSubjectIds.has(subjectId)) {
        throw new Error('Backup stopped because an unassigned chapter record needs repair first. No backup file was created.');
      }
      const chapters = chaptersBySubject.get(subjectId) ?? [];
      chapters.push(pickedDocument(chapterDoc, ['title', 'order', 'weightageMarks', 'targetDate', 'topics']));
      chaptersBySubject.set(subjectId, chapters);
    }
    const subjects = subjectDocs.map((d) => ({
      ...pickedDocument<Record<string, unknown>>(d, ['name', 'code', 'instructor', 'color', 'description', 'examDate']),
      chapters: (chaptersBySubject.get(d.id) ?? []).sort((a, b) => Number(a.order) - Number(b.order)),
    }));

    const backup = createStudyXBackup({
      profile: {
        name: String(profileData.name ?? ''),
        grade: String(profileData.grade ?? ''),
        board: profileData.board as EducationBoard,
        targetExam: String(profileData.targetExam ?? ''),
        dailyGoalHours: Number(profileData.dailyGoalHours),
        weeklyGoalHours: Number(profileData.weeklyGoalHours),
        avatarUrl: String(profileData.avatarUrl ?? ''),
      },
      theme: (profileData.theme === 'light' ? 'light' : 'dark') as ThemeMode,
      collections: {
        subjects: subjects as unknown as StudyXBackup['collections']['subjects'],
        examAttempts: attempts as unknown as StudyXBackup['collections']['examAttempts'],
        tasks: tasks as unknown as StudyXBackup['collections']['tasks'],
        scheduleBlocks: scheduleBlocks as unknown as StudyXBackup['collections']['scheduleBlocks'],
        examCountdowns: examCountdowns as unknown as StudyXBackup['collections']['examCountdowns'],
        resources: resources as unknown as StudyXBackup['collections']['resources'],
        tutorHistory: tutorHistory as unknown as StudyXBackup['collections']['tutorHistory'],
        activity,
      },
    });
    const json = JSON.stringify(backup, null, 2);
    const validated = parseStudyXBackup(json);
    if (new TextEncoder().encode(json).byteLength > 20 * 1024 * 1024) {
      throw new Error('Account data exceeds the 20 MB export limit.');
    }
    if (validated.warnings.length) throw new Error('Export validation returned unexpected warnings.');
    return json;
  } catch (error) {
    if (error instanceof Error && !error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function importStudentBackupToFirestore(uid: string, rawJson: string): Promise<string[]> {
  // Parsing and complete validation happen before any Firestore read or write.
  const { backup, warnings } = parseStudyXBackup(rawJson);
  const writes = buildBackupDocuments(uid, backup);
  const originalProfile = await getDoc(doc(db, 'users', uid));
  if (!originalProfile.exists()) throw new Error('Student profile is unavailable. Sign in again before importing.');
  let restored = 0;
  let existing = 0;

  try {
    // Transactions create only missing IDs. Existing records are never overwritten or deleted.
    for (const page of splitIntoBatches(writes, 100)) {
      const result = await runTransaction(db, async (transaction) => {
        const refs = page.map((entry) => doc(db, 'users', uid, entry.collectionName, entry.id));
        const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
        let createdInPage = 0;
        let existingInPage = 0;
        for (let index = 0; index < page.length; index += 1) {
          if (snapshots[index]?.exists()) {
            existingInPage += 1;
            continue;
          }
          transaction.set(refs[index]!, page[index]!.data);
          createdInPage += 1;
        }
        return { created: createdInPage, existing: existingInPage };
      });
      restored += result.created;
      existing += result.existing;
    }

    await updateStudentProfileDoc(uid, {
      name: backup.profile.name,
      board: backup.profile.board,
      grade: backup.profile.grade,
      targetExam: backup.profile.targetExam,
      dailyGoalHours: backup.profile.dailyGoalHours,
      weeklyGoalHours: backup.profile.weeklyGoalHours,
      avatarUrl: backup.profile.avatarUrl,
      theme: backup.theme,
    });
  } catch {
    throw new Error(
      `Backup import stopped after adding ${restored} of ${writes.length} missing records. Existing data was not cleared or overwritten. Retry the same backup to continue safely.`,
    );
  }

  if (existing > 0) {
    warnings.push(`${existing} backup records matched IDs already in this account and were left unchanged to protect current data.`);
  }
  warnings.push('Import adds missing records and updates profile preferences; records absent from the backup are preserved. Account email and derived streak are not imported.');
  return warnings;
}
import { replaceOnlySyllabusCollections } from './syllabusReplacement';
