import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeeklyActivitySeries,
  calculateOverallProgress,
  calculateStudyStreak,
  calculateSubjectProgress,
  calculateTopicsProgress,
  computeSubjectAnalytics,
  formatTimer,
  prioritizePendingTopics,
  recalculateAttemptFromReviews,
  scoreExamSession,
  summarizeActivityPeriod,
  validateExamConfigInput,
  validateTaskInput,
} from './academicMath';
import type { ExamQuestion, Subject, Topic } from '../types/study';

function makeTopic(id: string, status: Topic['status']): Topic {
  return {
    id,
    title: `Topic ${id}`,
    status,
    estimatedMinutes: 45,
    difficulty: 'Moderate',
    lastUpdated: '2026-12-10',
    notes: '',
    lessonsTotal: 3,
    lessonsCompleted: status === 'Mastered' ? 3 : status === 'Studied' ? 2 : 0,
  };
}

test('calculateTopicsProgress computes weighted percentages and pending counts', () => {
  const topics: Topic[] = [
    makeTopic('1', 'Mastered'),          // 100
    makeTopic('2', 'Studied'),           // 75
    makeTopic('3', 'Not revised'),       // 55
    makeTopic('4', 'Studied partially'), // 40
    makeTopic('5', 'Not started'),       // 0
  ];
  const res = calculateTopicsProgress(topics);
  assert.equal(res.totalTopics, 5);
  assert.equal(res.percentage, Math.round((100 + 75 + 55 + 40 + 0) / 5));
  assert.equal(res.masteredCount, 1);
  assert.equal(res.pendingCount, 3);
  assert.equal(res.counts['Not started'], 1);
  assert.equal(res.counts['Not revised'], 1);
  assert.equal(res.counts['Studied partially'], 1);
});

test('calculateTopicsProgress handles empty list safely', () => {
  const res = calculateTopicsProgress([]);
  assert.equal(res.totalTopics, 0);
  assert.equal(res.percentage, 0);
  assert.equal(res.pendingCount, 0);
});

test('scoreExamSession applies positive marks, negative marking, and pending subjective review', () => {
  const questions: ExamQuestion[] = [
    {
      id: 'q1',
      subjectId: 'phy',
      chapterTitle: 'Mechanics',
      type: 'mcq',
      prompt: 'SI unit of force?',
      options: ['Joule', 'Newton', 'Watt', 'Pascal'],
      correctOptionIndex: 1,
      modelAnswer: 'Newton',
      explanation: 'Force is measured in Newtons (kg·m/s²).',
      marks: 4,
    },
    {
      id: 'q2',
      subjectId: 'phy',
      chapterTitle: 'Optics',
      type: 'mcq',
      prompt: 'Speed of light in vacuum?',
      options: ['3×10⁸ m/s', '3×10⁶ m/s', '1.5×10⁸ m/s', '3×10⁵ m/s'],
      correctOptionIndex: 0,
      modelAnswer: '3×10⁸ m/s',
      explanation: 'c ≈ 2.998×10⁸ m/s.',
      marks: 4,
    },
    {
      id: 'q3',
      subjectId: 'phy',
      chapterTitle: 'Thermodynamics',
      type: 'short',
      prompt: 'State the first law of thermodynamics.',
      modelAnswer: 'ΔU = Q - W',
      explanation: 'Energy conservation for thermodynamic systems.',
      marks: 3,
    },
  ];

  const scored = scoreExamSession(
    questions,
    {
      q1: { questionId: 'q1', selectedOptionIndex: 1 }, // +4
      q2: { questionId: 'q2', selectedOptionIndex: 2 }, // -1 negative
      q3: { questionId: 'q3', textAnswer: 'Change in internal energy equals heat supplied minus work done.' }, // pending review
    },
    {
      marksPerMcq: 4,
      marksPerShort: 3,
      marksPerLong: 5,
      negativeMarkingEnabled: true,
      negativeMarksMcq: 1,
    },
  );

  assert.equal(scored.totalMarks, 11);
  assert.equal(scored.obtainedMarks, 3);
  assert.equal(scored.negativeMarksTotal, 1);
  assert.equal(scored.correctCount, 1);
  assert.equal(scored.incorrectCount, 1);
  assert.equal(scored.pendingReviewCount, 1);
  assert.equal(scored.unattemptedCount, 0);
  assert.equal(scored.percentage, 27);
});

