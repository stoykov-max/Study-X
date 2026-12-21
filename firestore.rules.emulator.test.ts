import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ID = 'demo-study-x-phase-0';
let testEnv: RulesTestEnvironment;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync(path.join(__dirname, 'firestore.rules'), 'utf8') },
  });
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/student-a'), { uid: 'student-a', email: 'a@example.test' });
    await setDoc(doc(db, 'users/student-a/subjects/math'), {
      id: 'math', ownerId: 'student-a', name: 'Mathematics', code: 'MATH', color: '#3B82F6',
      examDate: '', createdAt: new Date(), updatedAt: new Date(),
    });
  });
});

after(async () => {
  await testEnv.cleanup();
});

describe('Firestore Emulator student data rules', () => {
  it('allows verified owners to read their profile and owner-filtered records', async () => {
    const db = testEnv.authenticatedContext('student-a', {
      email: 'a@example.test', email_verified: true,
    }).firestore();
    await assertSucceeds(getDoc(doc(db, 'users/student-a')));
    const result = await assertSucceeds(getDocs(query(
      collection(db, 'users/student-a/subjects'),
      where('ownerId', '==', 'student-a'),
    )));
    assert.equal(result.size, 1);
  });

  it('denies unauthenticated, unverified, and cross-account reads', async () => {
    const anonymousDb = testEnv.unauthenticatedContext().firestore();
    const unverifiedDb = testEnv.authenticatedContext('student-a', {
      email: 'a@example.test', email_verified: false,
    }).firestore();
    const studentBDb = testEnv.authenticatedContext('student-b', {
      email: 'b@example.test', email_verified: true,
    }).firestore();

    await assertFails(getDoc(doc(anonymousDb, 'users/student-a')));
    await assertFails(getDoc(doc(unverifiedDb, 'users/student-a')));
    await assertFails(getDocs(query(
      collection(unverifiedDb, 'users/student-a/subjects'),
      where('ownerId', '==', 'student-a'),
    )));
    await assertFails(getDoc(doc(studentBDb, 'users/student-a/subjects/math')));
  });

  it('rejects forged owner IDs and unverified writes, while allowing verified owner writes', async () => {
    const ownerDb = testEnv.authenticatedContext('student-a', {
      email: 'a@example.test', email_verified: true,
    }).firestore();
    const unverifiedDb = testEnv.authenticatedContext('student-a', {
      email: 'a@example.test', email_verified: false,
    }).firestore();
    const forgedDb = testEnv.authenticatedContext('student-b', {
      email: 'b@example.test', email_verified: true,
    }).firestore();

    await assertFails(setDoc(doc(forgedDb, 'users/student-a/subjects/forged'), {
      id: 'forged', ownerId: 'student-b', name: 'Forged', code: 'BAD', color: '#3B82F6',
      examDate: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(unverifiedDb, 'users/student-a/subjects/unverified'), {
      id: 'unverified', ownerId: 'student-a', name: 'Unverified', code: 'NO', color: '#3B82F6',
      examDate: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertSucceeds(setDoc(doc(ownerDb, 'users/student-a/subjects/chem'), {
      id: 'chem', ownerId: 'student-a', name: 'Chemistry', code: 'CHEM', color: '#3B82F6',
      examDate: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it("prevents another account from deleting a student's record", async () => {
    const studentBDb = testEnv.authenticatedContext('student-b', {
      email: 'b@example.test', email_verified: true,
    }).firestore();
    await assertFails(deleteDoc(doc(studentBDb, 'users/student-a/subjects/math')));
  });
});

describe('Phase 1 curriculum rules', () => {
  const verified = (uid: string) => testEnv.authenticatedContext(uid, { email: `${uid}@example.test`, email_verified: true }).firestore();
  const unverified = (uid: string) => testEnv.authenticatedContext(uid, { email: `${uid}@example.test`, email_verified: false }).firestore();

  before(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'curriculumVersions/pub-v1'), { id: 'pub-v1', status: 'published' });
      await setDoc(doc(db, 'curriculumVersions/pub-v1/nodes/ch-1'), { id: 'ch-1', title: 'Chapter one' });
      await setDoc(doc(db, 'curriculumVersions/draft-v1'), { id: 'draft-v1', status: 'draft' });
      await setDoc(doc(db, 'curriculumVersions/draft-v1/nodes/ch-1'), { id: 'ch-1', title: 'Hidden draft chapter' });
    });
  });

  it('lets verified students read published curriculum only', async () => {
    const db = verified('student-a');
    await assertSucceeds(getDoc(doc(db, 'curriculumVersions/pub-v1')));
    await assertSucceeds(getDoc(doc(db, 'curriculumVersions/pub-v1/nodes/ch-1')));
    await assertSucceeds(getDocs(query(collection(db, 'curriculumVersions'), where('status', '==', 'published'))));
    await assertFails(getDoc(doc(db, 'curriculumVersions/draft-v1')));
    await assertFails(getDoc(doc(db, 'curriculumVersions/draft-v1/nodes/ch-1')));
  });

  it('denies curriculum reads to anonymous and unverified users', async () => {
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'curriculumVersions/pub-v1')));
    await assertFails(getDoc(doc(unverified('student-a'), 'curriculumVersions/pub-v1')));
  });

  it('never lets an app write or delete curriculum', async () => {
    const db = verified('student-a');
    await assertFails(setDoc(doc(db, 'curriculumVersions/pub-v1'), { id: 'pub-v1', status: 'published' }));
    await assertFails(setDoc(doc(db, 'curriculumVersions/pub-v1/nodes/ch-2'), { id: 'ch-2' }));
    await assertFails(deleteDoc(doc(db, 'curriculumVersions/pub-v1/nodes/ch-1')));
  });

  it('lets a verified owner create, update and delete their own progress', async () => {
    const db = verified('student-a');
    const ref = doc(db, 'users/student-a/curriculumProgress/ch-1');
    await assertSucceeds(setDoc(ref, {
      id: 'ch-1', ownerId: 'student-a', nodeId: 'ch-1', curriculumVersionId: 'pub-v1',
      status: 'studied', confidence: 3, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertSucceeds(updateDoc(ref, { status: 'mastered', confidence: 5, updatedAt: serverTimestamp() }));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(deleteDoc(ref));
  });

  it('rejects invalid progress and attempts to store demonstrated results', async () => {
    const db = verified('student-a');
    const base = {
      id: 'ch-2', ownerId: 'student-a', nodeId: 'ch-2', curriculumVersionId: 'pub-v1',
      status: 'studied', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'users/student-a/curriculumProgress/ch-2');
    await assertFails(setDoc(ref, { ...base, status: 'expert' }));
    await assertFails(setDoc(ref, { ...base, confidence: 9 }));
    await assertFails(setDoc(ref, { ...base, accuracy: 1 }));
    await assertFails(setDoc(ref, { ...base, ownerId: 'student-b' }));
  });

  it('keeps one student from reading or writing another student progress', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/student-a/curriculumProgress/ch-9'), {
        id: 'ch-9', ownerId: 'student-a', nodeId: 'ch-9', curriculumVersionId: 'pub-v1',
        status: 'studied', createdAt: new Date(), updatedAt: new Date(),
      });
    });
    const other = verified('student-b');
    await assertFails(getDoc(doc(other, 'users/student-a/curriculumProgress/ch-9')));
    await assertFails(setDoc(doc(other, 'users/student-a/curriculumProgress/ch-8'), {
      id: 'ch-8', ownerId: 'student-a', nodeId: 'ch-8', curriculumVersionId: 'pub-v1',
      status: 'studied', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(unverified('student-a'), 'users/student-a/curriculumProgress/ch-7'), {
      id: 'ch-7', ownerId: 'student-a', nodeId: 'ch-7', curriculumVersionId: 'pub-v1',
      status: 'studied', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });
});

describe('Phase 1 curriculum admin rules', () => {
  const verified = (uid: string) => testEnv.authenticatedContext(uid, { email: `${uid}@example.test`, email_verified: true }).firestore();

  before(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'admins/admin-1'), { createdAt: new Date() });
    });
  });

  it('lets an admin create a draft version and its nodes, and read drafts', async () => {
    const db = verified('admin-1');
    await assertSucceeds(setDoc(doc(db, 'curriculumVersions/adm-draft'), { id: 'adm-draft', status: 'draft' }));
    await assertSucceeds(setDoc(doc(db, 'curriculumVersions/adm-draft/nodes/n1'), { id: 'n1', versionId: 'adm-draft', title: 'One' }));
    await assertSucceeds(getDoc(doc(db, 'curriculumVersions/adm-draft/nodes/n1')));
  });

  it('refuses curriculum writes from non-admins', async () => {
    const db = verified('student-a');
    await assertFails(setDoc(doc(db, 'curriculumVersions/hack'), { id: 'hack', status: 'draft' }));
    await assertFails(getDoc(doc(db, 'curriculumVersions/adm-draft')));
  });

  it('refuses to create a version that is already published', async () => {
    await assertFails(setDoc(doc(verified('admin-1'), 'curriculumVersions/born-published'), { id: 'born-published', status: 'published' }));
  });

  it('freezes a published version: no node edits, no deletes, only retiring', async () => {
    const db = verified('admin-1');
    await assertSucceeds(updateDoc(doc(db, 'curriculumVersions/adm-draft'), { status: 'published' }));
    await assertFails(setDoc(doc(db, 'curriculumVersions/adm-draft/nodes/n1'), { id: 'n1', versionId: 'adm-draft', title: 'Changed' }));
    await assertFails(deleteDoc(doc(db, 'curriculumVersions/adm-draft/nodes/n1')));
    await assertFails(deleteDoc(doc(db, 'curriculumVersions/adm-draft')));
    await assertFails(updateDoc(doc(db, 'curriculumVersions/adm-draft'), { status: 'retired', id: 'other' }));
    await assertSucceeds(updateDoc(doc(db, 'curriculumVersions/adm-draft'), { status: 'retired' }));
  });

  it('never lets anyone change the admins list from an app', async () => {
    await assertFails(setDoc(doc(verified('student-a'), 'admins/student-a'), { createdAt: new Date() }));
    await assertFails(setDoc(doc(verified('admin-1'), 'admins/admin-2'), { createdAt: new Date() }));
  });
});
