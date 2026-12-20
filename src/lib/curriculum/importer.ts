import { collection, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import type { CurriculumWriter } from './importPlan';
import { validateCurriculumVersion } from './validate';
import type { CurriculumNode, CurriculumVersion } from './types';

/** Copy without undefined fields, which Firestore rejects. */
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Firestore adapter for `importCurriculum` (see importPlan.ts, which holds the safety logic).
 * Never deletes anything, never overwrites an existing node, and refuses to touch a version
 * that is no longer a draft. Needs the signed-in user to be a listed curriculum admin.
 */
export function createFirestoreWriter(db: Firestore): CurriculumWriter {
  const nodesOf = (versionId: string) => collection(db, 'curriculumVersions', versionId, 'nodes');
  return {
    async ensureDraftVersion(version: CurriculumVersion, nodeCount: number) {
      const ref = doc(db, 'curriculumVersions', version.id);
      const snapshot = await getDoc(ref);
      if (snapshot.exists()) {
        if (snapshot.data().status !== 'draft') {
          throw new Error(`Version "${version.id}" is ${String(snapshot.data().status)}, not a draft.`);
        }
        return;
      }
      await setDoc(ref, clean({ ...version, status: 'draft', nodeCount }));
    },
    async existingNodeIds(versionId: string) {
      return (await getDocs(nodesOf(versionId))).docs.map((d) => d.id);
    },
    async createNodes(versionId: string, nodes: CurriculumNode[]) {
      const batch = writeBatch(db);
      for (const node of nodes) batch.set(doc(nodesOf(versionId), node.id), clean(node));
      await batch.commit();
    },
    async countNodes(versionId: string) {
      return (await getDocs(nodesOf(versionId))).size;
    },
    async publishVersion(versionId: string) {
      await updateDoc(doc(db, 'curriculumVersions', versionId), { status: 'published' });
    },
  };
}

/** Reads a stored version and its nodes. Returns null when the version has not been saved yet. */
export async function loadStoredVersion(
  db: Firestore,
  versionId: string,
): Promise<{ version: CurriculumVersion; nodes: CurriculumNode[] } | null> {
  const snapshot = await getDoc(doc(db, 'curriculumVersions', versionId));
  if (!snapshot.exists()) return null;
  const nodeDocs = await getDocs(collection(db, 'curriculumVersions', versionId, 'nodes'));
  return { version: snapshot.data() as CurriculumVersion, nodes: nodeDocs.docs.map((d) => d.data() as CurriculumNode) };
}

/** Marks the given nodes as checked by the owner. Only works while the version is a draft. */
export async function markNodesVerified(db: Firestore, versionId: string, nodeIds: readonly string[]): Promise<void> {
  const ids = [...new Set(nodeIds)];
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + 400)) {
      batch.update(doc(db, 'curriculumVersions', versionId, 'nodes', id), { 'provenance.verified': true });
    }
    await batch.commit();
  }
}

/** Re-reads the stored draft, validates it as published (official source, everything verified), then publishes. */
export async function publishStoredVersion(db: Firestore, versionId: string): Promise<void> {
  const stored = await loadStoredVersion(db, versionId);
  if (!stored) throw new Error(`Version "${versionId}" has not been saved yet.`);
  if (stored.version.status !== 'draft') throw new Error(`Version "${versionId}" is ${stored.version.status}, not a draft.`);
  const checked = validateCurriculumVersion({ ...stored.version, status: 'published' }, stored.nodes);
  if (!checked.ok) throw new Error(`Cannot publish yet: ${checked.errors.slice(0, 3).join('; ')}`);
  await updateDoc(doc(db, 'curriculumVersions', versionId), { status: 'published' });
}
