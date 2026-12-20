import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStudyXBackup } from './backup';

function currentBackup() {
  return {
    format: 'STUDY-X',
    version: 3,
    createdAt: '2026-12-19T12:00:00.000Z',
    profile: {
      name: 'Student',
      grade: 'Class 10',
      board: 'CBSE',
      targetExam: 'Boards',
      dailyGoalHours: 4,
      weeklyGoalHours: 28,
      avatarUrl: '/avatar.png',
    },
    theme: 'dark',
    collections: {
      subjects: [{
        id: 'math',
        name: 'Mathematics',
        code: 'MATH',
        instructor: '',
        color: '#3B82F6',
        description: '',
        examDate: '2027-03-01',
        chapters: [{
          id: 'math-1',
          title: 'Algebra',
          order: 1,
          weightageMarks: 10,
          targetDate: '2027-01-01',
          topics: [{
            id: 'topic-1',
            title: 'Linear equations',
            status: 'Studied',
            estimatedMinutes: 30,
            difficulty: 'Core',
            lastUpdated: '2026-12-19',
            notes: '',
            lessonsTotal: 2,
            lessonsCompleted: 1,
          }],
        }],
      }],
      examAttempts: [],
      tasks: [],
      scheduleBlocks: [],
      examCountdowns: [],
      resources: [],
      tutorHistory: [{
        id: 'msg-1',
        role: 'assistant',
        mode: 'concept',
        content: 'A saved explanation.',
        timestamp: '2026-12-19T12:00:00.000Z',
        subjectName: 'Mathematics',
      }],
      activity: [{
        dayKey: '2026-12-19',
        day: 'Sat',
        hours: 2,
        target: 4,
        topicsCompleted: 1,
      }],
    },
  };
}

test('parses a version 3 backup with full tutor and dated activity history', () => {
  const result = parseStudyXBackup(JSON.stringify(currentBackup()));
  assert.equal(result.backup.version, 3);
  assert.equal(result.backup.collections.subjects[0]?.chapters[0]?.topics[0]?.title, 'Linear equations');
  assert.equal(result.backup.collections.tutorHistory.length, 1);
  assert.equal(result.backup.collections.activity[0]?.dayKey, '2026-12-19');
  assert.deepEqual(result.warnings, []);
});

test('rejects malformed and unsupported backups before any persistence layer is called', () => {
  assert.throws(() => parseStudyXBackup('{bad json'), /not valid JSON/);
  assert.throws(() => parseStudyXBackup(JSON.stringify({ ...currentBackup(), version: 999 })), /Unsupported STUDY-X backup version/);

  const malformed = currentBackup();
  malformed.collections.tasks = [{ id: 'task-1', title: 'Missing required fields' }] as unknown as typeof malformed.collections.tasks;
  assert.throws(() => parseStudyXBackup(JSON.stringify(malformed)), /subjectId/);
});

test('rejects duplicate record IDs and unknown backup formats', () => {
  const duplicate = currentBackup();
  duplicate.collections.tutorHistory.push({ ...duplicate.collections.tutorHistory[0] });
  assert.throws(() => parseStudyXBackup(JSON.stringify(duplicate)), /duplicate ID/);
  assert.throws(() => parseStudyXBackup(JSON.stringify({ format: 'OTHER', version: 3 })), /Unsupported STUDY-X backup version/);
});

test('rejects duplicate chapter IDs across different subjects', () => {
  const duplicate = currentBackup();
  const originalSubject = duplicate.collections.subjects[0]!;
  duplicate.collections.subjects.push({
    ...originalSubject,
    id: 'science',
    chapters: originalSubject.chapters.map((chapter) => ({ ...chapter })),
  });
  assert.throws(() => parseStudyXBackup(JSON.stringify(duplicate)), /chapters contains duplicate ID math-1/);
});

test('rejects unsupported fields rather than silently dropping student data', () => {
  const extraRoot = { ...currentBackup(), privateNotes: 'must not disappear' };
  assert.throws(() => parseStudyXBackup(JSON.stringify(extraRoot)), /unsupported field.*privateNotes/i);

  const extraTask = currentBackup();
  extraTask.collections.tasks = [{
    id: 'task-1', title: 'Study', subjectId: 'math', dueDate: '2027-01-01', durationMinutes: 30,
    priority: 'Medium', completed: false, type: 'Revision', customMetadata: 'unsupported',
  }] as unknown as typeof extraTask.collections.tasks;
  assert.throws(() => parseStudyXBackup(JSON.stringify(extraTask)), /unsupported field.*customMetadata/i);
});

test('accepts legacy version 2 but warns about undated activity and bundled static questions', () => {
  const legacy = {
    schemaVersion: 2,
    isSampleData: false,
    theme: 'dark',
    profile: currentBackup().profile,
    subjects: currentBackup().collections.subjects,
    examAttempts: [],
    tasks: [],
    scheduleBlocks: [],
    examCountdowns: [],
    resources: [],
    tutorHistory: currentBackup().collections.tutorHistory,
    weeklyActivity: [{ day: 'Mon', hours: 2, target: 4, topicsCompleted: 1 }],
    questionBank: [{ id: 'bundled-static-question' }],
  };
  const result = parseStudyXBackup(JSON.stringify(legacy));
  assert.equal(result.backup.version, 3);
  assert.equal(result.backup.collections.tutorHistory.length, 1);
  assert.equal(result.backup.collections.activity.length, 0);
  assert.equal(result.warnings.length, 2);
});

test('rejects unsupported fields in legacy weekly activity instead of dropping them', () => {
  const legacy = {
    schemaVersion: 2,
    theme: 'dark',
    profile: currentBackup().profile,
    subjects: [],
    examAttempts: [],
    tasks: [],
    scheduleBlocks: [],
    examCountdowns: [],
    resources: [],
    tutorHistory: [],
    weeklyActivity: [{ day: 'Mon', hours: 2, target: 4, topicsCompleted: 1, privateNote: 'must not disappear' }],
  };
  assert.throws(() => parseStudyXBackup(JSON.stringify(legacy)), /unsupported field.*privateNote/i);
});

test('warns when legacy identity and derived streak fields are intentionally excluded', () => {
  const legacy = {
    schemaVersion: 2,
    theme: 'dark',
    profile: { ...currentBackup().profile, email: 'old@example.test', uid: 'old-user', streakDays: 12 },
    subjects: [], examAttempts: [], tasks: [], scheduleBlocks: [], examCountdowns: [], resources: [],
    tutorHistory: [], weeklyActivity: [], questionBank: [],
  };
  const result = parseStudyXBackup(JSON.stringify(legacy));
  assert.ok(result.warnings.some((warning) => warning.includes('identity and streak fields are not restored')));
});