test('scoreExamSession respects disabled negative marking', () => {
  const questions: ExamQuestion[] = [
    {
      id: 'q1',
      subjectId: 'math',
      chapterTitle: 'Algebra',
      type: 'mcq',
      prompt: '2 + 2 = ?',
      options: ['3', '4', '5', '6'],
      correctOptionIndex: 1,
      modelAnswer: '4',
      explanation: 'Basic arithmetic.',
      marks: 4,
    },
  ];
  const scored = scoreExamSession(
    questions,
    { q1: { questionId: 'q1', selectedOptionIndex: 0 } },
    {
      marksPerMcq: 4,
      marksPerShort: 3,
      marksPerLong: 5,
      negativeMarkingEnabled: false,
      negativeMarksMcq: 1,
    },
  );
  assert.equal(scored.obtainedMarks, 0);
  assert.equal(scored.negativeMarksTotal, 0);
});

test('recalculateAttemptFromReviews updates totals after self-assessment', () => {
  const updated = recalculateAttemptFromReviews({
    id: 'att-1',
    examTitle: 'Test',
    subjectIds: ['phy'],
    date: '2026-12-18',
    durationMinutes: 30,
    timeSpentSeconds: 900,
    totalMarks: 10,
    obtainedMarks: 4,
    negativeMarksTotal: 0,
    percentage: 40,
    correctCount: 1,
    incorrectCount: 0,
    unattemptedCount: 0,
    pendingReviewCount: 1,
    negativeMarkingEnabled: true,
    negativeMarksMcq: 1,
    reviews: [
      {
        questionId: 'q1',
        prompt: 'Q1',
        type: 'mcq',
        subjectId: 'phy',
        chapterTitle: 'Mechanics',
        maxMarks: 4,
        awardedMarks: 4,
        negativeApplied: 0,
        status: 'correct',
        studentAnswerLabel: 'A',
        correctAnswerLabel: 'A',
        explanation: 'Exp',
      },
      {
        questionId: 'q2',
        prompt: 'Q2',
        type: 'long',
        subjectId: 'phy',
        chapterTitle: 'Waves',
        maxMarks: 6,
        awardedMarks: 5,
        negativeApplied: 0,
        status: 'correct',
        studentAnswerLabel: 'Ans',
        correctAnswerLabel: 'Model',
        explanation: 'Exp',
      },
    ],
  });
  assert.equal(updated.obtainedMarks, 9);
  assert.equal(updated.percentage, 90);
  assert.equal(updated.pendingReviewCount, 0);
  assert.equal(updated.correctCount, 2);
});

test('prioritizePendingTopics ranks not started urgent exam topics highest', () => {
  const subjects: Subject[] = [
    {
      id: 's1',
      name: 'Physics',
      code: 'PHY',
      instructor: 'Dr. Rao',
      color: '#3B82F6',
      description: '',
      examDate: new Date(Date.now() + 5 * 86400000).toISOString(),
      chapters: [
        {
          id: 'c1',
          title: 'Optics',
          order: 1,
          weightageMarks: 12,
          targetDate: '2026-12-22',
          topics: [
            makeTopic('mastered-t', 'Mastered'),
            makeTopic('not-started-t', 'Not started'),
          ],
        },
      ],
    },
    {
      id: 's2',
      name: 'History',
      code: 'HIS',
      instructor: 'Ms. Sen',
      color: '#8B5CF6',
      description: '',
      examDate: new Date(Date.now() + 50 * 86400000).toISOString(),
      chapters: [
        {
          id: 'c2',
          title: 'Modern Era',
          order: 1,
          weightageMarks: 5,
          targetDate: '2027-02-01',
          topics: [makeTopic('partial-t', 'Studied partially')],
        },
      ],
    },
  ];

  const prioritized = prioritizePendingTopics(subjects, 5);
  assert.equal(prioritized.length, 2);
  assert.equal(prioritized[0].topicId, 'not-started-t');
  assert.equal(calculateOverallProgress(subjects).totalTopics, 3);
  assert.equal(calculateSubjectProgress(subjects[0]).percentage, 50);
  const analytics = computeSubjectAnalytics(subjects, []);
  assert.equal(analytics.length, 2);
  assert.equal(analytics[0].hasAttempts, false);
  assert.equal(analytics[0].avgScore, null);
});

