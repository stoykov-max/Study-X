import test from 'node:test';
import assert from 'node:assert/strict';
import { replaceOnlySyllabusCollections } from './syllabusReplacement';

test('stages a replacement before deleting only captured subjects and chapters', async () => {
  const subjects = ['old-subject-1', 'old-subject-2'];
  const chapters = ['old-chapter-1'];
  const unrelated = {
    examAttempts: ['exam-1'], tasks: ['task-1'], scheduleBlocks: ['block-1'],
    resources: ['resource-1'], tutorHistory: ['message-1'], activity: ['2026-12-19'],
  };
  const events: string[] = [];

  await replaceOnlySyllabusCollections({
    readPreviousSubjects: async () => { events.push('read-subjects'); return subjects; },
    readPreviousChapters: async () => { events.push('read-chapters'); return chapters; },
    stageReplacement: async () => { events.push('stage'); },
    deletePreviousSubjects: async (records) => { events.push(`delete-subjects:${records.join(',')}`); },
    deletePreviousChapters: async (records) => { events.push(`delete-chapters:${records.join(',')}`); },
  });

  assert.deepEqual(events, [
    'read-subjects', 'read-chapters', 'stage',
    'delete-subjects:old-subject-1,old-subject-2', 'delete-chapters:old-chapter-1',
  ]);
  assert.deepEqual(unrelated, {
    examAttempts: ['exam-1'], tasks: ['task-1'], scheduleBlocks: ['block-1'],
    resources: ['resource-1'], tutorHistory: ['message-1'], activity: ['2026-12-19'],
  });
});

test('does not delete the existing syllabus if staging fails', async () => {
  let deleted = false;
  let markedStaged = false;
  await assert.rejects(replaceOnlySyllabusCollections({
    readPreviousSubjects: async () => ['old-subject'],
    readPreviousChapters: async () => ['old-chapter'],
    stageReplacement: async () => { throw new Error('staging failed'); },
    markReplacementStaged: () => { markedStaged = true; },
    deletePreviousSubjects: async () => { deleted = true; },
    deletePreviousChapters: async () => { deleted = true; },
  }), /staging failed/);
  assert.equal(deleted, false);
  assert.equal(markedStaged, false);
});

test('marks staged success before reporting a cleanup failure', async () => {
  let staged = false;
  await assert.rejects(replaceOnlySyllabusCollections({
    readPreviousSubjects: async () => ['old-subject'],
    readPreviousChapters: async () => [],
    stageReplacement: async () => undefined,
    markReplacementStaged: () => { staged = true; },
    deletePreviousSubjects: async () => { throw new Error('cleanup failed'); },
    deletePreviousChapters: async () => undefined,
  }), /cleanup failed/);
  assert.equal(staged, true);
});
