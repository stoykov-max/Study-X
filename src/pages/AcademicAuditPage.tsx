import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { TOPIC_STATUSES, type TopicStatus } from '../types/study';
import {
  calculateChapterProgress,
  calculateOverallProgress,
  calculateSubjectProgress,
} from '../utils/academicMath';
import {
  EmptyState,
  PageHeading,
  ProgressBar,
  STATUS_META,
  Surface,
} from '../components/ui/Primitives';

export function AcademicAuditPage() {
  const { data, updateTopicStatus, updateTopicNotes, addTopic, deleteTopic } = useStudy();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSubject = searchParams.get('subject') ?? 'all';

  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubject);
  const [statusFilter, setStatusFilter] = useState<TopicStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [editingNotesTopicId, setEditingNotesTopicId] = useState<string | null>(null);
  const [addingTopicChapter, setAddingTopicChapter] = useState<{ subjectId: string; chapterId: string } | null>(null);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicMinutes, setNewTopicMinutes] = useState(45);
  const [newTopicDifficulty, setNewTopicDifficulty] = useState<'Core' | 'Moderate' | 'Advanced'>('Moderate');
  const [topicError, setTopicError] = useState('');

  const handleSubjectChange = (id: string) => {
    setSubjectFilter(id);
    if (id === 'all') {
      searchParams.delete('subject');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ subject: id }, { replace: true });
    }
  };

  const overall = useMemo(() => {
    const scope =
      subjectFilter === 'all'
        ? data.subjects
        : data.subjects.filter((s) => s.id === subjectFilter);
    return calculateOverallProgress(scope);
  }, [data.subjects, subjectFilter]);

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.subjects
      .filter((s) => subjectFilter === 'all' || s.id === subjectFilter)
      .map((subject) => ({
        subject,
        progress: calculateSubjectProgress(subject),
        chapters: subject.chapters
          .map((chapter) => ({
            chapter,
            chapterProgress: calculateChapterProgress(chapter),
            topics: chapter.topics.filter((t) => {
              const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
              const matchesSearch =
                !q ||
                t.title.toLowerCase().includes(q) ||
                chapter.title.toLowerCase().includes(q) ||
                subject.name.toLowerCase().includes(q);
              return matchesStatus && matchesSearch;
            }),
          }))
          .filter((entry) => entry.topics.length > 0 || (statusFilter === 'all' && !q)),
      }))
      .filter((entry) => entry.chapters.length > 0);
  }, [data.subjects, subjectFilter, statusFilter, search]);

  const isChapterExpanded = (chapterId: string) =>
    expandedChapters[chapterId] !== false; // default expanded

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !isChapterExpanded(chapterId),
    }));
  };

  const handleCreateTopic = (e: React.FormEvent, subjectId: string, chapterId: string) => {
    e.preventDefault();
    if (!newTopicTitle.trim() || newTopicTitle.trim().length < 2) {
      setTopicError('Enter a valid topic title.');
      return;
    }
    setTopicError('');
    addTopic(subjectId, chapterId, {
      title: newTopicTitle.trim(),
      status: 'Not started',
      estimatedMinutes: Math.max(10, Math.min(240, newTopicMinutes)),
      difficulty: newTopicDifficulty,
      notes: '',
      lessonsTotal: 3,
      lessonsCompleted: 0,
    });
    setNewTopicTitle('');
    setNewTopicMinutes(45);
    setAddingTopicChapter(null);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Academic Audit"
        subtitle="Track chapter and topic mastery using five precision statuses with automatic weighted progress calculations."
        sampleNotice={data.isSampleData}
      />

      {/* Status distribution summary */}
      <Surface className="p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {subjectFilter === 'all'
                ? 'All Subjects Coverage'
                : `${data.subjects.find((s) => s.id === subjectFilter)?.name ?? 'Subject'} Coverage`}
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono-num text-3xl font-semibold text-slate-900 dark:text-white">
                {overall.percentage}%
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                across {overall.totalTopics} tracked topics · {overall.pendingCount} pending
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-5">
            {TOPIC_STATUSES.map((status) => {
              const meta = STATUS_META[status];
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === status ? 'all' : status)}
                  className={`rounded-lg px-2 py-1.5 text-left transition-colors ${
                    statusFilter === status
                      ? 'bg-slate-100 ring-1 ring-[#3B82F6] dark:bg-[#152242]'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="font-mono-num text-lg font-semibold text-slate-900 dark:text-white">
                    {overall.counts[status]}
                  </div>
                  <div className={`text-[11px] font-medium whitespace-nowrap ${meta.textClass}`}>
                    {meta.shortLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stacked multi-segment bar */}
        <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          {TOPIC_STATUSES.map((status) => {
            const count = overall.counts[status];
            const pct = overall.totalTopics > 0 ? (count / overall.totalTopics) * 100 : 0;
            if (pct === 0) return null;
            return (
              <div
                key={status}
                className={`${STATUS_META[status].barClass} transition-all duration-300`}
                style={{ width: `${pct}%` }}
                title={`${status}: ${count}`}
              />
            );
          })}
        </div>
      </Surface>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-200/70 p-1 dark:bg-[#0B1224]">
          <button
            type="button"
            onClick={() => handleSubjectChange('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              subjectFilter === 'all'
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
              onClick={() => handleSubjectChange(sub.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                subjectFilter === sub.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TopicStatus | 'all')}
            aria-label="Filter by topic status"
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
          >
            <option value="all">All Statuses</option>
            {TOPIC_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topic..."
              aria-label="Search audit topics"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Subject & chapter accordion tracker */}
      {filteredSubjects.length === 0 ? (
        <EmptyState
          title="No topics match your current filter"
          description="Clear the status or search filter to view all chapters and topics."
          action={
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setSearch('');
                handleSubjectChange('all');
              }}
              className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              Show All Topics
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          {filteredSubjects.map(({ subject, progress, chapters }) => (
            <Surface key={subject.id} className="overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {subject.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {subject.code} · {progress.masteredCount} mastered · {progress.pendingCount} pending · Exam {subject.examDate}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-32">
                    <ProgressBar value={progress.percentage} colorHex={subject.color} />
                  </div>
                  <span className="font-mono-num w-11 text-right text-sm font-semibold text-slate-900 dark:text-white">
                    {progress.percentage}%
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {chapters.map(({ chapter, chapterProgress, topics }) => {
                  const open = isChapterExpanded(chapter.id);
                  return (
                    <div key={chapter.id}>
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 px-6 py-3.5 dark:bg-[#0B1224]/70">
                        <button
                          type="button"
                          onClick={() => toggleChapter(chapter.id)}
                          aria-expanded={open}
                          className="flex min-w-0 items-center gap-2 text-left"
                        >
                          {open ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {chapter.order}. {chapter.title}
                          </span>
                          <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
                            · {chapter.weightageMarks} marks
                          </span>
                        </button>

                        <div className="flex items-center gap-3">
                          <div className="hidden w-24 sm:block">
                            <ProgressBar
                              value={chapterProgress.percentage}
                              colorHex={subject.color}
                              heightClass="h-1.5"
                            />
                          </div>
                          <span className="font-mono-num text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {chapterProgress.percentage}%
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAddingTopicChapter({ subjectId: subject.id, chapterId: chapter.id });
                              setTopicError('');
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 px-2 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Plus className="h-3 w-3" />
                            Topic
                          </button>
                        </div>
                      </div>

                      {addingTopicChapter?.chapterId === chapter.id && (
                        <form
                          onSubmit={(e) => handleCreateTopic(e, subject.id, chapter.id)}
                          className="border-t border-slate-200 bg-white px-6 py-3 dark:border-slate-800/80 dark:bg-[#0F1830]"
                        >
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                            <input
                              value={newTopicTitle}
                              onChange={(e) => setNewTopicTitle(e.target.value)}
                              placeholder="New topic name"
                              aria-label="New topic name"
                              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 sm:col-span-5 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                            />
                            <input
                              type="number"
                              min={10}
                              max={240}
                              value={newTopicMinutes}
                              onChange={(e) => setNewTopicMinutes(Number(e.target.value))}
                              aria-label="Estimated study minutes"
                              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 sm:col-span-2 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                            />
                            <select
                              value={newTopicDifficulty}
                              onChange={(e) =>
                                setNewTopicDifficulty(
                                  e.target.value as 'Core' | 'Moderate' | 'Advanced',
                                )
                              }
                              aria-label="Topic difficulty"
                              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 sm:col-span-2 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                            >
                              <option value="Core">Core</option>
                              <option value="Moderate">Moderate</option>
                              <option value="Advanced">Advanced</option>
                            </select>
                            <div className="flex gap-2 sm:col-span-3">
                              <button
                                type="submit"
                                className="h-9 flex-1 rounded-lg bg-[#3B82F6] px-3 text-xs font-semibold text-white hover:bg-[#2563EB]"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() => setAddingTopicChapter(null)}
                                className="h-9 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                          {topicError && (
                            <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                              {topicError}
                            </p>
                          )}
                        </form>
                      )}

                      {open && (
                        <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
                          {topics.map((topic) => {
                            const notesOpen = editingNotesTopicId === topic.id;
                            return (
                              <li key={topic.id} className="px-6 py-3.5">
                                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                      {topic.title}
                                    </p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                                      <span>{topic.difficulty}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{topic.estimatedMinutes} min</span>
                                      <span aria-hidden="true">·</span>
                                      <span>Updated {topic.lastUpdated}</span>
                                      <span aria-hidden="true">·</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingNotesTopicId(notesOpen ? null : topic.id)
                                        }
                                        className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                                      >
                                        {notesOpen
                                          ? 'Hide notes'
                                          : topic.notes
                                            ? 'Edit notes'
                                            : 'Add notes'}
                                      </button>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2">
                                    <select
                                      aria-label={`Status for ${topic.title}`}
                                      value={topic.status}
                                      onChange={(e) =>
                                        updateTopicStatus(
                                          subject.id,
                                          chapter.id,
                                          topic.id,
                                          e.target.value as TopicStatus,
                                        )
                                      }
                                      className={`h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] ${STATUS_META[topic.status].textClass}`}
                                    >
                                      {TOPIC_STATUSES.map((st) => (
                                        <option
                                          key={st}
                                          value={st}
                                          className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-slate-100"
                                        >
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      aria-label={`Delete topic ${topic.title}`}
                                      onClick={() => deleteTopic(subject.id, chapter.id, topic.id)}
                                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-500"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>

                                {notesOpen && (
                                  <div className="mt-3">
                                    <textarea
                                      rows={2}
                                      value={topic.notes}
                                      onChange={(e) =>
                                        updateTopicNotes(
                                          subject.id,
                                          chapter.id,
                                          topic.id,
                                          e.target.value,
                                        )
                                      }
                                      placeholder="Record revision reminders, tricky derivations, or error notes..."
                                      aria-label={`Study notes for ${topic.title}`}
                                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                                    />
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </Surface>
          ))}
        </div>
      )}
    </div>
  );
}
