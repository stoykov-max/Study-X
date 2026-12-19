import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { EXAM_ARENA_BANNER_URL } from '../data/seedData';
import type {
  ExamAttempt,
  ExamQuestion,
  ExamResponse,
  QuestionType,
} from '../types/study';
import {
  formatTimer,
  scoreExamSession,
  validateExamConfigInput,
} from '../utils/academicMath';
import {
  ConfirmDialog,
  EmptyState,
  PageHeading,
  SectionHeader,
  Surface,
} from '../components/ui/Primitives';

type ArenaView = 'hub' | 'running' | 'review';

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'Multiple Choice',
  short: 'Short Answer',
  long: 'Long Answer',
};

export function ExamArenaPage() {
  const { data, addExamAttempt, updateReviewScore } = useStudy();
  const [view, setView] = useState<ArenaView>('hub');
  const [bannerError, setBannerError] = useState(false);

  // Configuration state
  const [title, setTitle] = useState('Custom Mixed Assessment');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(() =>
    data.subjects.map((s) => s.id),
  );
  const [includeTypes, setIncludeTypes] = useState<QuestionType[]>(['mcq', 'short', 'long']);
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [questionCount, setQuestionCount] = useState(6);
  const [marksPerMcq, setMarksPerMcq] = useState(4);
  const [marksPerShort, setMarksPerShort] = useState(3);
  const [marksPerLong, setMarksPerLong] = useState(5);
  const [negativeMarkingEnabled, setNegativeMarkingEnabled] = useState(true);
  const [negativeMarksMcq, setNegativeMarksMcq] = useState(1);
  const [configErrors, setConfigErrors] = useState<Record<string, string>>({});

  // Live exam session state
  const [sessionQuestions, setSessionQuestions] = useState<ExamQuestion[]>([]);
  const [responses, setResponses] = useState<Record<string, ExamResponse>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [sessionDurationSeconds, setSessionDurationSeconds] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Review state
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);

  const availablePool = useMemo(
    () =>
      data.questionBank.filter(
        (q) =>
          selectedSubjects.includes(q.subjectId) &&
          includeTypes.includes(q.type),
      ),
    [data.questionBank, selectedSubjects, includeTypes],
  );

  useEffect(() => {
    if (selectedSubjects.length === 0 && data.subjects.length > 0) {
      setSelectedSubjects(data.subjects.map((s) => s.id));
    }
  }, [data.subjects, selectedSubjects.length]);

  const sortedAttempts = useMemo(
    () =>
      [...data.examAttempts].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      ),
    [data.examAttempts],
  );

  const activeAttempt: ExamAttempt | null = useMemo(
    () => data.examAttempts.find((a) => a.id === activeAttemptId) ?? null,
    [data.examAttempts, activeAttemptId],
  );

  // Timer tick during live exam
  useEffect(() => {
    if (view !== 'running') return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [view]);

  const finishExam = React.useCallback(() => {
    const scored = scoreExamSession(sessionQuestions, responses, {
      marksPerMcq,
      marksPerShort,
      marksPerLong,
      negativeMarkingEnabled,
      negativeMarksMcq,
    });

    const newAttempt: ExamAttempt = {
      id: `att-${Date.now()}`,
      examTitle: title.trim() || 'Mock Assessment',
      subjectIds: [...new Set(sessionQuestions.map((q) => q.subjectId))],
      date: new Date().toISOString().slice(0, 10),
      durationMinutes,
      timeSpentSeconds: Math.max(1, sessionDurationSeconds - secondsLeft),
      totalMarks: scored.totalMarks,
      obtainedMarks: scored.obtainedMarks,
      negativeMarksTotal: scored.negativeMarksTotal,
      percentage: scored.percentage,
      correctCount: scored.correctCount,
      incorrectCount: scored.incorrectCount,
      unattemptedCount: scored.unattemptedCount,
      pendingReviewCount: scored.pendingReviewCount,
      negativeMarkingEnabled,
      negativeMarksMcq,
      reviews: scored.reviews,
    };

    addExamAttempt(newAttempt);
    setActiveAttemptId(newAttempt.id);
    setConfirmSubmitOpen(false);
    setView('review');
  }, [
    sessionQuestions,
    responses,
    marksPerMcq,
    marksPerShort,
    marksPerLong,
    negativeMarkingEnabled,
    negativeMarksMcq,
    title,
    durationMinutes,
    sessionDurationSeconds,
    secondsLeft,
    addExamAttempt,
  ]);

  // Auto-submit when timer expires
  useEffect(() => {
    if (view === 'running' && secondsLeft === 0 && sessionQuestions.length > 0) {
      finishExam();
    }
  }, [view, secondsLeft, sessionQuestions.length, finishExam]);

  const toggleSubject = (id: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleQuestionType = (type: QuestionType) => {
    setIncludeTypes((prev) =>
      prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type],
    );
  };

  const startExam = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const validation = validateExamConfigInput({
      title,
      subjectIds: selectedSubjects,
      includeTypes,
      durationMinutes,
      questionCount,
    });
    if (!validation.valid) {
      setConfigErrors(validation.errors);
      return;
    }
    if (availablePool.length === 0) {
      setConfigErrors({
        pool: 'No sample questions match your selected subjects and formats.',
      });
      return;
    }
    setConfigErrors({});
    const picked = availablePool.slice(0, Math.min(questionCount, availablePool.length));
    setSessionQuestions(picked);
    setResponses({});
    setCurrentIndex(0);
    const totalSec = durationMinutes * 60;
    setSessionDurationSeconds(totalSec);
    setSecondsLeft(totalSec);
    setView('running');
  };

  const currentQuestion = sessionQuestions[currentIndex];
  const currentResponse = currentQuestion ? responses[currentQuestion.id] : undefined;

  const updateResponse = (questionId: string, patch: Partial<ExamResponse>) => {
    setResponses((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] ?? { questionId }),
        ...patch,
      },
    }));
  };

  const attemptedCount = sessionQuestions.filter((q) => {
    const r = responses[q.id];
    if (!r) return false;
    return q.type === 'mcq'
      ? r.selectedOptionIndex !== undefined
      : Boolean(r.textAnswer?.trim());
  }).length;

  // LIVE EXAM VIEW
  if (view === 'running' && currentQuestion) {
    const maxMarks =
      currentQuestion.type === 'mcq'
        ? marksPerMcq
        : currentQuestion.type === 'short'
          ? marksPerShort
          : marksPerLong;
    const lowTime = secondsLeft <= 60;

    return (
      <div className="space-y-5">
        <Surface className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {title} · Question {currentIndex + 1} of {sessionQuestions.length}
            </p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {attemptedCount} answered ·{' '}
              {negativeMarkingEnabled ? `-${negativeMarksMcq} negative on wrong MCQ` : 'No negative marking'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 font-mono-num text-sm font-semibold ${
                lowTime
                  ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400'
                  : 'border-slate-300 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white'
              }`}
              aria-live="polite"
            >
              <Clock className="h-4 w-4" />
              {formatTimer(secondsLeft)}
            </div>
            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="h-10 rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white hover:bg-[#2563EB]"
            >
              Submit Exam
            </button>
          </div>
        </Surface>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Active Question Stage */}
          <Surface className="flex flex-col justify-between p-6 lg:col-span-8">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800/80">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {QUESTION_TYPE_LABELS[currentQuestion.type]} · {currentQuestion.chapterTitle}
                </span>
                <span className="font-mono-num text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {maxMarks} {maxMarks === 1 ? 'mark' : 'marks'}
                </span>
              </div>

              <h2 className="mt-5 text-base leading-relaxed font-medium text-slate-900 dark:text-slate-100 sm:text-lg">
                {currentQuestion.prompt}
              </h2>

              <div className="mt-6">
                {currentQuestion.type === 'mcq' && currentQuestion.options ? (
                  <fieldset className="space-y-2.5">
                    <legend className="sr-only">Choose one answer</legend>
                    {currentQuestion.options.map((opt, idx) => {
                      const selected = currentResponse?.selectedOptionIndex === idx;
                      return (
                        <label
                          key={idx}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition-colors ${
                            selected
                              ? 'border-[#3B82F6] bg-[#3B82F6]/10 text-slate-900 dark:text-white'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#152242]/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${currentQuestion.id}`}
                            checked={selected}
                            onChange={() =>
                              updateResponse(currentQuestion.id, { selectedOptionIndex: idx })
                            }
                            className="mt-0.5 h-4 w-4 accent-[#3B82F6]"
                          />
                          <span>
                            <span className="mr-2 font-mono-num font-semibold text-slate-400">
                              {String.fromCharCode(65 + idx)}.
                            </span>
                            {opt}
                          </span>
                        </label>
                      );
                    })}
                    {currentResponse?.selectedOptionIndex !== undefined && (
                      <button
                        type="button"
                        onClick={() =>
                          updateResponse(currentQuestion.id, { selectedOptionIndex: undefined })
                        }
                        className="mt-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        Clear selection
                      </button>
                    )}
                  </fieldset>
                ) : (
                  <div>
                    <label
                      htmlFor={`answer-${currentQuestion.id}`}
                      className="mb-2 block text-xs font-medium text-slate-500 dark:text-slate-400"
                    >
                      {currentQuestion.type === 'short'
                        ? 'Write a concise response (2–4 sentences)'
                        : 'Write a structured long answer with steps and key points'}
                    </label>
                    <textarea
                      id={`answer-${currentQuestion.id}`}
                      rows={currentQuestion.type === 'long' ? 8 : 4}
                      value={currentResponse?.textAnswer ?? ''}
                      onChange={(e) =>
                        updateResponse(currentQuestion.id, { textAnswer: e.target.value })
                      }
                      placeholder="Type your solution here. Subjective answers can be graded against the model rubric after submission."
                      className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800/80">
              <button
                type="button"
                onClick={() =>
                  updateResponse(currentQuestion.id, {
                    markedForReview: !currentResponse?.markedForReview,
                  })
                }
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  currentResponse?.markedForReview
                    ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {currentResponse?.markedForReview ? 'Flagged for Review' : 'Mark for Review'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentIndex === sessionQuestions.length - 1}
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(sessionQuestions.length - 1, i + 1))
                  }
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </Surface>

          {/* Question Palette */}
          <Surface className="p-5 lg:col-span-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Question Navigator
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Jump directly to any item.
            </p>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {sessionQuestions.map((q, idx) => {
                const r = responses[q.id];
                const isAnswered =
                  q.type === 'mcq'
                    ? r?.selectedOptionIndex !== undefined
                    : Boolean(r?.textAnswer?.trim());
                const isFlagged = Boolean(r?.markedForReview);
                const isCurrent = idx === currentIndex;

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Go to question ${idx + 1}`}
                    className={`flex h-10 items-center justify-center rounded-lg border font-mono-num text-xs font-semibold transition-colors ${
                      isCurrent
                        ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                        : isFlagged
                          ? 'border-violet-500/60 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                          : isAnswered
                            ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
              <div className="flex items-center justify-between">
                <span>Answered</span>
                <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                  {attemptedCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Unattempted</span>
                <span className="font-mono-num font-semibold">
                  {sessionQuestions.length - attemptedCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Flagged for review</span>
                <span className="font-mono-num font-semibold text-violet-600 dark:text-violet-400">
                  {sessionQuestions.filter((q) => responses[q.id]?.markedForReview).length}
                </span>
              </div>
            </div>
          </Surface>
        </div>

        <ConfirmDialog
          open={confirmSubmitOpen}
          title="Submit examination now?"
          description={`You have answered ${attemptedCount} of ${sessionQuestions.length} questions with ${formatTimer(secondsLeft)} remaining.`}
          confirmLabel="Submit & Analyse"
          onConfirm={finishExam}
          onCancel={() => setConfirmSubmitOpen(false)}
        />
      </div>
    );
  }

  // RESULT ANALYSIS & REVIEW VIEW
  if (view === 'review' && activeAttempt) {
    return (
      <div className="space-y-6">
        <PageHeading
          title="Result Analysis & Review"
          subtitle={`${activeAttempt.examTitle} · Completed ${activeAttempt.date}`}
          action={
            <button
              type="button"
              onClick={() => setView('hub')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Back to Arena
            </button>
          }
        />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Surface className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Final Score</p>
            <p className="mt-2 font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
              {activeAttempt.obtainedMarks} / {activeAttempt.totalMarks}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeAttempt.percentage}% achieved
            </p>
          </Surface>
          <Surface className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Breakdown</p>
            <p className="mt-2 font-mono-num text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
              {activeAttempt.correctCount} correct
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeAttempt.incorrectCount} incorrect · {activeAttempt.unattemptedCount} skipped
            </p>
          </Surface>
          <Surface className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Negative Marking</p>
            <p className="mt-2 font-mono-num text-3xl font-semibold text-red-600 dark:text-red-400">
              {activeAttempt.negativeMarksTotal > 0 ? `-${activeAttempt.negativeMarksTotal}` : '0'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeAttempt.negativeMarkingEnabled
                ? `Penalty ${activeAttempt.negativeMarksMcq} / wrong MCQ`
                : 'Disabled'}
            </p>
          </Surface>
          <Surface className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Time Taken</p>
            <p className="mt-2 font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
              {formatTimer(activeAttempt.timeSpentSeconds)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeAttempt.pendingReviewCount > 0
                ? `${activeAttempt.pendingReviewCount} subjective pending review`
                : 'All questions graded'}
            </p>
          </Surface>
        </section>

        <Surface className="divide-y divide-slate-200 dark:divide-slate-800/80">
          {activeAttempt.reviews.map((rev, idx) => (
            <div key={rev.questionId} className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-num font-semibold">Q{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{QUESTION_TYPE_LABELS[rev.type]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rev.chapterTitle}</span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 sm:text-base">
                    {rev.prompt}
                  </h3>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {rev.status === 'correct' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" /> Correct
                    </span>
                  )}
                  {rev.status === 'incorrect' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                      <XCircle className="h-4 w-4" /> Incorrect
                    </span>
                  )}
                  {rev.status === 'unattempted' && (
                    <span className="text-xs font-medium text-slate-500">Unattempted</span>
                  )}
                  {rev.status === 'pending-review' && (
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Self-grade below
                    </span>
                  )}
                  <span className="font-mono-num text-sm font-semibold text-slate-900 dark:text-white">
                    {rev.awardedMarks > 0 ? `+${rev.awardedMarks}` : rev.awardedMarks} / {rev.maxMarks}
                  </span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3.5 text-sm dark:bg-[#0B1224]">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Your Answer
                  </p>
                  <p className="mt-1 text-slate-800 dark:text-slate-200">
                    {rev.studentAnswerLabel}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3.5 text-sm dark:bg-[#0B1224]">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Model Answer
                  </p>
                  <p className="mt-1 text-slate-800 dark:text-slate-200">
                    {rev.correctAnswerLabel}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Explanation: </span>
                {rev.explanation}
              </p>

              {(rev.type === 'short' || rev.type === 'long') && rev.status !== 'unattempted' && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 dark:border-slate-800/80">
                  <label
                    htmlFor={`grade-${rev.questionId}`}
                    className="text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Self-assess marks (0–{rev.maxMarks}):
                  </label>
                  <input
                    id={`grade-${rev.questionId}`}
                    type="number"
                    min={0}
                    max={rev.maxMarks}
                    step={0.5}
                    value={rev.awardedMarks}
                    onChange={(e) =>
                      updateReviewScore(
                        activeAttempt.id,
                        rev.questionId,
                        Number(e.target.value),
                      )
                    }
                    className="h-8 w-20 rounded-md border border-slate-300 bg-white px-2 font-mono-num text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                  />
                </div>
              )}
            </div>
          ))}
        </Surface>
      </div>
    );
  }

  // HUB / CONFIGURATION VIEW
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-[#0B1224] p-6 text-white sm:p-8 dark:border-slate-800">
        {!bannerError ? (
          <img
            src={EXAM_ARENA_BANNER_URL}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B1224] to-[#17254C]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#060B18]/92 via-[#060B18]/80 to-[#060B18]/45" />
        <div className="relative max-w-2xl">
          <p className="text-xs font-medium text-blue-300">
            Examination Arena · Sample question bank
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[28px]">
            Timed Assessments & Instant Analysis
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Configure multiple-choice, short-answer, and long-answer exams with custom marking schemes, negative marking penalties, and structured answer reviews.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Builder Form */}
        <Surface className="p-6 lg:col-span-8">
          <SectionHeader
            title="Configure Examination"
            description={`${availablePool.length} sample questions available for your current selection.`}
          />

          <form onSubmit={startExam} className="mt-5 space-y-5">
            <div>
              <label htmlFor="exam-title" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Examination Title
              </label>
              <input
                id="exam-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              />
              {configErrors.title && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{configErrors.title}</p>
              )}
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Subjects Included
              </span>
              <div className="flex flex-wrap gap-2">
                {data.subjects.map((sub) => {
                  const active = selectedSubjects.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => toggleSubject(sub.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                          : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {sub.name}
                    </button>
                  );
                })}
              </div>
              {configErrors.subjectIds && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{configErrors.subjectIds}</p>
              )}
            </div>

            <div>
              <span className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Question Formats
              </span>
              <div className="flex flex-wrap gap-2">
                {(['mcq', 'short', 'long'] as QuestionType[]).map((type) => {
                  const active = includeTypes.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => toggleQuestionType(type)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                          : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {QUESTION_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
              {configErrors.includeTypes && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{configErrors.includeTypes}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              <div>
                <label htmlFor="duration-input" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Duration (min)
                </label>
                <input
                  id="duration-input"
                  type="number"
                  min={5}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="qcount-input" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Questions
                </label>
                <input
                  id="qcount-input"
                  type="number"
                  min={1}
                  max={Math.max(1, availablePool.length)}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="mcq-marks" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  MCQ Marks
                </label>
                <input
                  id="mcq-marks"
                  type="number"
                  min={1}
                  max={20}
                  value={marksPerMcq}
                  onChange={(e) => setMarksPerMcq(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="short-marks" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Short Marks
                </label>
                <input
                  id="short-marks"
                  type="number"
                  min={1}
                  max={20}
                  value={marksPerShort}
                  onChange={(e) => setMarksPerShort(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="long-marks" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Long Marks
                </label>
                <input
                  id="long-marks"
                  type="number"
                  min={1}
                  max={20}
                  value={marksPerLong}
                  onChange={(e) => setMarksPerLong(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 p-4 dark:bg-[#0B1224]">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={negativeMarkingEnabled}
                  onChange={(e) => setNegativeMarkingEnabled(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#3B82F6]"
                />
                Enable negative marking for incorrect MCQs
              </label>

              {negativeMarkingEnabled && (
                <div className="flex items-center gap-2">
                  <label htmlFor="neg-marks" className="text-xs text-slate-500 dark:text-slate-400">
                    Deduct:
                  </label>
                  <input
                    id="neg-marks"
                    type="number"
                    min={0.25}
                    max={5}
                    step={0.25}
                    value={negativeMarksMcq}
                    onChange={(e) => setNegativeMarksMcq(Number(e.target.value))}
                    className="h-8 w-20 rounded-md border border-slate-300 bg-white px-2 font-mono-num text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0F1830] dark:text-white"
                  />
                </div>
              )}
            </div>

            {configErrors.pool && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{configErrors.pool}</p>
            )}

            <button
              type="submit"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#3B82F6] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB]"
            >
              <Play className="h-4 w-4" />
              Begin Timed Examination
            </button>
          </form>
        </Surface>

        {/* Attempt History */}
        <Surface className="p-6 lg:col-span-4">
          <SectionHeader
            title="Past Attempts"
            description="Open any completed attempt to review explanations."
          />
          <div className="mt-5 space-y-3">
            {sortedAttempts.length === 0 ? (
              <EmptyState
                title="No attempts recorded"
                description="Complete your first timed test to unlock score reviews."
              />
            ) : (
              sortedAttempts.map((att) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => {
                    setActiveAttemptId(att.id);
                    setView('review');
                  }}
                  className="w-full rounded-xl border border-slate-200 p-4 text-left transition-colors hover:border-[#3B82F6]/60 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-[#152242]/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {att.examTitle}
                    </p>
                    <span className="font-mono-num text-sm font-semibold text-blue-600 dark:text-blue-400">
                      {att.percentage}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {att.date} · {att.obtainedMarks}/{att.totalMarks} marks
                  </p>
                </button>
              ))
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
}
