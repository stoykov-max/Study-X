import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, BookOpen, Plus, Search, Trash2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import type { StudyResource } from '../types/study';
import { EmptyState, PageHeading, SectionHeader, Surface } from '../components/ui/Primitives';

const CATEGORIES: StudyResource['category'][] = [
  'Formula Sheet',
  'Lecture Notes',
  'Past Paper',
  'Reference Guide',
  'Summary',
];

export function ResourcesPage() {
  const { data, toggleBookmarkResource, addResource, deleteResource } = useStudy();
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [query, setQuery] = useState('');

  // Add custom resource form
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [category, setCategory] = useState<StudyResource['category']>('Reference Guide');
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (data.subjects.length > 0 && !data.subjects.some((s) => s.id === subjectId)) {
      setSubjectId(data.subjects[0].id);
    }
  }, [data.subjects, subjectId]);

  const subjectName = (id: string) =>
    data.subjects.find((s) => s.id === id)?.name ?? 'General';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.resources.filter((res) => {
      if (bookmarkedOnly && !res.bookmarked) return false;
      if (categoryFilter !== 'all' && res.category !== categoryFilter) return false;
      if (
        q &&
        !res.title.toLowerCase().includes(q) &&
        !res.summary.toLowerCase().includes(q) &&
        !subjectName(res.subjectId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.resources, bookmarkedOnly, categoryFilter, query, data.subjects]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 3) {
      setError('Enter a resource title (minimum 3 characters).');
      return;
    }
    if (!summary.trim()) {
      setError('Provide a short description for this study resource.');
      return;
    }
    setError('');
    addResource({
      title: title.trim(),
      subjectId: subjectId || data.subjects[0]?.id || '',
      category,
      format: 'Notes',
      sizeLabel: 'Custom entry',
      summary: summary.trim(),
    });
    setTitle('');
    setSummary('');
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Resources"
        subtitle="Curated formula sheets, reference notes, past paper blueprints, and custom study bookmarks."
        sampleNotice={data.isSampleData}
      />

      {/* Filter & search bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-200/70 p-1 dark:bg-[#0B1224]">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#152242] dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setBookmarkedOnly((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
              bookmarkedOnly
                ? 'border-[#3B82F6] bg-[#3B82F6]/12 text-[#2563EB] dark:text-[#60A5FA]'
                : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Bookmarked
          </button>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search library..."
              aria-label="Search study resources"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0F1830] dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Resource grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No resources match your filters"
          description="Try showing all categories or add a custom note entry below."
          action={
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setBookmarkedOnly(false);
                setQuery('');
              }}
              className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((res) => (
            <Surface key={res.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {subjectName(res.subjectId)} · {res.category}
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleBookmarkResource(res.id)}
                      aria-label={
                        res.bookmarked
                          ? `Remove bookmark for ${res.title}`
                          : `Bookmark ${res.title}`
                      }
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                        res.bookmarked
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Bookmark
                        className="h-4 w-4"
                        fill={res.bookmarked ? 'currentColor' : 'none'}
                      />
                    </button>
                    {res.isCustom && (
                      <button
                        type="button"
                        onClick={() => deleteResource(res.id)}
                        aria-label={`Delete resource ${res.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {res.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {res.summary}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                <span>
                  {res.format} · {res.sizeLabel}
                </span>
                <span>{res.updatedAt}</span>
              </div>
            </Surface>
          ))}
        </div>
      )}

      {/* Add custom study resource */}
      <Surface className="p-6">
        <SectionHeader
          title="Save Custom Study Note"
          description="Add personal summary sheets, textbook page references, or revision links to your private Cloud Firestore library."
        />
        <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label htmlFor="res-title" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Resource Title
            </label>
            <input
              id="res-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Thermodynamics Entropy Summary"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="res-subject" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Subject
            </label>
            <select
              id="res-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            >
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="res-category" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Category
            </label>
            <select
              id="res-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as StudyResource['category'])}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="res-summary" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Summary Note
            </label>
            <input
              id="res-summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Key chapters or page refs"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
            />
          </div>
          <div className="flex flex-col justify-end lg:col-span-2">
            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white hover:bg-[#2563EB]"
            >
              <Plus className="h-4 w-4" />
              Save
            </button>
          </div>
        </form>
        {error && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      </Surface>
    </div>
  );
}
