import { collection, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import type { CurriculumWriter } from './importPlan';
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
