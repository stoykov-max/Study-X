import type {
  Chapter,
  ExamAttempt,
  ExamQuestion,
  ExamQuestionReview,
  ExamResponse,
  Subject,
  Topic,
  TopicStatus,
  WeeklyActivityPoint,
} from '../types/study';

export const STATUS_WEIGHTS: Record<TopicStatus, number> = {
  Mastered: 100,
  Studied: 75,
  'Studied partially': 40,
  'Not revised': 55,
  'Not started': 0,
};

export interface ProgressBreakdown {
  totalTopics: number;
  percentage: number;
  counts: Record<TopicStatus, number>;
  pendingCount: number;
  masteredCount: number;
}

export function createEmptyStatusCounts(): Record<TopicStatus, number> {
  return {
    Mastered: 0,
    Studied: 0,
    'Studied partially': 0,
    'Not revised': 0,
    'Not started': 0,
  };
}

export function calculateTopicsProgress(topics: Topic[]): ProgressBreakdown {
  const counts = createEmptyStatusCounts();
  if (topics.length === 0) {
    return {
      totalTopics: 0,
      percentage: 0,
      counts,
      pendingCount: 0,
      masteredCount: 0,
    };
  }

  let weightSum = 0;
  for (const topic of topics) {
    counts[topic.status] += 1;
    weightSum += STATUS_WEIGHTS[topic.status];
  }

  const pendingCount =
    counts['Not started'] + counts['Not revised'] + counts['Studied partially'];

  return {
    totalTopics: topics.length,
    percentage: Math.round(weightSum / topics.length),
    counts,
    pendingCount,
    masteredCount: counts.Mastered,
  };
}

export function calculateChapterProgress(chapter: Chapter): ProgressBreakdown {
  return calculateTopicsProgress(chapter.topics);
}

export function calculateSubjectProgress(subject: Subject): ProgressBreakdown {
  const allTopics = subject.chapters.flatMap((c) => c.topics);
  return calculateTopicsProgress(allTopics);
}

export function calculateOverallProgress(subjects: Subject[]): ProgressBreakdown {
  const allTopics = subjects.flatMap((s) => s.chapters.flatMap((c) => c.topics));
  return calculateTopicsProgress(allTopics);
}

export interface PrioritizedTopic {
  topicId: string;
  topicTitle: string;
  status: TopicStatus;
  subjectId: string;
  subjectName: string;
  subjectColor: string;
  chapterId: string;
  chapterTitle: string;
  weightageMarks: number;
  estimatedMinutes: number;
  urgencyScore: number;
  reason: string;
}

export function prioritizePendingTopics(
  subjects: Subject[],
  limit = 8,
): PrioritizedTopic[] {
  const statusUrgency: Record<TopicStatus, number> = {
    'Not started': 50,
    'Not revised': 40,
    'Studied partially': 32,
    Studied: 8,
    Mastered: 0,
  };

  const items: PrioritizedTopic[] = [];

  for (const subject of subjects) {
    const examMs = new Date(subject.examDate).getTime();
    const daysToExam = Number.isFinite(examMs)
      ? Math.max(0, Math.ceil((examMs - Date.now()) / (1000 * 60 * 60 * 24)))
      : 60;
    const examFactor = daysToExam <= 7 ? 30 : daysToExam <= 21 ? 20 : daysToExam <= 45 ? 10 : 4;

    for (const chapter of subject.chapters) {
      for (const topic of chapter.topics) {
        if (topic.status === 'Mastered' || topic.status === 'Studied') {
          continue;
        }
        const difficultyBonus =
          topic.difficulty === 'Advanced' ? 12 : topic.difficulty === 'Moderate' ? 7 : 3;
        const urgencyScore =
          statusUrgency[topic.status] +
          examFactor +
          Math.min(18, Math.round(chapter.weightageMarks * 1.2)) +
          difficultyBonus;

        let reason = 'Needs attention before next assessment';
        if (topic.status === 'Not started' && daysToExam <= 21) {
          reason = `Not started · Exam in ${daysToExam} days`;
        } else if (topic.status === 'Not revised') {
          reason = 'Studied once · Revision overdue';
        } else if (topic.status === 'Studied partially') {
          reason = 'Partially covered · Complete practice set';
        } else if (chapter.weightageMarks >= 10) {
          reason = `High weightage (${chapter.weightageMarks} marks)`;
        }

        items.push({
          topicId: topic.id,
          topicTitle: topic.title,
          status: topic.status,
          subjectId: subject.id,
          subjectName: subject.name,
          subjectColor: subject.color,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          weightageMarks: chapter.weightageMarks,
          estimatedMinutes: topic.estimatedMinutes,
          urgencyScore,
          reason,
        });
      }
    }
  }

  return items.sort((a, b) => b.urgencyScore - a.urgencyScore).slice(0, limit);
}

