import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Plus, Trash2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import type { PriorityLevel, StudyTask } from '../types/study';
import {
  computeDaysUntil,
  prioritizePendingTopics,
  validateTaskInput,
} from '../utils/academicMath';
import {
  EmptyState,
  PageHeading,
  ProgressBar,
  SectionHeader,
  StatusText,
  Surface,
} from '../components/ui/Primitives';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function StudyPlannerPage() {
  const {
    data,
    addTask,
    toggleTask,
    deleteTask,
    addScheduleBlock,
    toggleScheduleBlock,
    deleteScheduleBlock,
    addCountdown,
    deleteCountdown,
  } = useStudy();

  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');

  // Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubjectId, setTaskSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [taskDueDate, setTaskDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [taskDuration, setTaskDuration] = useState(45);
  const [taskPriority, setTaskPriority] = useState<PriorityLevel>('High');
  const [taskType, setTaskType] = useState<StudyTask['type']>('Revision');
  const [taskErrors, setTaskErrors] = useState<Record<string, string>>({});

  // Schedule block form state
  const [blockDay, setBlockDay] = useState(0);
  const [blockStart, setBlockStart] = useState('18:00');
  const [blockEnd, setBlockEnd] = useState('19:30');
  const [blockSubject, setBlockSubject] = useState(data.subjects[0]?.id ?? '');
  const [blockTitle, setBlockTitle] = useState('');
  const [blockError, setBlockError] = useState('');

  // Countdown form state
  const [cdTitle, setCdTitle] = useState('');
  const [cdDate, setCdDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().slice(0, 10);
  });
  const [cdNote, setCdNote] = useState('');
  const [cdError, setCdError] = useState('');

  useEffect(() => {
    if (data.subjects.length > 0 && !data.subjects.some((s) => s.id === taskSubjectId)) {
      setTaskSubjectId(data.subjects[0].id);
    }
    if (data.subjects.length > 0 && !data.subjects.some((s) => s.id === blockSubject)) {
      setBlockSubject(data.subjects[0].id);
    }
  }, [data.subjects, taskSubjectId, blockSubject]);

  const priorityTopics = useMemo(() => prioritizePendingTopics(data.subjects, 6), [data.subjects]);

  const completedTasks = data.tasks.filter((t) => t.completed).length;
  const taskProgress =
    data.tasks.length > 0 ? Math.round((completedTasks / data.tasks.length) * 100) : 0;

  const sortedCountdowns = useMemo(
    () =>
      [...data.examCountdowns].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      ),
    [data.examCountdowns],
  );

  const subjectNameById = (id: string) =>
    data.subjects.find((s) => s.id === id)?.name ?? 'General';
  const subjectColorById = (id: string) =>
    data.subjects.find((s) => s.id === id)?.color ?? '#3B82F6';

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateTaskInput({
      title: taskTitle,
      dueDate: taskDueDate,
      durationMinutes: taskDuration,
    });
    if (!validation.valid) {
      setTaskErrors(validation.errors);
      return;
    }
    setTaskErrors({});
    addTask({
      title: taskTitle.trim(),
      subjectId: taskSubjectId || data.subjects[0]?.id || '',
      dueDate: taskDueDate,
      durationMinutes: taskDuration,
      priority: taskPriority,
      completed: false,
      type: taskType,
    });
    setTaskTitle('');
    setTaskDuration(45);
  };

  const handleAddBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) {
      setBlockError('Enter a session title.');
      return;
    }
    if (blockEnd <= blockStart) {
      setBlockError('End time must be after start time.');
      return;
    }
    setBlockError('');
    addScheduleBlock({
      dayOfWeek: blockDay,
      startTime: blockStart,
      endTime: blockEnd,
      subjectId: blockSubject || data.subjects[0]?.id || '',
      title: blockTitle.trim(),
      completed: false,
    });
    setBlockTitle('');
  };

  const handleAddCountdown = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cdTitle.trim()) {
      setCdError('Enter an examination name.');
      return;
    }
    setCdError('');
    addCountdown({
      title: cdTitle.trim(),
      date: cdDate,
      syllabusNote: cdNote.trim() || 'Full configured syllabus',
    });
    setCdTitle('');
    setCdNote('');
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Study Planner"
        subtitle="Manage daily tasks, weekly time blocks, examination countdowns, and priority pending topics."
        sampleNotice={data.isSampleData}
        action={
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#0B1224]">
            <button
              type="button"
              onClick={() => setTab('daily')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'daily'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Daily & Tasks
            </button>
            <button
              type="button"
              onClick={() => setTab('weekly')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'weekly'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Weekly Schedule
            </button>
          </div>
        }
      />

      {/* Study progress strip */}
      <Surface className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Task Completion Progress
          </p>
          <p className="mt-0.5 text-sm text-slate-800 dark:text-slate-200">
            <span className="font-mono-num font-semibold">{completedTasks}</span> of{' '}
            <span className="font-mono-num font-semibold">{data.tasks.length}</span> tasks completed
          </p>
        </div>
        <div className="flex items-center gap-3 sm:w-72">
          <ProgressBar value={taskProgress} label="Planner task completion" />
          <span className="font-mono-num w-11 text-right text-sm font-semibold text-slate-900 dark:text-white">
            {taskProgress}%
          </span>
        </div>
      </Surface>

      {tab === 'daily' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Task CRUD */}
          <div className="space-y-6 lg:col-span-7">
            <Surface className="p-6">
              <SectionHeader
                title="Add Study Task"
                description="Schedule revision, practice, lecture review, or timed mocks."
              />
              <form onSubmit={handleAddTask} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="task-title" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Task Title
                  </label>
                  <input
                    id="task-title"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g. Solve 15 Ray Optics numericals"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                  />
                  {taskErrors.title && (
                    <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                      {taskErrors.title}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label htmlFor="task-subject" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Subject
                    </label>
                    <select
                      id="task-subject"
                      value={taskSubjectId}
                      onChange={(e) => setTaskSubjectId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                    >
                      {data.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="task-date" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Due Date
                    </label>
                    <input
                      id="task-date"
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="task-duration" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Minutes
                    </label>
                    <input
                      id="task-duration"
                      type="number"
                      min={10}
                      max={480}
                      value={taskDuration}
                      onChange={(e) => setTaskDuration(Number(e.target.value))}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono-num text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="task-priority" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Priority
                    </label>
                    <select
                      id="task-priority"
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as PriorityLevel)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                    >
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                </div>

                {(taskErrors.dueDate || taskErrors.durationMinutes) && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {taskErrors.dueDate || taskErrors.durationMinutes}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as StudyTask['type'])}
                    aria-label="Task category"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                  >
                    <option value="Revision">Revision</option>
                    <option value="Practice">Practice</option>
                    <option value="Lecture">Lecture</option>
                    <option value="Mock Test">Mock Test</option>
                    <option value="Reading">Reading</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Task
                  </button>
                </div>
              </form>
            </Surface>

            <Surface className="overflow-hidden">
              <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800/80">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Active Task Queue
                </h2>
              </div>
              {data.tasks.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Calendar}
                    title="No study tasks planned"
                    description="Add a task above or pull a high-priority pending topic from the sidebar."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  {data.tasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-start justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-[#152242]/40"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <button
                          type="button"
                          onClick={() => toggleTask(task.id)}
                          aria-label={
                            task.completed
                              ? `Mark "${task.title}" incomplete`
                              : `Mark "${task.title}" complete`
                          }
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            task.completed
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-slate-400 hover:border-[#3B82F6] dark:border-slate-600'
                          }`}
                        >
                          {task.completed && <Check className="h-3.5 w-3.5" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              task.completed
                                ? 'text-slate-400 line-through dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {subjectNameById(task.subjectId)} · {task.type} · {task.durationMinutes} min · Due {task.dueDate} ·{' '}
                            <span
                              className={
                                task.priority === 'High'
                                  ? 'font-medium text-red-600 dark:text-red-400'
                                  : task.priority === 'Medium'
                                    ? 'font-medium text-amber-600 dark:text-amber-400'
                                    : 'text-slate-500'
                              }
                            >
                              {task.priority} priority
                            </span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete task "${task.title}"`}
                        onClick={() => deleteTask(task.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Surface>
          </div>

          {/* Right column: Pending Topic Prioritisation + Exam Countdowns */}
          <div className="space-y-6 lg:col-span-5">
            <Surface className="p-6">
              <SectionHeader
                title="Pending-Topic Prioritisation"
                description="Live queue ranked from Academic Audit."
              />
              <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800/80">
                {priorityTopics.length === 0 ? (
                  <li className="py-6 text-center text-sm text-slate-500">
                    All topics are studied or mastered.
                  </li>
                ) : (
                  priorityTopics.map((item) => (
                    <li key={item.topicId} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.topicTitle}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{item.subjectName}</span>
                          <span aria-hidden="true">·</span>
                          <StatusText status={item.status} />
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-500">
                          {item.reason}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          addTask({
                            title: `Revise ${item.topicTitle}`,
                            subjectId: item.subjectId,
                            chapterTitle: item.chapterTitle,
                            dueDate: new Date().toISOString().slice(0, 10),
                            durationMinutes: item.estimatedMinutes,
                            priority: 'High',
                            completed: false,
                            type: 'Revision',
                          })
                        }
                        className="shrink-0 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#3B82F6] hover:text-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:text-blue-400"
                      >
                        Schedule
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </Surface>

            <Surface className="p-6">
              <SectionHeader
                title="Examination Countdowns"
                description="Track upcoming test dates."
              />
              <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800/80">
                {sortedCountdowns.map((cd) => {
                  const days = computeDaysUntil(cd.date);
                  return (
                    <li key={cd.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {cd.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {cd.date} · {cd.syllabusNote}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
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
                        <button
                          type="button"
                          aria-label={`Remove countdown ${cd.title}`}
                          onClick={() => deleteCountdown(cd.id)}
                          className="text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <form onSubmit={handleAddCountdown} className="mt-4 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800/80">
                <input
                  value={cdTitle}
                  onChange={(e) => setCdTitle(e.target.value)}
                  placeholder="New exam title"
                  aria-label="New exam countdown title"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                />
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={cdDate}
                    onChange={(e) => setCdDate(e.target.value)}
                    aria-label="Exam countdown date"
                    className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-[#3B82F6] px-3 text-xs font-semibold text-white hover:bg-[#2563EB]"
                  >
                    Add
                  </button>
                </div>
                <input
                  value={cdNote}
                  onChange={(e) => setCdNote(e.target.value)}
                  placeholder="Syllabus scope (optional)"
                  aria-label="Exam countdown syllabus note"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                />
                {cdError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{cdError}</p>
                )}
              </form>
            </Surface>
          </div>
        </div>
      ) : (
        /* WEEKLY SCHEDULE VIEW */
        <div className="space-y-6">
          <Surface className="p-6">
            <SectionHeader
              title="Add Weekly Time Block"
              description="Build a recurring study timetable across the week."
            />
            <form onSubmit={handleAddBlock} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <select
                value={blockDay}
                onChange={(e) => setBlockDay(Number(e.target.value))}
                aria-label="Day of week"
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              >
                {DAY_LABELS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={blockStart}
                onChange={(e) => setBlockStart(e.target.value)}
                aria-label="Start time"
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              />
              <input
                type="time"
                value={blockEnd}
                onChange={(e) => setBlockEnd(e.target.value)}
                aria-label="End time"
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              />
              <select
                value={blockSubject}
                onChange={(e) => setBlockSubject(e.target.value)}
                aria-label="Block subject"
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                value={blockTitle}
                onChange={(e) => setBlockTitle(e.target.value)}
                placeholder="Session focus"
                aria-label="Session focus title"
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              />
              <button
                type="submit"
                className="h-9 rounded-lg bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
              >
                Add Block
              </button>
            </form>
            {blockError && (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">{blockError}</p>
            )}
          </Surface>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-7">
            {DAY_LABELS.map((day, dayIndex) => {
              const blocks = data.scheduleBlocks
                .filter((b) => b.dayOfWeek === dayIndex)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                <Surface key={day} className="flex flex-col p-4">
                  <h3 className="border-b border-slate-200 pb-2 text-xs font-semibold tracking-wide text-slate-900 dark:border-slate-800/80 dark:text-white">
                    {day}
                  </h3>
                  <div className="mt-3 flex-1 space-y-2.5">
                    {blocks.length === 0 ? (
                      <p className="text-xs text-slate-400 dark:text-slate-500">No blocks</p>
                    ) : (
                      blocks.map((block) => (
                        <div
                          key={block.id}
                          className="rounded-lg bg-slate-50 p-2.5 dark:bg-[#0B1224]"
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span
                              className="font-mono-num text-[11px] font-medium"
                              style={{ color: subjectColorById(block.subjectId) }}
                            >
                              {block.startTime}–{block.endTime}
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete schedule block ${block.title}`}
                              onClick={() => deleteScheduleBlock(block.id)}
                              className="text-slate-400 hover:text-red-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleScheduleBlock(block.id)}
                            className={`mt-1 block w-full text-left text-xs font-medium ${
                              block.completed
                                ? 'text-slate-400 line-through'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {block.title}
                          </button>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {subjectNameById(block.subjectId)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </Surface>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
