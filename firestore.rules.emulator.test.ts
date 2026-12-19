import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';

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