export interface ExamScoringOptions {
  marksPerMcq: number;
  marksPerShort: number;
  marksPerLong: number;
  negativeMarkingEnabled: boolean;
  negativeMarksMcq: number;
}

export interface ComputedExamScore {
  totalMarks: number;
  obtainedMarks: number;
  negativeMarksTotal: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  pendingReviewCount: number;
  reviews: ExamQuestionReview[];
}

function roundToTwo(n: number): number {
  return Math.round(n * 100) / 100;
}

export function scoreExamSession(
  questions: ExamQuestion[],
  responses: Record<string, ExamResponse>,
  options: ExamScoringOptions,
): ComputedExamScore {
  let totalMarks = 0;
  let obtainedMarks = 0;
  let negativeMarksTotal = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  let pendingReviewCount = 0;

  const reviews: ExamQuestionReview[] = questions.map((q) => {
    const maxMarks =
      q.type === 'mcq'
        ? options.marksPerMcq
        : q.type === 'short'
          ? options.marksPerShort
          : options.marksPerLong;

    totalMarks += maxMarks;
    const response = responses[q.id];

    if (q.type === 'mcq') {
      const selected = response?.selectedOptionIndex;
      const correctIdx = q.correctOptionIndex ?? 0;
      const correctLabel = q.options?.[correctIdx] ?? 'N/A';

      if (selected === undefined || selected === null) {
        unattemptedCount += 1;
        return {
          questionId: q.id,
          prompt: q.prompt,
          type: q.type,
          subjectId: q.subjectId,
          chapterTitle: q.chapterTitle,
          maxMarks,
          awardedMarks: 0,
          negativeApplied: 0,
          status: 'unattempted',
          studentAnswerLabel: 'Not attempted',
          correctAnswerLabel: correctLabel,
          explanation: q.explanation,
        };
      }

      const studentLabel = q.options?.[selected] ?? `Option ${selected + 1}`;
      if (selected === correctIdx) {
        correctCount += 1;
        obtainedMarks += maxMarks;
        return {
          questionId: q.id,
          prompt: q.prompt,
          type: q.type,
          subjectId: q.subjectId,
          chapterTitle: q.chapterTitle,
          maxMarks,
          awardedMarks: maxMarks,
          negativeApplied: 0,
          status: 'correct',
          studentAnswerLabel: studentLabel,
          correctAnswerLabel: correctLabel,
          explanation: q.explanation,
        };
      }

      incorrectCount += 1;
      const penalty = options.negativeMarkingEnabled
        ? Math.max(0, options.negativeMarksMcq)
        : 0;
      obtainedMarks -= penalty;
      negativeMarksTotal += penalty;
      return {
        questionId: q.id,
        prompt: q.prompt,
        type: q.type,
        subjectId: q.subjectId,
        chapterTitle: q.chapterTitle,
        maxMarks,
        awardedMarks: roundToTwo(-penalty),
        negativeApplied: roundToTwo(penalty),
        status: 'incorrect',
        studentAnswerLabel: studentLabel,
        correctAnswerLabel: correctLabel,
        explanation: q.explanation,
      };
    }

    // Short or long answer: check if attempted & evaluate keyword coverage or self-assessed score
    const text = response?.textAnswer?.trim() ?? '';
    if (!text) {
      unattemptedCount += 1;
      return {
        questionId: q.id,
        prompt: q.prompt,
        type: q.type,
        subjectId: q.subjectId,
        chapterTitle: q.chapterTitle,
        maxMarks,
        awardedMarks: 0,
        negativeApplied: 0,
        status: 'unattempted',
        studentAnswerLabel: 'Not attempted',
        correctAnswerLabel: q.modelAnswer,
        explanation: q.explanation,
      };
    }

    if (typeof response?.selfAssessedScore === 'number') {
      const clamped = Math.max(0, Math.min(maxMarks, response.selfAssessedScore));
      obtainedMarks += clamped;
      if (clamped >= maxMarks * 0.6) {
        correctCount += 1;
      } else {
        incorrectCount += 1;
      }
      return {
        questionId: q.id,
        prompt: q.prompt,
        type: q.type,
        subjectId: q.subjectId,
        chapterTitle: q.chapterTitle,
        maxMarks,
        awardedMarks: roundToTwo(clamped),
        negativeApplied: 0,
        status: clamped >= maxMarks * 0.6 ? 'correct' : 'incorrect',
        studentAnswerLabel: text,
        correctAnswerLabel: q.modelAnswer,
        explanation: q.explanation,
      };
    }

    // Unreviewed subjective response: mark pending-review instead of inflating scores
    pendingReviewCount += 1;
    return {
      questionId: q.id,
      prompt: q.prompt,
      type: q.type,
      subjectId: q.subjectId,
      chapterTitle: q.chapterTitle,
      maxMarks,
      awardedMarks: 0,
      negativeApplied: 0,
      status: 'pending-review',
      studentAnswerLabel: text,
      correctAnswerLabel: q.modelAnswer,
      explanation: q.explanation,
    };
  });

  const safeObtained = roundToTwo(obtainedMarks);
  const percentage =
    totalMarks > 0 ? Math.max(0, Math.min(100, Math.round((safeObtained / totalMarks) * 100))) : 0;

  return {
    totalMarks: roundToTwo(totalMarks),
    obtainedMarks: safeObtained,
    negativeMarksTotal: roundToTwo(negativeMarksTotal),
    percentage,
    correctCount,
    incorrectCount,
    unattemptedCount,
    pendingReviewCount,
    reviews,
  };
}

