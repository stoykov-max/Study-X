import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { BOARD_OPTIONS, GRADE_OPTIONS } from '../data/seedData';
import type { EducationBoard } from '../types/study';
import {
  ConfirmDialog,
  PageHeading,
  SectionHeader,
  Surface,
} from '../components/ui/Primitives';

const COLOR_CHOICES = ['#3B82F6', '#8B5CF6', '#10B981', '#0EA5E9', '#F59E0B', '#EC4899'];

export function SyllabusPage() {
  const {
    data,
    addSubject,
    deleteSubject,
    addChapter,
    deleteChapter,
    applyBoardTemplate,
  } = useStudy();

  const [templateBoard, setTemplateBoard] = useState<EducationBoard>(data.profile.board);
  const [templateGrade, setTemplateGrade] = useState<string>(data.profile.grade);
  const [confirmTemplateOpen, setConfirmTemplateOpen] = useState(false);
  const [isApplyingTemplate, setIsApplyingTemplate] = useState(false);
  const [templateMessage, setTemplateMessage] = useState('');
  const [templateError, setTemplateError] = useState('');

  // Add Subject form
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subExamDate, setSubExamDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [subColor, setSubColor] = useState(COLOR_CHOICES[0]);
  const [subError, setSubError] = useState('');

  // Add Chapter inline form
  const [activeSubjectForChapter, setActiveSubjectForChapter] = useState<string | null>(null);
  const [chTitle, setChTitle] = useState('');
  const [chWeight, setChWeight] = useState(10);
  const [chDate, setChDate] = useState(subExamDate);
  const [chError, setChError] = useState('');

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || subName.trim().length < 2) {
      setSubError('Enter a valid subject name (at least 2 characters).');
      return;
    }
    if (!subCode.trim()) {
      setSubError('Enter a short subject code (e.g. BIO, ECO, HIS).');
      return;
    }
    setSubError('');
    addSubject({
      name: subName.trim(),
      code: subCode.trim().toUpperCase().slice(0, 4),
      instructor: `${data.profile.board} · ${data.profile.grade}`,
      color: subColor,
      description: subDesc.trim() || 'Custom configured subject curriculum.',
      examDate: subExamDate,
    });
    setSubName('');
    setSubCode('');
    setSubDesc('');
  };

  const handleAddChapter = (e: React.FormEvent, subjectId: string) => {
    e.preventDefault();
    if (!chTitle.trim()) {
      setChError('Chapter title is required.');
      return;
    }
    if (chWeight < 1 || chWeight > 100) {
      setChError('Weightage marks must be between 1 and 100.');
      return;
    }
    setChError('');
    addChapter(subjectId, chTitle, chWeight, chDate);
    setChTitle('');
    setChWeight(10);
    setActiveSubjectForChapter(null);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Syllabus"
        subtitle="Configure educational boards, Classes 1–12 or competitive tracks, subjects, and chapter weightages."
        sampleNotice={data.isSampleData}
      />

      {templateMessage && (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {templateMessage}
        </p>
      )}
      {templateError && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {templateError}
        </p>
      )}

      {/* Board & Grade Template Configurator */}
      <Surface className="p-6">
        <SectionHeader
          title="Curriculum & Board Configuration"
          description="Switch between Classes 1–12 and competitive examination structures."
        />
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end">
          <div>
            <label htmlFor="board-select" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Educational Board / Track
            </label>
            <select
              id="board-select"
              value={templateBoard}
              disabled={isApplyingTemplate}
              onChange={(e) => setTemplateBoard(e.target.value as EducationBoard)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            >
              {BOARD_OPTIONS.map((board) => (
                <option key={board} value={board}>
                  {board}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="grade-select" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Class / Level
            </label>
            <select
              id="grade-select"
              value={templateGrade}
              disabled={isApplyingTemplate}
              onChange={(e) => setTemplateGrade(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            >
              {GRADE_OPTIONS.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button
              type="button"
              disabled={isApplyingTemplate}
              onClick={() => setConfirmTemplateOpen(true)}
              className="h-10 w-full rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Load Template Structure
            </button>
          </div>
        </div>
      </Surface>

      {/* Add Subject Form */}
      <Surface className="p-6">
        <SectionHeader
          title="Add Custom Subject"
          description="Tailor your syllabus with additional board, elective, or competitive exam subjects."
        />
        <form onSubmit={handleAddSubject} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label htmlFor="sub-name" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Subject Name
            </label>
            <input
              id="sub-name"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="e.g. Biology"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="sub-code" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Code
            </label>
            <input
              id="sub-code"
              value={subCode}
              onChange={(e) => setSubCode(e.target.value)}
              placeholder="BIO"
              maxLength={4}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            />
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="sub-desc" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Short Description
            </label>
            <input
              id="sub-desc"
              value={subDesc}
              onChange={(e) => setSubDesc(e.target.value)}
              placeholder="Core units and exam focus"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="sub-date" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Exam Date
            </label>
            <input
              id="sub-date"
              type="date"
              value={subExamDate}
              onChange={(e) => setSubExamDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            />
          </div>
          <div className="flex flex-col justify-end lg:col-span-2">
            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB]"
            >
              <Plus className="h-4 w-4" />
              Add Subject
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-12">
            <span className="text-xs text-slate-500 dark:text-slate-400">Accent color:</span>
            {COLOR_CHOICES.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Select color ${color}`}
                onClick={() => setSubColor(color)}
                className={`h-6 w-6 rounded-full transition-transform ${
                  subColor === color ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-[#0F1830]' : ''
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
            {subError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{subError}</p>
            )}
          </div>
        </form>
      </Surface>

      {/* Configured Subjects & Chapters */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {data.subjects.map((subject) => (
          <Surface key={subject.id} className="overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800/80">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {subject.code} · Exam {subject.examDate}
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white">
                  {subject.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {subject.description}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSubjectForChapter(
                      activeSubjectForChapter === subject.id ? null : subject.id,
                    );
                    setChError('');
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Chapter
                </button>
                <button
                  type="button"
                  aria-label={`Delete subject ${subject.name}`}
                  onClick={() => deleteSubject(subject.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {activeSubjectForChapter === subject.id && (
              <form
                onSubmit={(e) => handleAddChapter(e, subject.id)}
                className="border-b border-slate-200 bg-slate-50/70 px-6 py-4 dark:border-slate-800/80 dark:bg-[#0B1224]"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <input
                    value={chTitle}
                    onChange={(e) => setChTitle(e.target.value)}
                    placeholder="Chapter title"
                    aria-label="New chapter title"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 sm:col-span-5 dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={chWeight}
                    onChange={(e) => setChWeight(Number(e.target.value))}
                    aria-label="Chapter weightage marks"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 sm:col-span-2 dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
                  />
                  <input
                    type="date"
                    value={chDate}
                    onChange={(e) => setChDate(e.target.value)}
                    aria-label="Chapter target date"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 sm:col-span-3 dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-[#3B82F6] px-3 text-xs font-semibold text-white hover:bg-[#2563EB] sm:col-span-2"
                  >
                    Save
                  </button>
                </div>
                {chError && (
                  <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                    {chError}
                  </p>
                )}
              </form>
            )}

            <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {subject.chapters.length === 0 ? (
                <li className="px-6 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No chapters added yet. Use the Chapter button above to structure this subject.
                </li>
              ) : (
                subject.chapters.map((chapter) => (
                  <li
                    key={chapter.id}
                    className="flex items-center justify-between gap-3 px-6 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                        {chapter.order}. {chapter.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {chapter.topics.length} topics · {chapter.weightageMarks} marks · Target {chapter.targetDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete chapter ${chapter.title}`}
                      onClick={() => deleteChapter(subject.id, chapter.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </Surface>
        ))}
      </div>

      <ConfirmDialog
        open={confirmTemplateOpen}
        title="Replace syllabus only?"
        description={`This replaces only your subjects and chapters with the ${templateBoard} (${templateGrade}) starter template. Exam attempts, tasks, schedule blocks, countdowns, resources, tutor history, and activity records will be kept.`}
        confirmLabel={isApplyingTemplate ? 'Replacing…' : 'Replace Syllabus'}
        confirmDisabled={isApplyingTemplate}
        cancelDisabled={isApplyingTemplate}
        onConfirm={() => {
          if (isApplyingTemplate) return;
          setIsApplyingTemplate(true);
          setTemplateError('');
          setTemplateMessage('');
          void applyBoardTemplate(templateBoard, templateGrade)
            .then(() => setTemplateMessage('Syllabus replaced. Other student records were preserved.'))
            .catch((err: unknown) => setTemplateError(formatFirestoreErrorMessage(err)))
            .finally(() => {
              setIsApplyingTemplate(false);
              setConfirmTemplateOpen(false);
            });
        }}
        onCancel={() => {
          if (!isApplyingTemplate) setConfirmTemplateOpen(false);
        }}
      />
    </div>
  );
}
