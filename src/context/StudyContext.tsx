import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_QUESTION_BANK, STUDENT_AVATAR_URL } from '../data/seedData';
import { useAuth } from './AuthContext';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import {
  type FirestoreActivityDoc,
  type FirestoreChapterDoc,
  type StudentFirestoreProfile,
  appendTutorMessagesDocs,
  clearAllStudentSubcollections,
  clearTutorHistoryDocs,
  createChapterDoc,
  createCountdownDoc,
  createExamAttemptDoc,
  createResourceDoc,
  createScheduleBlockDoc,
  createSubjectDoc,
  createTaskDoc,
  deleteChapterDoc,
  deleteCountdownDoc,
  deleteResourceDoc,
  deleteScheduleBlockDoc,
  deleteSubjectAndChaptersDoc,
  deleteTaskDoc,
  ensureStudentProfile,
  exportStudentBackup,
  importStudentBackupToFirestore,
  replaceStudentSyllabus,
  seedStarterCurriculumBatch,
  subscribeToStudentData,
  toggleBookmarkResourceDoc,
  toggleScheduleBlockDoc,
  toggleTaskDoc,
  updateChapterTopicsDoc,
  updateExamAttemptReviewDoc,
  updateStudentProfileDoc,
  updateStudentStreakDoc,
  updateStudentThemeDoc,
  upsertActivityDayDoc,
} from '../lib/storage/firestoreRepository';
import type {
  EducationBoard,
  ExamAttempt,
  ExamCountdown,
  ScheduleBlock,
  StudentProfile,
  StudyResource,
  StudyStoreData,
  StudyTask,
  Subject,
  ThemeMode,
  Topic,
  TopicStatus,
  TutorMessage,
} from '../types/study';
import {
  type ActivityPeriodSummary,
  buildWeeklyActivitySeries,
  getIsoDateKey,
  getWeekdayShortLabel,
  recalculateAttemptFromReviews,
  summarizeActivityPeriod,
} from '../utils/academicMath';

interface StudyContextValue {
  data: StudyStoreData;
  firestoreLoading: boolean;
  firestoreError: string | null;
  clearFirestoreError: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  updateProfile: (patch: Partial<StudentProfile>) => void;
  updateTopicStatus: (subjectId: string, chapterId: string, topicId: string, status: TopicStatus) => void;
  updateTopicNotes: (subjectId: string, chapterId: string, topicId: string, notes: string) => void;
  updateTopicLessons: (subjectId: string, chapterId: string, topicId: string, completed: number) => void;
  addTopic: (subjectId: string, chapterId: string, topic: Omit<Topic, 'id' | 'lastUpdated'>) => void;
  addChapter: (subjectId: string, title: string, weightageMarks: number, targetDate: string) => void;
  addSubject: (subject: Omit<Subject, 'id' | 'chapters'>) => void;
  deleteSubject: (subjectId: string) => void;
  deleteChapter: (subjectId: string, chapterId: string) => void;
  deleteTopic: (subjectId: string, chapterId: string, topicId: string) => void;
  applyBoardTemplate: (board: EducationBoard, grade: string) => Promise<void>;
  loadStarterCurriculum: () => Promise<void>;
  addExamAttempt: (attempt: ExamAttempt) => void;
  updateReviewScore: (attemptId: string, questionId: string, awardedMarks: number) => void;
  addTask: (task: Omit<StudyTask, 'id'>) => void;
  toggleTask: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  addScheduleBlock: (block: Omit<ScheduleBlock, 'id'>) => void;
  toggleScheduleBlock: (blockId: string) => void;
  deleteScheduleBlock: (blockId: string) => void;
  addCountdown: (countdown: Omit<ExamCountdown, 'id'>) => void;
  deleteCountdown: (countdownId: string) => void;
  toggleBookmarkResource: (resourceId: string) => void;
  addResource: (resource: Omit<StudyResource, 'id' | 'updatedAt' | 'bookmarked'>) => void;
  deleteResource: (resourceId: string) => void;
  appendTutorMessages: (messages: TutorMessage[]) => void;
  clearTutorHistory: () => void;
  logStudyActivity: (input: {
    dateKey?: string;
    hours: number;
    topicsCompleted?: number;
    mode?: 'add' | 'set';
  }) => Promise<void>;
  activitySummary: ActivityPeriodSummary;
  exportBackup: () => Promise<string>;
  importBackup: (rawJson: string) => Promise<string[]>;
  resetAllData: () => Promise<void>;
}

