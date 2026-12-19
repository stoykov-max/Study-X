import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStudy } from '../context/StudyContext';
import { TOPIC_STATUSES } from '../types/study';
import {
  calculateOverallProgress,
  computeStrengthsAndWeaknesses,
  computeSubjectAnalytics,
} from '../utils/academicMath';
import { PageHeading, ProgressBar, SectionHeader, STATUS_META, Surface } from '../components/ui/Primitives';

export function PerformanceAnalyticsPage() {
  const { data, activitySummary } = useStudy();
  const [sortBy, setSortBy] = useState<'date' | 'score'>('date');
  const isDark = data.theme === 'dark';

  const overall = useMemo(() => calculateOverallProgress(data.subjects), [data.subjects]);
  const subjectMetrics = useMemo(
    () => computeSubjectAnalytics(data.subjects, data.examAttempts),
    [data.subjects, data.examAttempts],
  );
  const { strengths, weaknesses } = useMemo(
    () => computeStrengthsAndWeaknesses(subjectMetrics),
    [subjectMetrics],
  );

  const trendData = useMemo(
    () =>
      [...data.examAttempts]
        .reverse()
        .map((att, idx) => ({
          label: att.date.slice(5),
          name: att.examTitle,
          percentage: att.percentage,
          index: idx + 1,
        })),
    [data.examAttempts],
  );

  const masteryData = useMemo(
    () =>
      TOPIC_STATUSES.map((status) => ({
        name: STATUS_META[status].shortLabel,
        count: overall.counts[status],
        color: STATUS_META[status].colorHex,
      })),
    [overall.counts],
  );

  const accuracySummary = useMemo(() => {
    const totalCorrect = data.examAttempts.reduce((acc, a) => acc + a.correctCount, 0);
    const totalIncorrect = data.examAttempts.reduce((acc, a) => acc + a.incorrectCount, 0);
    const totalAttempted = totalCorrect + totalIncorrect;
    const accuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : null;
    const avgScore =
      data.examAttempts.length > 0
        ? Math.round(
            data.examAttempts.reduce((acc, a) => acc + a.percentage, 0) /
              data.examAttempts.length,
          )
        : null;
    return { totalCorrect, totalIncorrect, totalAttempted, accuracy, avgScore };
  }, [data.examAttempts]);

  const sortedHistory = useMemo(() => {
    return [...data.examAttempts].sort((a, b) =>
      sortBy === 'score'
        ? b.percentage - a.percentage
        : new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [data.examAttempts, sortBy]);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Performance Analytics"
        subtitle="Marks trends, subject comparisons, topic mastery distribution, test accuracy, and strengths vs weaknesses."
        sampleNotice={data.isSampleData}
      />

      {/* Top KPI strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Test Score</p>
          <p className="mt-2 font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
            {accuracySummary.avgScore === null ? '—' : `${accuracySummary.avgScore}%`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.examAttempts.length > 0
              ? `Across ${data.examAttempts.length} assessments`
              : 'No exam attempts recorded yet'}
          </p>
        </Surface>
        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Test Accuracy</p>
          <p className="mt-2 font-mono-num text-3xl font-semibold text-emerald-600 dark:text-emerald-400">
            {accuracySummary.accuracy === null ? '—' : `${accuracySummary.accuracy}%`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {accuracySummary.totalAttempted > 0
              ? `${accuracySummary.totalCorrect} right of ${accuracySummary.totalAttempted} graded`
              : 'Complete a mock test to measure'}
          </p>
        </Surface>
        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Study Hours (This Week)</p>
          <p className="mt-2 font-mono-num text-3xl font-semibold text-blue-600 dark:text-blue-400">
            {activitySummary.weeklyHours.toFixed(1)}h
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activitySummary.streakDays}-day streak · {activitySummary.activeDaysThisWeek}/7 active days
          </p>
        </Surface>
        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Leading Subject</p>
          <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
            {strengths[0]?.name ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {strengths[0]
              ? `${strengths[0].progress}% coverage · ${
                  strengths[0].avgScore === null ? 'No graded tests' : `${strengths[0].avgScore}% avg`
                }`
              : 'Add subjects'}
          </p>
        </Surface>
      </section>

      {/* Charts row 1 */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Surface className="p-6 lg:col-span-7">
          <SectionHeader
            title="Marks Trend"
            description="Percentage progression across chronological exam attempts."
          />
          <div className="mt-6 h-[270px] w-full">
            {trendData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B1224] dark:text-slate-400">
                No exam attempts logged yet. Take a timed mock test in Examination Arena to track score trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#1E293B' : '#E2E8F0'}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0B1224' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="percentage"
                    name="Score %"
                    stroke="#3B82F6"
                    strokeWidth={2.5}
                    fill="url(#scoreGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Surface>

        <Surface className="p-6 lg:col-span-5">
          <SectionHeader
            title="Topic Mastery Distribution"
            description="Counts across all five Academic Audit states."
          />
          <div className="mt-6 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={masteryData} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? '#1E293B' : '#E2E8F0'}
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0B1224' : '#FFFFFF',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                />
                <Bar dataKey="count" name="Topics" radius={[6, 6, 0, 0]} maxBarSize={36}>
                  {masteryData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Surface>
      </section>

      {/* Subject Comparison + Strengths & Weaknesses */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Surface className="p-6 lg:col-span-7">
          <SectionHeader
            title="Subject Comparison"
            description="Syllabus completion compared against average test performance."
          />
          <div className="mt-6 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectMetrics} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? '#1E293B' : '#E2E8F0'}
                />
                <XAxis
                  dataKey="shortName"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                />
                <YAxis
                  domain={[0, 100]}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0B1224' : '#FFFFFF',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="progress" name="Syllabus %" fill="#3B82F6" radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar
                  dataKey={(row: { avgScore: number | null }) => row.avgScore ?? 0}
                  name="Avg Score % (0 if untested)"
                  fill="#8B5CF6"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Surface>

        <Surface className="p-6 lg:col-span-5">
          <SectionHeader
            title="Strengths & Focus Areas"
            description="Derived from combined mastery and assessment scores."
          />
          <div className="mt-5 space-y-5">
            <div>
              <h3 className="mb-3 text-xs font-semibold tracking-wide text-emerald-600 dark:text-emerald-400">
                Strongest Subjects
              </h3>
              <div className="space-y-3">
                {strengths.map((s) => (
                  <div key={s.subjectId}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {s.name}
                      </span>
                      <span className="font-mono-num text-slate-600 dark:text-slate-400">
                        {s.progress}% coverage ·{' '}
                        {s.avgScore === null ? 'No tests' : `${s.avgScore}% avg`}
                      </span>
                    </div>
                    <ProgressBar
                      value={s.avgScore ?? s.progress}
                      colorHex="#10B981"
                      heightClass="h-1.5"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800/80">
              <h3 className="mb-3 text-xs font-semibold tracking-wide text-amber-600 dark:text-amber-400">
                Needs Priority Attention
              </h3>
              <div className="space-y-3">
                {weaknesses.length === 0 ? (
                  <p className="text-xs text-slate-500">Add more subjects to compare focus areas.</p>
                ) : (
                  weaknesses.map((w) => (
                    <div key={w.subjectId}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {w.name}
                        </span>
                        <span className="font-mono-num text-slate-600 dark:text-slate-400">
                          {w.pendingTopics} pending ·{' '}
                          {w.avgScore === null ? 'No tests' : `${w.avgScore}% avg`}
                        </span>
                      </div>
                      <ProgressBar
                        value={w.avgScore ?? w.progress}
                        colorHex="#F59E0B"
                        heightClass="h-1.5"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </Surface>
      </section>

      {/* Historical performance table */}
      <Surface className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Historical Performance Log
          </h2>
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-200/70 p-1 dark:bg-[#0B1224]">
            <button
              type="button"
              onClick={() => setSortBy('date')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                sortBy === 'date'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Newest First
            </button>
            <button
              type="button"
              onClick={() => setSortBy('score')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                sortBy === 'score'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Highest Score
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800/80 dark:bg-[#0B1224] dark:text-slate-400">
                <th className="px-6 py-3">Assessment</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Marks</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">Correct</th>
                <th className="px-6 py-3 text-right">Negative</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {sortedHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No assessments completed yet. Results from Examination Arena appear here automatically.
                  </td>
                </tr>
              ) : (
                sortedHistory.map((att) => (
                  <tr key={att.id} className="hover:bg-slate-50 dark:hover:bg-[#152242]/50">
                    <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {att.examTitle}
                    </td>
                    <td className="px-4 py-3.5 font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      {att.date}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {att.obtainedMarks}/{att.totalMarks}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                      {att.percentage}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num text-xs text-emerald-600 dark:text-emerald-400">
                      {att.correctCount}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono-num text-xs text-red-600 dark:text-red-400">
                      {att.negativeMarksTotal > 0 ? `-${att.negativeMarksTotal}` : '0'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Surface>
    </div>
  );
}