test('formatTimer and validators behave cleanly', () => {
  assert.equal(formatTimer(125), '02:05');
  assert.equal(formatTimer(-5), '00:00');
  assert.equal(validateTaskInput({ title: '', dueDate: '2026-12-25', durationMinutes: 30 }).valid, false);
  assert.equal(validateTaskInput({ title: 'Revise Optics', dueDate: '2026-12-25', durationMinutes: 45 }).valid, true);
  assert.equal(
    validateExamConfigInput({
      title: 'Mock',
      subjectIds: [],
      includeTypes: ['mcq'],
      durationMinutes: 30,
      questionCount: 5,
    }).valid,
    false,
  );
  assert.equal(
    validateExamConfigInput({
      title: 'Mock',
      subjectIds: ['phy'],
      includeTypes: ['mcq', 'short'],
      durationMinutes: 30,
      questionCount: 5,
    }).valid,
    true,
  );
});

test('buildWeeklyActivitySeries aggregates current calendar week and excludes prior weeks', () => {
  // Wednesday 2026-12-16 -> week is Mon 2026-12-14 .. Sun 2026-12-20
  const now = new Date('2026-12-16T12:00:00.000Z');
  const docs = [
    { dayKey: '2026-12-10', day: 'Thu', hours: 5, target: 4, topicsCompleted: 3 }, // prior week
    { dayKey: '2026-12-14', day: 'Mon', hours: 2.5, target: 4, topicsCompleted: 1 },
    { dayKey: '2026-12-16', day: 'Wed', hours: 3.75, target: 4, topicsCompleted: 2 },
  ];
  const series = buildWeeklyActivitySeries(docs, 4, now);
  assert.equal(series.length, 7);
  assert.equal(series[0].day, 'Mon');
  assert.equal(series[0].hours, 2.5);
  assert.equal(series[1].hours, 0);
  assert.equal(series[2].hours, 3.75);
  assert.equal(series[3].hours, 0); // prior week Thu MUST NOT leak into current week

  const summary = summarizeActivityPeriod(docs, 4, now);
  assert.equal(summary.todayHours, 3.75);
  assert.equal(summary.weeklyHours, 6.25);
  assert.equal(summary.weeklyTopics, 3);
  assert.equal(summary.activeDaysThisWeek, 2);
});

test('calculateStudyStreak handles empty, today, yesterday, gaps, and zero-effort days', () => {
  const now = new Date('2026-12-16T12:00:00.000Z');
  assert.equal(calculateStudyStreak([], now), 0);

  // Consecutive ending today (Dec 14, 15, 16)
  assert.equal(
    calculateStudyStreak(
      [
        { dayKey: '2026-12-14', day: 'Mon', hours: 1, target: 4, topicsCompleted: 0 },
        { dayKey: '2026-12-15', day: 'Tue', hours: 0, target: 4, topicsCompleted: 1 },
        { dayKey: '2026-12-16', day: 'Wed', hours: 2, target: 4, topicsCompleted: 0 },
      ],
      now,
    ),
    3,
  );

  // Ongoing streak ending yesterday (Dec 14, 15) when today is unlogged
  assert.equal(
    calculateStudyStreak(
      [
        { dayKey: '2026-12-14', day: 'Mon', hours: 1.5, target: 4, topicsCompleted: 0 },
        { dayKey: '2026-12-15', day: 'Tue', hours: 2.0, target: 4, topicsCompleted: 0 },
      ],
      now,
    ),
    2,
  );

  // Gap on Dec 15 breaks streak
  assert.equal(
    calculateStudyStreak(
      [
        { dayKey: '2026-12-14', day: 'Mon', hours: 2, target: 4, topicsCompleted: 0 },
        { dayKey: '2026-12-15', day: 'Tue', hours: 0, target: 4, topicsCompleted: 0 },
        { dayKey: '2026-12-16', day: 'Wed', hours: 1, target: 4, topicsCompleted: 0 },
      ],
      now,
    ),
    1,
  );
});