export function recalculateAttemptFromReviews(attempt: ExamAttempt): ExamAttempt {
  let obtainedMarks = 0;
  let negativeMarksTotal = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  let pendingReviewCount = 0;

  for (const r of attempt.reviews) {
    obtainedMarks += r.awardedMarks;
    negativeMarksTotal += r.negativeApplied;
    if (r.status === 'correct') correctCount += 1;
    else if (r.status === 'incorrect') incorrectCount += 1;
    else if (r.status === 'pending-review') pendingReviewCount += 1;
    else unattemptedCount += 1;
  }

  const safeObtained = roundToTwo(obtainedMarks);
  const percentage =
    attempt.totalMarks > 0
      ? Math.max(0, Math.min(100, Math.round((safeObtained / attempt.totalMarks) * 100)))
      : 0;

  return {
    ...attempt,
    obtainedMarks: safeObtained,
    negativeMarksTotal: roundToTwo(negativeMarksTotal),
    percentage,
    correctCount,
    incorrectCount,
    unattemptedCount,
    pendingReviewCount,
  };
}

export function computeDaysUntil(isoDate: string, nowMs = Date.now()): number {
  const target = new Date(isoDate).getTime();
  if (!Number.isFinite(target)) return 0;
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const diff = target - startOfToday.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface SubjectComparisonMetric {
  subjectId: string;
  name: string;
  shortName: string;
  progress: number;
  avgScore: number | null;
  hasAttempts: boolean;
  gradedMarksMax: number;
  accuracy: number;
  pendingTopics: number;
  color: string;
}

export function computeSubjectAnalytics(
  subjects: Subject[],
  attempts: ExamAttempt[],
): SubjectComparisonMetric[] {
  return subjects.map((subject) => {
    const progress = calculateSubjectProgress(subject);
    const subjectReviews = attempts.flatMap((a) =>
      a.reviews.filter((r) => r.subjectId === subject.id),
    );
    const maxSum = subjectReviews.reduce((acc, r) => acc + r.maxMarks, 0);
    const gotSum = subjectReviews.reduce((acc, r) => acc + Math.max(0, r.awardedMarks), 0);
    const attemptedReviews = subjectReviews.filter(
      (r) => r.status === 'correct' || r.status === 'incorrect',
    );
    const correctReviews = attemptedReviews.filter((r) => r.status === 'correct').length;

    const hasAttempts = maxSum > 0;
    const avgScore = hasAttempts ? Math.round((gotSum / maxSum) * 100) : null;
    const accuracy =
      attemptedReviews.length > 0
        ? Math.round((correctReviews / attemptedReviews.length) * 100)
        : 0;

    return {
      subjectId: subject.id,
      name: subject.name,
      shortName: subject.code,
      progress: progress.percentage,
      avgScore,
      hasAttempts,
      gradedMarksMax: roundToTwo(maxSum),
      accuracy,
      pendingTopics: progress.pendingCount,
      color: subject.color,
    };
  });
}

export function computeStrengthsAndWeaknesses(
  metrics: SubjectComparisonMetric[],
): { strengths: SubjectComparisonMetric[]; weaknesses: SubjectComparisonMetric[] } {
  if (metrics.length === 0) return { strengths: [], weaknesses: [] };
  const compositeScore = (m: SubjectComparisonMetric) =>
    m.avgScore === null ? m.progress : m.progress * 0.4 + m.avgScore * 0.6;
  const sorted = [...metrics].sort((a, b) => compositeScore(b) - compositeScore(a));
  const split = Math.max(1, Math.ceil(sorted.length / 2));
  return {
    strengths: sorted.slice(0, split),
    weaknesses: [...sorted.slice(split)].reverse(),
  };
}

export interface ActivityDayRecord extends WeeklyActivityPoint {
  dayKey: string; // ISO YYYY-MM-DD (UTC)
}

export const ISO_WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function getIsoDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function parseIsoDayUtc(dayKey: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return null;
  const parsed = new Date(`${dayKey}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getWeekdayShortLabel(dayKey: string): string {
  const d = parseIsoDayUtc(dayKey);
  if (!d) return 'Mon';
  // JS getUTCDay(): 0=Sun..6=Sat -> map to 0=Mon..6=Sun
  const idx = (d.getUTCDay() + 6) % 7;
  return ISO_WEEK_DAYS[idx];
}

export function getCurrentWeekDateKeys(now: Date = new Date()): string[] {
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayOffsetFromMonday = (todayUtc.getUTCDay() + 6) % 7;
  const monday = new Date(todayUtc);
  monday.setUTCDate(todayUtc.getUTCDate() - dayOffsetFromMonday);

  return ISO_WEEK_DAYS.map((_label, idx) => {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + idx);
    return getIsoDateKey(d);
  });
}

export function buildWeeklyActivitySeries(
  activityDocs: ActivityDayRecord[],
  dailyGoalHours: number,
  now: Date = new Date(),
): WeeklyActivityPoint[] {
  const byKey = new Map<string, ActivityDayRecord>();
  for (const rec of activityDocs) {
    if (!parseIsoDayUtc(rec.dayKey)) continue;
    byKey.set(rec.dayKey, rec);
  }
  const safeGoal = Number.isFinite(dailyGoalHours) && dailyGoalHours > 0 ? dailyGoalHours : 4;
  return getCurrentWeekDateKeys(now).map((dayKey, idx) => {
    const existing = byKey.get(dayKey);
    return {
      day: ISO_WEEK_DAYS[idx],
      hours: existing ? Math.max(0, Math.min(24, roundToTwo(existing.hours))) : 0,
      target: existing && existing.target > 0 ? roundToTwo(existing.target) : safeGoal,
      topicsCompleted: existing ? Math.max(0, Math.min(200, Math.floor(existing.topicsCompleted))) : 0,
    };
  });
}

export function calculateStudyStreak(
  activityDocs: ActivityDayRecord[],
  now: Date = new Date(),
): number {
  const activeDates = new Set<string>();
  for (const doc of activityDocs) {
    if (!parseIsoDayUtc(doc.dayKey)) continue;
    if (doc.hours > 0 || doc.topicsCompleted > 0) {
      activeDates.add(doc.dayKey);
    }
  }
  if (activeDates.size === 0) return 0;

  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayKey = getIsoDateKey(cursor);
  if (!activeDates.has(todayKey)) {
    // Allow ongoing streak if student studied yesterday and hasn't logged today yet
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!activeDates.has(getIsoDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeDates.has(getIsoDateKey(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export interface ActivityPeriodSummary {
  todayKey: string;
  todayHours: number;
  todayTopics: number;
  weeklyHours: number;
  weeklyTopics: number;
  weeklyTargetHours: number;
  activeDaysThisWeek: number;
  streakDays: number;
  totalLoggedHours: number;
}

export function summarizeActivityPeriod(
  activityDocs: ActivityDayRecord[],
  dailyGoalHours: number,
  now: Date = new Date(),
): ActivityPeriodSummary {
  const todayKey = getIsoDateKey(now);
  const safeGoal = Number.isFinite(dailyGoalHours) && dailyGoalHours > 0 ? dailyGoalHours : 4;
  const weekKeys = new Set(getCurrentWeekDateKeys(now));

  let todayHours = 0;
  let todayTopics = 0;
  let weeklyHours = 0;
  let weeklyTopics = 0;
  let activeDaysThisWeek = 0;
  let totalLoggedHours = 0;

  for (const doc of activityDocs) {
    if (!parseIsoDayUtc(doc.dayKey)) continue;
    const h = Math.max(0, doc.hours);
    const t = Math.max(0, Math.floor(doc.topicsCompleted));
    totalLoggedHours += h;

    if (doc.dayKey === todayKey) {
      todayHours += h;
      todayTopics += t;
    }
    if (weekKeys.has(doc.dayKey)) {
      weeklyHours += h;
      weeklyTopics += t;
      if (h > 0 || t > 0) activeDaysThisWeek += 1;
    }
  }

  return {
    todayKey,
    todayHours: roundToTwo(todayHours),
    todayTopics,
    weeklyHours: roundToTwo(weeklyHours),
    weeklyTopics,
    weeklyTargetHours: roundToTwo(safeGoal * 7),
    activeDaysThisWeek,
    streakDays: calculateStudyStreak(activityDocs, now),
    totalLoggedHours: roundToTwo(totalLoggedHours),
  };
}

export function validateTaskInput(input: {
  title: string;
  dueDate: string;
  durationMinutes: number;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.title.trim()) {
    errors.title = 'Task title is required.';
  } else if (input.title.trim().length < 3) {
    errors.title = 'Task title must be at least 3 characters.';
  }
  if (!input.dueDate.trim() || Number.isNaN(new Date(input.dueDate).getTime())) {
    errors.dueDate = 'Select a valid due date.';
  }
  if (!Number.isFinite(input.durationMinutes) || input.durationMinutes < 10 || input.durationMinutes > 480) {
    errors.durationMinutes = 'Duration must be between 10 and 480 minutes.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateExamConfigInput(input: {
  title: string;
  subjectIds: string[];
  includeTypes: string[];
  durationMinutes: number;
  questionCount: number;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.title.trim()) {
    errors.title = 'Enter a name for this exam.';
  }
  if (input.subjectIds.length === 0) {
    errors.subjectIds = 'Select at least one subject.';
  }
  if (input.includeTypes.length === 0) {
    errors.includeTypes = 'Choose at least one question format.';
  }
  if (!Number.isFinite(input.durationMinutes) || input.durationMinutes < 5 || input.durationMinutes > 180) {
    errors.durationMinutes = 'Duration must be between 5 and 180 minutes.';
  }
  if (!Number.isFinite(input.questionCount) || input.questionCount < 1 || input.questionCount > 50) {
    errors.questionCount = 'Select between 1 and 50 questions.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
