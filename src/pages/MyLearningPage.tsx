import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, Search, Sparkles } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { calculateSubjectProgress } from '../utils/academicMath';
import {
  EmptyState,
  PageHeading,
  ProgressBar,
  StatusText,
  Surface,
} from '../components/ui/Primitives';

export function MyLearningPage() {
  const { data, updateTopicLessons } = useStudy();
  const navigate = useNavigate();
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [query, setQuery] = useState('');

  const filteredSubjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.subjects
      .filter((s) => selectedSubject === 'all' || s.id === selectedSubject)
      .map((s) => ({
        subject: s,
        progress: calculateSubjectProgress(s),
        chapters: s.chapters
          .map((ch) => ({
            ...ch,
            topics: ch.topics.filter(
              (t) =>
                !q ||
                t.title.toLowerCase().includes(q) ||
                ch.title.toLowerCase().includes(q) ||
                s.name.toLowerCase().includes(q),
            ),
          }))
          .filter((ch) => ch.topics.length > 0),
      }))
      .filter((entry) => entry.chapters.length > 0);
  }, [data.subjects, selectedSubject, query]);

  return (
    <div>
      <PageHeading
        title="My Learning"
        subtitle="Track lesson completion across your active curriculum. Updates sync automatically with Academic Audit."
        sampleNotice={data.isSampleData}
        action={
          <button
            type="button"
            onClick={() => navigate('/tutor')}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-4 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-500/20 dark:text-violet-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Ask AI Tutor
          </button>
        }
      />

      {/* Filter bar */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-200/70 p-1 dark:bg-[#0B1224]">
          <button
            type="button"
            onClick={() => setSelectedSubject('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              selectedSubject === 'all'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            All Subjects
          </button>
          {data.subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubject(sub.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                selectedSubject === sub.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chapters or topics..."
            aria-label="Search learning modules"
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
          />
        </div>
      </div>

      {filteredSubjects.length === 0 ? (
        <EmptyState
          title="No matching lessons found"
          description="Try clearing your search query or switching to a different subject filter."
          action={
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedSubject('all');
              }}
              className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          {filteredSubjects.map(({ subject, progress, chapters }) => (
            <Surface key={subject.id} className="overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {subject.code} · {subject.instructor}
                  </p>
                  <h2 className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">
                    {subject.name}
                  </h2>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-36">
                    <div className="mb-1 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Progress</span>
                      <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                        {progress.percentage}%
                      </span>
                    </div>
                    <ProgressBar value={progress.percentage} colorHex={subject.color} />
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/audit?subject=${encodeURIComponent(subject.id)}`)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Audit
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {chapters.map((chapter) => (
                  <div key={chapter.id} className="px-6 py-4">
                    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        Chapter {chapter.order}: {chapter.title}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Weightage {chapter.weightageMarks} marks · Target {chapter.targetDate}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {chapter.topics.map((topic) => (
                        <div
                          key={topic.id}
                          className="flex flex-col justify-between gap-3 rounded-lg bg-slate-50 p-3.5 dark:bg-[#0B1224]"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {topic.title}
                              </p>
                              <StatusText status={topic.status} />
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {topic.difficulty} · {topic.estimatedMinutes} min estimated
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span className="font-mono-num text-xs text-slate-600 dark:text-slate-300">
                              Lessons: {topic.lessonsCompleted} / {topic.lessonsTotal}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`Decrease completed lessons for ${topic.title}`}
                                disabled={topic.lessonsCompleted <= 0}
                                onClick={() =>
                                  updateTopicLessons(
                                    subject.id,
                                    chapter.id,
                                    topic.id,
                                    topic.lessonsCompleted - 1,
                                  )
                                }
                                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 text-slate-600 transition-colors hover:bg-slate-200 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Increase completed lessons for ${topic.title}`}
                                disabled={topic.lessonsCompleted >= topic.lessonsTotal}
                                onClick={() =>
                                  updateTopicLessons(
                                    subject.id,
                                    chapter.id,
                                    topic.id,
                                    topic.lessonsCompleted + 1,
                                  )
                                }
                                className="flex h-8 w-8 items-center justify-center rounded-md bg-[#3B82F6] text-white transition-colors hover:bg-[#2563EB] disabled:opacity-40"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Surface>
          ))}
        </div>
      )}
    </div>
  );
}
