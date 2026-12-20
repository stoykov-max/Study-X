import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ShieldAlert, UploadCloud } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db, formatFirestoreErrorMessage } from '../lib/firebase';
import { CLASS10_SCIENCE_NODES, CLASS10_SCIENCE_VERSION } from '../lib/curriculum/data/cbseClass10Science';
import { importCurriculum } from '../lib/curriculum/importPlan';
import { createFirestoreWriter, loadStoredVersion, markNodesVerified, publishStoredVersion } from '../lib/curriculum/importer';
import { nodeIdsForChapter, summarizeReview } from '../lib/curriculum/review';
import type { CurriculumNode, CurriculumVersion } from '../lib/curriculum/types';
import { ConfirmDialog, EmptyState, PageHeading, SectionHeader, Surface } from '../components/ui/Primitives';

const BUTTON =
  'rounded-lg bg-[#3B82F6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50';
const BUTTON_QUIET =
  'rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800';

type AdminState = 'checking' | 'yes' | 'no';

/**
 * Hidden page (no menu link) for the owner to review, verify and publish curriculum.
 * Everything here is also enforced by Firestore rules: only listed admins can write.
 */
export function AdminCurriculumPage() {
  const { user } = useAuth();
  const [admin, setAdmin] = useState<AdminState>('checking');
  const [stored, setStored] = useState<{ version: CurriculumVersion; nodes: CurriculumNode[] } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);

  const versionId = CLASS10_SCIENCE_VERSION.id;

  const refresh = useCallback(async () => {
    setStored(await loadStoredVersion(db, versionId));
    setLoaded(true);
  }, [versionId]);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!user) return;
      try {
        const snapshot = await getDoc(doc(db, 'admins', user.uid));
        if (cancelled) return;
        setAdmin(snapshot.exists() ? 'yes' : 'no');
        if (snapshot.exists()) await refresh();
      } catch {
        if (!cancelled) setAdmin('no');
      }
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, [user, refresh]);

  const status = stored?.version.status ?? 'not saved';
  const isDraft = stored?.version.status === 'draft';
  const nodesShown = stored?.nodes ?? CLASS10_SCIENCE_NODES;
  const summary = useMemo(() => summarizeReview(nodesShown), [nodesShown]);
  const savedCount = stored?.nodes.length ?? 0;
  const complete = savedCount === CLASS10_SCIENCE_NODES.length;

  async function run(action: () => Promise<string | void>) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      await refresh();
      if (text) setMessage({ kind: 'ok', text });
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : formatFirestoreErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const saveDraft = () =>
    run(async () => {
      const result = await importCurriculum(CLASS10_SCIENCE_VERSION, CLASS10_SCIENCE_NODES, createFirestoreWriter(db), { publish: false });
      return `Saved as a draft: ${result.written} new items, ${result.skippedExisting} already there. Students cannot see it yet.`;
    });

  const verifyChapter = (chapterId: string) =>
    run(async () => {
      await markNodesVerified(db, versionId, nodeIdsForChapter(nodesShown, chapterId));
    });

  const verifyStructure = () =>
    run(async () => {
      await markNodesVerified(db, versionId, summary.structureNodeIds);
    });

  const publish = () =>
    run(async () => {
      setConfirmPublish(false);
      await publishStoredVersion(db, versionId);
      return 'Published. Students can now see this curriculum, and it can no longer be edited.';
    });

  if (admin === 'checking') {
    return <p className="p-6 text-sm text-slate-500">Checking access...</p>;
  }
  if (admin === 'no') {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Not available"
        description="This page is only for curriculum administrators."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Curriculum admin"
        subtitle="CBSE Class 10 Science (086), session 2026-27. Check each chapter against your textbook, then publish."
      />

      {message && (
        <p
          role="status"
          className={`rounded-lg border px-3 py-2 text-sm ${
            message.kind === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {message.text}
        </p>
      )}

      <Surface className="p-4 sm:p-5">
        <SectionHeader title="Status" description="Source: CBSE Science SecP1 2026-27, read on 2026-12-20." />
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-slate-500">Version</dt>
            <dd className="font-semibold capitalize text-slate-900 dark:text-slate-100">{status}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Checked</dt>
            <dd className="font-semibold text-slate-900 dark:text-slate-100">
              {summary.verifiedNodes} / {summary.totalNodes}
            </dd>
          </div>
        </dl>
        {!loaded && <p className="mt-3 text-sm text-slate-500">Loading...</p>}
        {loaded && !stored && (
          <button type="button" className={`${BUTTON} mt-4 inline-flex items-center gap-2`} disabled={busy} onClick={saveDraft}>
            <UploadCloud className="h-4 w-4" /> Save draft to Firestore
          </button>
        )}
        {loaded && stored && isDraft && !complete && (
          <button type="button" className={`${BUTTON} mt-4`} disabled={busy} onClick={saveDraft}>
            Finish saving ({savedCount} of {CLASS10_SCIENCE_NODES.length} saved)
          </button>
        )}
        {loaded && stored && !isDraft && (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">This version is {status} and is frozen.</p>
        )}
      </Surface>

      {stored && isDraft && complete && (
        <>
          <Surface className="p-4 sm:p-5">
            <SectionHeader
              title="Subject and units"
              description="Science, the five units and their marks (25, 25, 12, 13 and 5)."
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-sm text-slate-700 dark:text-slate-300">
                {summary.structureVerified ? 'Checked' : 'Not checked yet'}
              </span>
              <button type="button" className={BUTTON_QUIET} disabled={busy || summary.structureVerified} onClick={verifyStructure}>
                Mark as checked
              </button>
            </div>
          </Surface>

          {summary.chapters.map((chapter) => (
            <Surface key={chapter.id} className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">{chapter.unitTitle}</p>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{chapter.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {chapter.sourceKind === 'owner-entered' ? 'Title from your textbook' : 'Official CBSE topic'} ·{' '}
                    {chapter.assessedInAnnualExam ? 'Assessed in the year-end exam' : 'Not assessed in the year-end exam'}
                  </p>
                </div>
                {chapter.verified ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" /> Checked
                  </span>
                ) : (
                  <button type="button" className={`${BUTTON_QUIET} shrink-0`} disabled={busy} onClick={() => verifyChapter(chapter.id)}>
                    Mark as checked
                  </button>
                )}
              </div>
              {chapter.reviewNote && !chapter.verified && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  Please check: {chapter.reviewNote}
                </p>
              )}
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {chapter.topicCount} topics
                </summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                  {chapter.topics.map((topic) => (
                    <li key={topic.id}>
                      {topic.title}
                      {!topic.assessedInAnnualExam && <span className="text-xs text-slate-500"> (not assessed in year-end exam)</span>}
                    </li>
                  ))}
                </ul>
              </details>
            </Surface>
          ))}

          <Surface className="p-4 sm:p-5">
            <SectionHeader
              title="Publish"
              description="Publishing makes this curriculum visible to students and freezes it. Everything must be checked first."
            />
            <button
              type="button"
              className={`${BUTTON} mt-3`}
              disabled={busy || !summary.allVerified || !summary.structureVerified}
              onClick={() => setConfirmPublish(true)}
            >
              Publish curriculum
            </button>
            {!summary.allVerified && (
              <p className="mt-2 text-xs text-slate-500">
                {summary.totalNodes - summary.verifiedNodes} items are still unchecked.
              </p>
            )}
          </Surface>
        </>
      )}

      <ConfirmDialog
        open={confirmPublish}
        title="Publish Class 10 Science?"
        description="Students will see it right away, and it can no longer be edited. To change it later, a new version is needed."
        confirmLabel="Publish"
        confirmDisabled={busy}
        onConfirm={publish}
        onCancel={() => setConfirmPublish(false)}
      />
    </div>
  );
}
