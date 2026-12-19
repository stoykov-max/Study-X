import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckSquare,
  Clock,
  FileText,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStudy } from '../context/StudyContext';
import { DASHBOARD_HERO_URL } from '../data/seedData';
import {
  calculateOverallProgress,
  calculateSubjectProgress,
  computeDaysUntil,
  prioritizePendingTopics,
} from '../utils/academicMath';
import { ProgressBar, SectionHeader, StatusText, Surface } from '../components/ui/Primitives';

export function DashboardPage() {
  const { data, activitySummary, firestoreLoading, loadStarterCurriculum, logStudyActivity } =
    useStudy();
  const navigate = useNavigate();
  const [avatarError, setAvatarError] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logHours, setLogHours] = useState('1.5');
  const [logTopics, setLogTopics] = useState('0');
  const [logBusy, setLogBusy] = useState(false);
  const [logFeedback, setLogFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const hoursNum = Number(logHours);
    const topicsNum = Number(logTopics);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
      setLogFeedback({ type: 'err', text: 'Select a valid date.' });
      return;
    }
    if (!Number.isFinite(hoursNum) || hoursNum <= 0 || hoursNum > 16) {
      setLogFeedback({ type: 'err', text: 'Enter study hours between 0.25 and 16.' });
      return;
    }
    if (!Number.isInteger(topicsNum) || topicsNum < 0 || topicsNum > 50) {
      setLogFeedback({ type: 'err', text: 'Topics completed must be a whole number (0–50).' });
      return;
    }
    setLogBusy(true);
    setLogFeedback(null);
    try {
      await logStudyActivity({
        dateKey: logDate,
        hours: hoursNum,
        topicsCompleted: topicsNum,
        mode: 'add',
      });
      setLogFeedback({
        type: 'ok',
        text: `Logged ${hoursNum}h for ${logDate} to Cloud Firestore.`,
      });
      setLogTopics('0');
    } catch (err) {
      setLogFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save study session.',
      });
    } finally {
      setLogBusy(false);
    }
  };

  const handleLoadStarter = async () => {
    setSeeding(true);
    try {
      await loadStarterCurriculum();
    } finally {
      setSeeding(false);
    }
  };

  const overall = useMemo(() => calculateOverallProgress(data.subjects), [data.subjects]);
  const pendingTopics = useMemo(() => prioritizePendingTopics(data.subjects, 5), [data.subjects]);
  const subjectCards = useMemo(
    () =>
      data.subjects.map((subject) => ({
        subject,
        progress: calculateSubjectProgress(subject),
      })),
    [data.subjects],
  );

  const pendingChaptersCount = useMemo(() => {
    let count = 0;
    for (const s of data.subjects) {
      for (const c of s.chapters) {
        if (c.topics.some((t) => t.status !== 'Mastered' && t.status !== 'Studied')) {
          count += 1;
        }
      }
    }
    return count;
  }, [data.subjects]);

  const todayIso = activitySummary.todayKey;
  const todayTasks = data.tasks.filter((t) => t.dueDate === todayIso);
  const todayDone = todayTasks.filter((t) => t.completed).length;
  const totalWeeklyHours = activitySummary.weeklyHours;
  const recentAttempts = useMemo(
    () =>
      [...data.examAttempts].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      ),
    [data.examAttempts],
  );
  const latestAttempt = recentAttempts[0];

  const upcomingExams = useMemo(
    () =>
      [...data.examCountdowns]
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        .slice(0, 4),
    [data.examCountdowns],
  );

  const isDark = data.theme === 'dark';

  if (firestoreLoading) {
    return (
      <div className="space-y-6">
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-slate-200/70 dark:border-slate-800 dark:bg-[#0F1830]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-slate-200/70 dark:border-slate-800 dark:bg-[#0F1830]"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero overview banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-[#0B1224] text-white dark:border-slate-800">
        {!heroError ? (
          <img
            src={DASHBOARD_HERO_URL}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-70"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B1224] via-[#111E3D] to-[#1A1640]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#060B18]/92 via-[#060B18]/80 to-[#060B18]/45" />

        <div className="relative flex flex-col gap-5 p-5 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5">
            {!avatarError ? (
              <img
                src={data.profile.avatarUrl}
                alt={data.profile.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="h-14 w-14 shrink-0 rounded-xl border border-white/15 object-cover sm:h-[72px] sm:w-[72px]"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#152242] text-xl font-semibold text-white sm:h-[72px] sm:w-[72px]">
                {data.profile.name.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-300">
                Learn. Analyse. Improve. Dominate.
                {data.isSampleData && (
                  <span className="text-amber-300/90"> · Sample demonstration data</span>
                )}
              </p>
              <h1 className="mt-1 text-2xl leading-tight font-semibold tracking-tight text-white sm:text-[28px]">
                Welcome back, {data.profile.name.split(' ')[0]}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300 sm:text-sm">
                <span>{data.profile.board}</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span>{data.profile.grade}</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span>Target: {data.profile.targetExam}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            <button
              type="button"
              onClick={() => navigate('/audit')}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#2563EB]"
            >
              <CheckSquare className="h-4 w-4" />
              Academic Audit
            </button>
            <button
              type="button"
              onClick={() => navigate('/exams')}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 text-sm font-medium text-white whitespace-nowrap backdrop-blur-sm transition-colors hover:bg-white/15"
            >
              <FileText className="h-4 w-4" />
              Take Mock Test
            </button>
            <button
              type="button"
              onClick={() => navigate('/tutor')}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-violet-400/35 bg-violet-500/15 px-4 text-sm font-medium text-violet-100 whitespace-nowrap backdrop-blur-sm transition-colors hover:bg-violet-500/25"
            >
              <Sparkles className="h-4 w-4" />
              AI Tutor
            </button>
          </div>
        </div>
      </section>

      {/* 4-column primary KPI strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Surface className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Overall Academic Progress</span>
            <Target className="h-4 w-4 text-[#3B82F6]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
              {overall.percentage}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {overall.masteredCount}/{overall.totalTopics} mastered
            </span>
          </div>
          <div className="mt-3">
            <ProgressBar value={overall.percentage} label="Overall academic progress" />
          </div>
        </Surface>

        <Surface className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pending Chapters</span>
            <CheckSquare className="h-4 w-4 text-[#8B5CF6]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
              {pendingChaptersCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {overall.pendingCount} topics remaining
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/audit')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Review pending topics
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </Surface>

        <Surface className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Daily Study Target</span>
            <Calendar className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
              {data.profile.dailyGoalHours}h
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {todayDone}/{todayTasks.length || 0} tasks done today
            </span>
          </div>
          <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono-num text-slate-700 dark:text-slate-300">
              {activitySummary.todayHours.toFixed(1)}h
            </span>{' '}
            today ·{' '}
            <span className="font-mono-num text-slate-700 dark:text-slate-300">
              {totalWeeklyHours.toFixed(1)}h
            </span>{' '}
            this week · {activitySummary.streakDays}-day streak
          </div>
        </Surface>

        <Surface className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Latest Test Score</span>
            <FileText className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
              {latestAttempt ? `${latestAttempt.percentage}%` : '—'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {latestAttempt
                ? `${latestAttempt.obtainedMarks}/${latestAttempt.totalMarks} marks`
                : 'No attempts yet'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/analytics')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            View full analysis
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </Surface>
      </section>

      {/* Main 2-column grid: Weekly activity chart + Upcoming exams */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Surface className="p-6 lg:col-span-8">
          <SectionHeader
            title="Weekly Study Activity"
            description="Actual daily study hours logged to Cloud Firestore against your daily target."
            action={
              <button
                type="button"
                onClick={() => navigate('/planner')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Open planner
              </button>
            }
          />
          <div className="mt-6 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.weeklyActivity}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? '#1E293B' : '#E2E8F0'}
                />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                  unit="h"
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(59,130,246,0.08)' : 'rgba(59,130,246,0.06)' }}
                  contentStyle={{
                    backgroundColor: isDark ? '#0B1224' : '#FFFFFF',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: '12px',
                    paddingTop: '12px',
                  }}
                />
                <Bar
                  dataKey="hours"
                  name="Hours studied"
                  fill="#3B82F6"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={38}
                />
                <Bar
                  dataKey="target"
                  name="Daily target"
                  fill={isDark ? '#334155' : '#CBD5E1'}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <form
            onSubmit={(e) => void handleLogSession(e)}
            className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800/80 dark:bg-[#0B1224]"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Clock className="h-3.5 w-3.5 text-[#3B82F6]" />
                Log Study Session
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {activitySummary.activeDaysThisWeek}/7 active days this week ·{' '}
                {activitySummary.weeklyTopics} topics logged
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label htmlFor="log-date" className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Date
                </label>
                <input
                  id="log-date"
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="log-hours" className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Hours studied
                </label>
                <input
                  id="log-hours"
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="16"
                  value={logHours}
                  onChange={(e) => setLogHours(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0F1830] dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="log-topics" className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Topics
                </label>
                <input
                  id="log-topics"
                  type="number"
                  step="1"
                  min="0"
                  max="50"
                  value={logTopics}
                  onChange={(e) => setLogTopics(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0F1830] dark:text-white"
                />
              </div>
              <div className="flex flex-col justify-end sm:col-span-3">
                <button
                  type="submit"
                  disabled={logBusy}
                  className="h-9 w-full rounded-lg bg-[#3B82F6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60"
                >
                  {logBusy ? 'Saving...' : 'Add Hours'}
                </button>
              </div>
            </div>
            {logFeedback && (
              <p
                className={`mt-2 text-xs font-medium ${
                  logFeedback.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {logFeedback.text}
              </p>
            )}
          </form>
        </Surface>

        <Surface className="p-6 lg:col-span-4">
          <SectionHeader
            title="Upcoming Examinations"
            description="Next scheduled milestones."
            action={
              <button
                type="button"
                onClick={() => navigate('/planner')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Manage
              </button>
            }
          />
          <ul className="mt-5 divide-y divide-slate-200 dark:divide-slate-800/80">
            {upcomingExams.length === 0 ? (
              <li className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No examinations scheduled yet.
              </li>
            ) : (
              upcomingExams.map((exam) => {
                const days = computeDaysUntil(exam.date);
                return (
                  <li key={exam.id} className="flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {exam.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {exam.syllabusNote}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={`font-mono-num text-sm font-semibold ${
                          days <= 7
                            ? 'text-red-600 dark:text-red-400'
                            : days <= 21
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {days <= 0 ? 'Today' : `${days}d`}
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-500">{exam.date}</p>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </Surface>
      </section>

      {/* Subject-wise progress + Priority pending topics */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Surface className="p-6 lg:col-span-7">
          <SectionHeader
            title="Subject-Wise Progress"
            description="Calculated live from your Academic Audit topic statuses."
            action={
              <button
                type="button"
                onClick={() => navigate('/syllabus')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Edit syllabus
              </button>
            }
          />
          {subjectCards.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center dark:border-slate-700 dark:bg-[#0B1224]">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Your isolated workspace is ready
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Add subjects in Syllabus, or load a compact starter curriculum (sample data) scoped
                strictly to your account.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleLoadStarter()}
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-[#3B82F6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60"
                >
                  {seeding ? 'Loading Starter Set...' : 'Load Starter Curriculum'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/syllabus')}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Add Subject Manually
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {subjectCards.map(({ subject, progress }) => (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => navigate(`/audit?subject=${encodeURIComponent(subject.id)}`)}
                  className="group rounded-xl border border-slate-200 p-4 text-left transition-colors hover:border-[#3B82F6]/60 hover:bg-slate-50 dark:border-slate-800/80 dark:hover:bg-[#152242]/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {subject.code} · {subject.chapters.length} chapters
                      </p>
                      <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {subject.name}
                      </h3>
                    </div>
                    <span className="font-mono-num text-base font-semibold text-slate-900 dark:text-white">
                      {progress.percentage}%
                    </span>
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={progress.percentage} colorHex={subject.color} />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{progress.masteredCount} mastered</span>
                    <span>{progress.pendingCount} pending</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Surface>

        <Surface className="p-6 lg:col-span-5">
          <SectionHeader
            title="Priority Pending Topics"
            description="Ranked by status, exam proximity, and marks weightage."
          />
          <ul className="mt-5 divide-y divide-slate-200 dark:divide-slate-800/80">
            {pendingTopics.length === 0 ? (
              <li className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Every topic in your syllabus is studied or mastered.
              </li>
            ) : (
              pendingTopics.map((item) => (
                <li key={item.topicId} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.topicTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {item.subjectName} · {item.chapterTitle} · {item.estimatedMinutes} min
                    </p>
                  </div>
                  <div className="shrink-0">
                    <StatusText status={item.status} />
                  </div>
                </li>
              ))
            )}
          </ul>
        </Surface>
      </section>

      {/* Recent test results table */}
      <Surface className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Recent Test Results
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Your submitted assessments persisted in Cloud Firestore.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/exams')}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Open Examination Arena
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800/80 dark:bg-[#0B1224] dark:text-slate-400">
                <th className="px-6 py-3">Assessment</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Marks</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">Negative</th>
                <th className="px-6 py-3 text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {recentAttempts.slice(0, 5).map((attempt) => (
                <tr
                  key={attempt.id}
                  className="transition-colors hover:bg-slate-50 dark:hover:bg-[#152242]/50"
                >
                  <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                    {attempt.examTitle}
                  </td>
                  <td className="px-4 py-3.5 font-mono-num text-xs text-slate-500 dark:text-slate-400">
                    {attempt.date}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                    {attempt.obtainedMarks} / {attempt.totalMarks}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                    {attempt.percentage}%
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono-num text-xs text-red-600 dark:text-red-400">
                    {attempt.negativeMarksTotal > 0 ? `-${attempt.negativeMarksTotal}` : '0'}
                  </td>
                  <td className="px-6 py-3.5 text-right text-xs text-slate-600 dark:text-slate-400">
                    {attempt.correctCount} right · {attempt.incorrectCount} wrong
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Surface>
    </div>
  );
}