const StudyContext = createContext<StudyContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeEmptyProfile(): StudentFirestoreProfile {
  return {
    uid: '',
    name: 'Student',
    email: '',
    grade: 'Class 12',
    board: 'CBSE',
    targetExam: 'Board Finals',
    dailyGoalHours: 4,
    weeklyGoalHours: 28,
    theme: 'dark',
    avatarUrl: STUDENT_AVATAR_URL,
    streakDays: 0,
    sampleSeeded: false,
  };
}

export function StudyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user && user.emailVerified ? user.uid : null;

  const [profile, setProfile] = useState<StudentFirestoreProfile>(makeEmptyProfile);
  const [rawSubjects, setRawSubjects] = useState<Omit<Subject, 'chapters'>[]>([]);
  const [rawChapters, setRawChapters] = useState<FirestoreChapterDoc[]>([]);
  const [examAttempts, setExamAttempts] = useState<ExamAttempt[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [scheduleBlocks, setScheduleBlocks] = useState<ScheduleBlock[]>([]);
  const [examCountdowns, setExamCountdowns] = useState<ExamCountdown[]>([]);
  const [resources, setResources] = useState<StudyResource[]>([]);
  const [tutorHistory, setTutorHistory] = useState<TutorMessage[]>([]);
  const [activity, setActivity] = useState<FirestoreActivityDoc[]>([]);
  const [firestoreLoading, setFirestoreLoading] = useState<boolean>(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const reportError = useCallback((error: unknown) => {
    setFirestoreError(formatFirestoreErrorMessage(error));
  }, []);

  const clearFirestoreError = useCallback(() => {
    setFirestoreError(null);
  }, []);

  // Strict state isolation on sign-out / account switch
  useEffect(() => {
    if (!uid || !user) {
      setProfile(makeEmptyProfile());
      setRawSubjects([]);
      setRawChapters([]);
      setExamAttempts([]);
      setTasks([]);
      setScheduleBlocks([]);
      setExamCountdowns([]);
      setResources([]);
      setTutorHistory([]);
      setActivity([]);
      setFirestoreError(null);
      setFirestoreLoading(false);
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    setFirestoreLoading(true);
    setFirestoreError(null);
    // Immediately clear prior student's state before subscribing to the next UID
    setRawSubjects([]);
    setRawChapters([]);
    setExamAttempts([]);
    setTasks([]);
    setScheduleBlocks([]);
    setExamCountdowns([]);
    setResources([]);
    setTutorHistory([]);
    setActivity([]);

    void (async () => {
      try {
        const ensured = await ensureStudentProfile(user);
        if (cancelled) return;
        setProfile(ensured);

        unsubscribe = subscribeToStudentData(uid, {
          onProfile: (p) => {
            if (p) setProfile(p);
            setFirestoreLoading(false);
          },
          onSubjects: setRawSubjects,
          onChapters: setRawChapters,
          onAttempts: setExamAttempts,
          onTasks: setTasks,
          onScheduleBlocks: setScheduleBlocks,
          onCountdowns: setExamCountdowns,
          onResources: setResources,
          onTutorHistory: setTutorHistory,
          onActivity: setActivity,
          onError: (err) => {
            reportError(err);
            setFirestoreLoading(false);
          },
        });
      } catch (err) {
        if (!cancelled) {
          reportError(err);
          setFirestoreLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [uid, user, reportError]);

  // Sync HTML .dark class with authenticated student's theme preference
  useEffect(() => {
    const root = document.documentElement;
    if (profile.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile.theme]);

  const subjects = useMemo<Subject[]>(() => {
    const chaptersBySubject = new Map<string, Subject['chapters']>();
    for (const ch of rawChapters) {
      const list = chaptersBySubject.get(ch.subjectId) ?? [];
      list.push({
        id: ch.id,
        title: ch.title,
        order: ch.order,
        weightageMarks: ch.weightageMarks,
        targetDate: ch.targetDate,
        topics: ch.topics,
      });
      chaptersBySubject.set(ch.subjectId, list);
    }
    return rawSubjects.map((sub) => {
      const chs = chaptersBySubject.get(sub.id) ?? [];
      chs.sort((a, b) => a.order - b.order);
      return { ...sub, chapters: chs };
    });
  }, [rawSubjects, rawChapters]);

  const activitySummary = useMemo<ActivityPeriodSummary>(
    () => summarizeActivityPeriod(activity, profile.dailyGoalHours),
    [activity, profile.dailyGoalHours],
  );

  const weeklyActivity = useMemo(
    () => buildWeeklyActivitySeries(activity, profile.dailyGoalHours),
    [activity, profile.dailyGoalHours],
  );

  const data = useMemo<StudyStoreData>(
    () => ({
      schemaVersion: 2,
      isSampleData: profile.sampleSeeded,
      theme: profile.theme,
      profile: {
        name: profile.name,
        email: profile.email,
        grade: profile.grade,
        board: profile.board,
        targetExam: profile.targetExam,
        dailyGoalHours: profile.dailyGoalHours,
        weeklyGoalHours: profile.weeklyGoalHours,
        avatarUrl: profile.avatarUrl,
        streakDays: activitySummary.streakDays,
      },
      subjects,
      questionBank: INITIAL_QUESTION_BANK,
      examAttempts,
      tasks,
      scheduleBlocks,
      examCountdowns,
      resources,
      tutorHistory,
      weeklyActivity,
    }),
    [
      profile,
      activitySummary.streakDays,
      subjects,
      examAttempts,
      tasks,
      scheduleBlocks,
      examCountdowns,
      resources,
      tutorHistory,
      weeklyActivity,
    ],
  );

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      setProfile((prev) => ({ ...prev, theme }));
      if (!uid) return;
      void updateStudentThemeDoc(uid, theme).catch(reportError);
    },
    [uid, reportError],
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = profile.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }, [profile.theme, setTheme]);

  const updateProfile = useCallback(
    (patch: Partial<StudentProfile>) => {
      if (!uid) return;
      setProfile((prev) => ({ ...prev, ...patch }));
      void updateStudentProfileDoc(uid, {
        name: patch.name,
        grade: patch.grade,
        board: patch.board,
        targetExam: patch.targetExam,
        dailyGoalHours: patch.dailyGoalHours,
        weeklyGoalHours: patch.weeklyGoalHours,
        avatarUrl: patch.avatarUrl,
      }).catch(reportError);
    },
    [uid, reportError],
  );

  const mutateChapterTopics = useCallback(
    (chapterId: string, updater: (topics: Topic[]) => Topic[]) => {
      if (!uid) return;
      const target = rawChapters.find((c) => c.id === chapterId);
      if (!target) return;
      const updated = updater(target.topics);
      void updateChapterTopicsDoc(uid, chapterId, updated).catch(reportError);
    },
    [uid, rawChapters, reportError],
  );

  const logStudyActivity = useCallback(
    async (input: {
      dateKey?: string;
      hours: number;
      topicsCompleted?: number;
      mode?: 'add' | 'set';
    }) => {
      if (!uid) return;
      const dateKey = input.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(input.dateKey)
        ? input.dateKey
        : getIsoDateKey();
      const existing = activity.find((a) => a.dayKey === dateKey);
      const mode = input.mode ?? 'add';
      const nextHours =
        mode === 'set'
          ? input.hours
          : (existing?.hours ?? 0) + input.hours;
      const deltaTopics = input.topicsCompleted ?? 0;
      const nextTopics =
        mode === 'set'
          ? deltaTopics
          : (existing?.topicsCompleted ?? 0) + deltaTopics;
      const safeHours = Math.max(0, Math.min(24, Math.round(nextHours * 100) / 100));
      const safeTopics = Math.max(0, Math.min(200, Math.floor(nextTopics)));
      const dayLabel = getWeekdayShortLabel(dateKey);

      const nextActivityList: FirestoreActivityDoc[] = [
        ...activity.filter((a) => a.dayKey !== dateKey),
        {
          dayKey: dateKey,
          day: dayLabel,
          hours: safeHours,
          target: profile.dailyGoalHours,
          topicsCompleted: safeTopics,
        },
      ];
      const nextSummary = summarizeActivityPeriod(nextActivityList, profile.dailyGoalHours);

      try {
        await upsertActivityDayDoc(
          uid,
          dateKey,
          dayLabel,
          safeHours,
          profile.dailyGoalHours,
          safeTopics,
        );
        if (nextSummary.streakDays !== profile.streakDays) {
          await updateStudentStreakDoc(uid, nextSummary.streakDays);
        }
      } catch (err) {
        reportError(err);
        throw err;
      }
    },
    [uid, activity, profile.dailyGoalHours, profile.streakDays, reportError],
  );

  const updateTopicStatus = useCallback(
    (_subjectId: string, chapterId: string, topicId: string, status: TopicStatus) => {
      const today = getIsoDateKey();
      const chapter = rawChapters.find((c) => c.id === chapterId);
      const prevTopic = chapter?.topics.find((t) => t.id === topicId);
      const wasDone = prevTopic?.status === 'Mastered' || prevTopic?.status === 'Studied';
      const nowDone = status === 'Mastered' || status === 'Studied';

      mutateChapterTopics(chapterId, (topics) =>
        topics.map((t) => {
          if (t.id !== topicId) return t;
          const lessonsCompleted =
            status === 'Mastered'
              ? t.lessonsTotal
              : status === 'Not started'
                ? 0
                : t.lessonsCompleted;
          return { ...t, status, lastUpdated: today, lessonsCompleted };
        }),
      );

      if (uid && prevTopic && !wasDone && nowDone) {
        void logStudyActivity({ dateKey: today, hours: 0, topicsCompleted: 1, mode: 'add' }).catch(
          () => {
            /* Error already surfaced via reportError inside logStudyActivity */
          },
        );
      }
    },
    [uid, rawChapters, mutateChapterTopics, logStudyActivity],
  );

  const updateTopicNotes = useCallback(
    (_subjectId: string, chapterId: string, topicId: string, notes: string) => {
      const today = new Date().toISOString().slice(0, 10);
      mutateChapterTopics(chapterId, (topics) =>
        topics.map((t) => (t.id !== topicId ? t : { ...t, notes, lastUpdated: today })),
      );
    },
    [mutateChapterTopics],
  );

  const updateTopicLessons = useCallback(
    (_subjectId: string, chapterId: string, topicId: string, completed: number) => {
      const today = new Date().toISOString().slice(0, 10);
      mutateChapterTopics(chapterId, (topics) =>
        topics.map((t) => {
          if (t.id !== topicId) return t;
          const clamped = Math.max(0, Math.min(t.lessonsTotal, completed));
          let nextStatus: TopicStatus = t.status;
          if (clamped === 0) nextStatus = 'Not started';
          else if (clamped === t.lessonsTotal && t.status !== 'Mastered') nextStatus = 'Studied';
          else if (clamped > 0 && t.status === 'Not started') nextStatus = 'Studied partially';
          return { ...t, lessonsCompleted: clamped, status: nextStatus, lastUpdated: today };
        }),
      );
    },
    [mutateChapterTopics],
  );

  const addTopic = useCallback(
    (_subjectId: string, chapterId: string, topic: Omit<Topic, 'id' | 'lastUpdated'>) => {
      const today = new Date().toISOString().slice(0, 10);
      mutateChapterTopics(chapterId, (topics) => [
        ...topics,
        { ...topic, id: makeId('topic'), lastUpdated: today },
      ]);
    },
    [mutateChapterTopics],
  );

  const addChapter = useCallback(
    (subjectId: string, title: string, weightageMarks: number, targetDate: string) => {
      if (!uid) return;
      const existingCount = rawChapters.filter((c) => c.subjectId === subjectId).length;
      void createChapterDoc(uid, subjectId, {
        id: makeId('ch'),
        title: title.trim(),
        order: existingCount + 1,
        weightageMarks,
        targetDate,
        topics: [],
      }).catch(reportError);
    },
    [uid, rawChapters, reportError],
  );

  const addSubject = useCallback(
    (subject: Omit<Subject, 'id' | 'chapters'>) => {
      if (!uid) return;
      void createSubjectDoc(uid, { ...subject, id: makeId('sub') }).catch(reportError);
    },
    [uid, reportError],
  );

  const deleteSubject = useCallback(
    (subjectId: string) => {
      if (!uid) return;
      const chIds = rawChapters.filter((c) => c.subjectId === subjectId).map((c) => c.id);
      void deleteSubjectAndChaptersDoc(uid, subjectId, chIds).catch(reportError);
    },
    [uid, rawChapters, reportError],
  );

  const deleteChapter = useCallback(
    (_subjectId: string, chapterId: string) => {
      if (!uid) return;
      void deleteChapterDoc(uid, chapterId).catch(reportError);
    },
    [uid, reportError],
  );

  const deleteTopic = useCallback(
    (_subjectId: string, chapterId: string, topicId: string) => {
      mutateChapterTopics(chapterId, (topics) => topics.filter((t) => t.id !== topicId));
    },
    [mutateChapterTopics],
  );

  const applyBoardTemplate = useCallback(
    async (board: EducationBoard, grade: string) => {
      if (!uid) return;
      try {
        await replaceStudentSyllabus(uid, board, grade);
      } catch (err) {
        reportError(err);
        throw err;
      }
    },
    [uid, reportError],
  );

  const loadStarterCurriculum = useCallback(async () => {
    if (!uid) return;
    try {
      await seedStarterCurriculumBatch(uid, profile.board, profile.grade);
    } catch (err) {
      reportError(err);
      throw err;
    }
  }, [uid, profile.board, profile.grade, reportError]);

  const addExamAttempt = useCallback(
    (attempt: ExamAttempt) => {
      if (!uid) return;
      void createExamAttemptDoc(uid, attempt).catch(reportError);
    },
    [uid, reportError],
  );

  const updateReviewScore = useCallback(
    (attemptId: string, questionId: string, awardedMarks: number) => {
      if (!uid) return;
      const att = examAttempts.find((a) => a.id === attemptId);
      if (!att) return;
      const updatedReviews = att.reviews.map((rev) => {
        if (rev.questionId !== questionId) return rev;
        const clamped = Math.max(0, Math.min(rev.maxMarks, awardedMarks));
        return {
          ...rev,
          awardedMarks: clamped,
          status: clamped >= rev.maxMarks * 0.6 ? ('correct' as const) : ('incorrect' as const),
        };
      });
      const recalc = recalculateAttemptFromReviews({ ...att, reviews: updatedReviews });
      void updateExamAttemptReviewDoc(uid, recalc).catch(reportError);
    },
    [uid, examAttempts, reportError],
  );

  const addTask = useCallback(
    (task: Omit<StudyTask, 'id'>) => {
      if (!uid) return;
      void createTaskDoc(uid, { ...task, id: makeId('task') }).catch(reportError);
    },
    [uid, reportError],
  );

  const toggleTask = useCallback(
    (taskId: string) => {
      if (!uid) return;
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;
      void toggleTaskDoc(uid, taskId, !target.completed).catch(reportError);
    },
    [uid, tasks, reportError],
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      if (!uid) return;
      void deleteTaskDoc(uid, taskId).catch(reportError);
    },
    [uid, reportError],
  );

  const addScheduleBlock = useCallback(
    (block: Omit<ScheduleBlock, 'id'>) => {
      if (!uid) return;
      void createScheduleBlockDoc(uid, { ...block, id: makeId('sb') }).catch(reportError);
    },
    [uid, reportError],
  );

  const toggleScheduleBlock = useCallback(
    (blockId: string) => {
      if (!uid) return;
      const target = scheduleBlocks.find((b) => b.id === blockId);
      if (!target) return;
      void toggleScheduleBlockDoc(uid, blockId, !target.completed).catch(reportError);
    },
    [uid, scheduleBlocks, reportError],
  );

  const deleteScheduleBlock = useCallback(
    (blockId: string) => {
      if (!uid) return;
      void deleteScheduleBlockDoc(uid, blockId).catch(reportError);
    },
    [uid, reportError],
  );

  const addCountdown = useCallback(
    (countdown: Omit<ExamCountdown, 'id'>) => {
      if (!uid) return;
      void createCountdownDoc(uid, { ...countdown, id: makeId('cd') }).catch(reportError);
    },
    [uid, reportError],
  );

  const deleteCountdown = useCallback(
    (countdownId: string) => {
      if (!uid) return;
      void deleteCountdownDoc(uid, countdownId).catch(reportError);
    },
    [uid, reportError],
  );

  const toggleBookmarkResource = useCallback(
    (resourceId: string) => {
      if (!uid) return;
      const target = resources.find((r) => r.id === resourceId);
      if (!target) return;
      void toggleBookmarkResourceDoc(uid, resourceId, !target.bookmarked).catch(reportError);
    },
    [uid, resources, reportError],
  );

  const addResource = useCallback(
    (resource: Omit<StudyResource, 'id' | 'updatedAt' | 'bookmarked'>) => {
      if (!uid) return;
      const today = new Date().toISOString().slice(0, 10);
      void createResourceDoc(uid, {
        ...resource,
        id: makeId('res'),
        updatedAt: today,
        bookmarked: true,
        isCustom: true,
      }).catch(reportError);
    },
    [uid, reportError],
  );

  const deleteResource = useCallback(
    (resourceId: string) => {
      if (!uid) return;
      void deleteResourceDoc(uid, resourceId).catch(reportError);
    },
    [uid, reportError],
  );

  const appendTutorMessages = useCallback(
    (messages: TutorMessage[]) => {
      if (!uid) return;
      void appendTutorMessagesDocs(uid, messages).catch(reportError);
    },
    [uid, reportError],
  );

  const clearTutorHistory = useCallback(() => {
    if (!uid) return;
    void clearTutorHistoryDocs(uid).catch(reportError);
  }, [uid, reportError]);

  const exportBackup = useCallback(async () => {
    if (!uid) throw new Error('You must be signed in to export a backup.');
    return exportStudentBackup(uid);
  }, [uid]);

  const importBackup = useCallback(
    async (rawJson: string) => {
      if (!uid) throw new Error('You must be signed in to import a backup.');
      return importStudentBackupToFirestore(uid, rawJson);
    },
    [uid],
  );

  const resetAllData = useCallback(async () => {
    if (!uid) return;
    await clearAllStudentSubcollections(uid);
  }, [uid]);

  const value = useMemo<StudyContextValue>(
    () => ({
      data,
      firestoreLoading,
      firestoreError,
      clearFirestoreError,
      setTheme,
      toggleTheme,
      updateProfile,
      updateTopicStatus,
      updateTopicNotes,
      updateTopicLessons,
      addTopic,
      addChapter,
      addSubject,
      deleteSubject,
      deleteChapter,
      deleteTopic,
      applyBoardTemplate,
      loadStarterCurriculum,
      addExamAttempt,
      updateReviewScore,
      addTask,
      toggleTask,
      deleteTask,
      addScheduleBlock,
      toggleScheduleBlock,
      deleteScheduleBlock,
      addCountdown,
      deleteCountdown,
      toggleBookmarkResource,
      addResource,
      deleteResource,
      appendTutorMessages,
      clearTutorHistory,
      logStudyActivity,
      activitySummary,
      exportBackup,
      importBackup,
      resetAllData,
    }),
    [
      data,
      firestoreLoading,
      firestoreError,
      clearFirestoreError,
      setTheme,
      toggleTheme,
      updateProfile,
      updateTopicStatus,
      updateTopicNotes,
      updateTopicLessons,
      addTopic,
      addChapter,
      addSubject,
      deleteSubject,
      deleteChapter,
      deleteTopic,
      applyBoardTemplate,
      loadStarterCurriculum,
      addExamAttempt,
      updateReviewScore,
      addTask,
      toggleTask,
      deleteTask,
      addScheduleBlock,
      toggleScheduleBlock,
      deleteScheduleBlock,
      addCountdown,
      deleteCountdown,
      toggleBookmarkResource,
      addResource,
      deleteResource,
      appendTutorMessages,
      clearTutorHistory,
      logStudyActivity,
      activitySummary,
      exportBackup,
      importBackup,
      resetAllData,
    ],
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy must be used within StudyProvider');
  return ctx;
}
