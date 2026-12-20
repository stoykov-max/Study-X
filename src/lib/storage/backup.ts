import type {
  EducationBoard,
  ExamAttempt,
  ExamCountdown,
  ExamQuestionReview,
  ScheduleBlock,
  StudyResource,
  StudyTask,
  Subject,
  ThemeMode,
  Topic,
  TutorMessage,
  WeeklyActivityPoint,
} from '../../types/study';

export const BACKUP_FORMAT = 'STUDY-X';
export const BACKUP_VERSION = 3;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
export const MAX_BACKUP_RECORDS = 10_000;

export interface BackupProfile {
  name: string;
  grade: string;
  board: EducationBoard;
  targetExam: string;
  dailyGoalHours: number;
  weeklyGoalHours: number;
  avatarUrl: string;
}

export interface ActivityBackupRecord extends WeeklyActivityPoint {
  dayKey: string;
}

export interface StudyXBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: string;
  profile: BackupProfile;
  theme: ThemeMode;
  collections: {
    subjects: Subject[];
    examAttempts: ExamAttempt[];
    tasks: StudyTask[];
    scheduleBlocks: ScheduleBlock[];
    examCountdowns: ExamCountdown[];
    resources: StudyResource[];
    tutorHistory: TutorMessage[];
    activity: ActivityBackupRecord[];
  };
}

export interface ParsedStudyXBackup {
  backup: StudyXBackup;
  warnings: string[];
}

const BOARD_VALUES: readonly EducationBoard[] = [
  'CBSE', 'ICSE', 'IB Diploma', 'IGCSE', 'State Board', 'JEE Main / Advanced', 'NEET UG',
];
const TOPIC_STATUS_VALUES = ['Mastered', 'Studied', 'Studied partially', 'Not revised', 'Not started'] as const;
const DIFFICULTY_VALUES = ['Core', 'Moderate', 'Advanced'] as const;
const PRIORITY_VALUES = ['High', 'Medium', 'Low'] as const;
const TASK_TYPE_VALUES = ['Revision', 'Practice', 'Lecture', 'Mock Test', 'Reading'] as const;
const QUESTION_TYPE_VALUES = ['mcq', 'short', 'long'] as const;
const RESOURCE_CATEGORY_VALUES = ['Formula Sheet', 'Lecture Notes', 'Past Paper', 'Reference Guide', 'Summary'] as const;
const RESOURCE_FORMAT_VALUES = ['PDF Guide', 'Notes', 'Worksheet', 'Archive'] as const;
const TUTOR_MODE_VALUES = ['concept', 'step-by-step', 'doubt', 'summary', 'practice'] as const;
const REVIEW_STATUS_VALUES = ['correct', 'incorrect', 'unattempted', 'pending-review'] as const;

function fail(message: string): never {
  throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, label: string, allowed: readonly string[]): void {
  const allowedSet = new Set(allowed);
  const unsupported = Object.keys(value).filter((key) => !allowedSet.has(key));
  if (unsupported.length) {
    fail(`${label} contains unsupported field(s): ${unsupported.join(', ')}. Nothing was imported.`);
  }
}

function requiredRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) fail(`${label} must be an object.`);
  return value;
}

function stringField(value: unknown, label: string, max: number, min = 0): string {
  if (typeof value !== 'string' || value.length < min || value.length > max) {
    fail(`${label} must be a string between ${min} and ${max} characters.`);
  }
  return value;
}

function numberField(value: unknown, label: string, min: number, max: number, integer = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    fail(`${label} must be a number between ${min} and ${max}${integer ? ' (integer)' : ''}.`);
  }
  return value;
}

function boolField(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') fail(`${label} must be true or false.`);
  return value;
}

function enumField<T extends string>(value: unknown, label: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) fail(`${label} has an unsupported value.`);
  return value as T;
}

function arrayField(value: unknown, label: string, max: number): unknown[] {
  if (!Array.isArray(value)) fail(`${label} must be an array.`);
  if (value.length > max) fail(`${label} exceeds the supported limit of ${max} records.`);
  return value;
}

function idField(value: unknown, label: string): string {
  const id = stringField(value, label, 128, 1);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) fail(`${label} contains unsupported characters.`);
  return id;
}

function validateTopic(value: unknown, label: string): Topic {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'title', 'status', 'estimatedMinutes', 'difficulty', 'lastUpdated', 'notes', 'lessonsTotal', 'lessonsCompleted']);
  idField(o.id, `${label}.id`);
  stringField(o.title, `${label}.title`, 160, 1);
  enumField(o.status, `${label}.status`, TOPIC_STATUS_VALUES);
  numberField(o.estimatedMinutes, `${label}.estimatedMinutes`, 1, 100_000, true);
  enumField(o.difficulty, `${label}.difficulty`, DIFFICULTY_VALUES);
  stringField(o.lastUpdated, `${label}.lastUpdated`, 40);
  stringField(o.notes, `${label}.notes`, 4_000);
  numberField(o.lessonsTotal, `${label}.lessonsTotal`, 0, 10_000, true);
  numberField(o.lessonsCompleted, `${label}.lessonsCompleted`, 0, 10_000, true);
  return o as unknown as Topic;
}

function validateSubject(value: unknown, label: string): Subject {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'name', 'code', 'instructor', 'color', 'description', 'examDate', 'chapters']);
  idField(o.id, `${label}.id`);
  stringField(o.name, `${label}.name`, 100, 1);
  stringField(o.code, `${label}.code`, 10, 1);
  stringField(o.instructor, `${label}.instructor`, 120);
  stringField(o.color, `${label}.color`, 7, 7);
  if (!/^#[0-9a-fA-F]{6}$/.test(o.color as string)) fail(`${label}.color is invalid.`);
  stringField(o.description, `${label}.description`, 400);
  stringField(o.examDate, `${label}.examDate`, 32);
  const chapters = arrayField(o.chapters, `${label}.chapters`, 2_000).map((raw, index) => {
    const ch = requiredRecord(raw, `${label}.chapters[${index}]`);
    onlyKeys(ch, `${label}.chapters[${index}]`, ['id', 'title', 'order', 'weightageMarks', 'targetDate', 'topics']);
    idField(ch.id, `${label}.chapters[${index}].id`);
    stringField(ch.title, `${label}.chapters[${index}].title`, 160, 1);
    numberField(ch.order, `${label}.chapters[${index}].order`, 0, 500, true);
    numberField(ch.weightageMarks, `${label}.chapters[${index}].weightageMarks`, 0, 200);
    stringField(ch.targetDate, `${label}.chapters[${index}].targetDate`, 32);
    const topics = arrayField(ch.topics, `${label}.chapters[${index}].topics`, 50)
      .map((topic, topicIndex) => validateTopic(topic, `${label}.chapters[${index}].topics[${topicIndex}]`));
    return { ...ch, topics };
  });
  return { ...o, chapters } as unknown as Subject;
}

function validateReview(value: unknown, label: string): ExamQuestionReview {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['questionId', 'prompt', 'type', 'subjectId', 'chapterTitle', 'maxMarks', 'awardedMarks', 'negativeApplied', 'status', 'studentAnswerLabel', 'correctAnswerLabel', 'explanation']);
  idField(o.questionId, `${label}.questionId`);
  stringField(o.prompt, `${label}.prompt`, 4_000);
  enumField(o.type, `${label}.type`, QUESTION_TYPE_VALUES);
  idField(o.subjectId, `${label}.subjectId`);
  stringField(o.chapterTitle, `${label}.chapterTitle`, 160);
  numberField(o.maxMarks, `${label}.maxMarks`, 0, 1_000);
  numberField(o.awardedMarks, `${label}.awardedMarks`, -500, 1_000);
  numberField(o.negativeApplied, `${label}.negativeApplied`, 0, 500);
  enumField(o.status, `${label}.status`, REVIEW_STATUS_VALUES);
  stringField(o.studentAnswerLabel, `${label}.studentAnswerLabel`, 4_000);
  stringField(o.correctAnswerLabel, `${label}.correctAnswerLabel`, 4_000);
  stringField(o.explanation, `${label}.explanation`, 8_000);
  return o as unknown as ExamQuestionReview;
}

function validateExamAttempt(value: unknown, label: string): ExamAttempt {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'examTitle', 'subjectIds', 'date', 'durationMinutes', 'timeSpentSeconds', 'totalMarks', 'obtainedMarks', 'negativeMarksTotal', 'percentage', 'correctCount', 'incorrectCount', 'unattemptedCount', 'pendingReviewCount', 'negativeMarkingEnabled', 'negativeMarksMcq', 'reviews']);
  idField(o.id, `${label}.id`);
  stringField(o.examTitle, `${label}.examTitle`, 160, 1);
  const subjectIds = arrayField(o.subjectIds, `${label}.subjectIds`, 20)
    .map((id, i) => idField(id, `${label}.subjectIds[${i}]`));
  stringField(o.date, `${label}.date`, 32);
  numberField(o.durationMinutes, `${label}.durationMinutes`, 0, 600);
  numberField(o.timeSpentSeconds, `${label}.timeSpentSeconds`, 0, 40_000);
  numberField(o.totalMarks, `${label}.totalMarks`, 0, 1_000);
  numberField(o.obtainedMarks, `${label}.obtainedMarks`, -500, 1_000);
  numberField(o.negativeMarksTotal, `${label}.negativeMarksTotal`, 0, 500);
  numberField(o.percentage, `${label}.percentage`, 0, 100);
  numberField(o.correctCount, `${label}.correctCount`, 0, 200, true);
  numberField(o.incorrectCount, `${label}.incorrectCount`, 0, 200, true);
  numberField(o.unattemptedCount, `${label}.unattemptedCount`, 0, 200, true);
  numberField(o.pendingReviewCount, `${label}.pendingReviewCount`, 0, 200, true);
  boolField(o.negativeMarkingEnabled, `${label}.negativeMarkingEnabled`);
  numberField(o.negativeMarksMcq, `${label}.negativeMarksMcq`, 0, 20);
  const reviews = arrayField(o.reviews, `${label}.reviews`, 50)
    .map((review, i) => validateReview(review, `${label}.reviews[${i}]`));
  return { ...o, subjectIds, reviews } as unknown as ExamAttempt;
}

function validateTask(value: unknown, label: string): StudyTask {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'title', 'subjectId', 'chapterTitle', 'dueDate', 'durationMinutes', 'priority', 'completed', 'type']);
  idField(o.id, `${label}.id`);
  stringField(o.title, `${label}.title`, 200, 1);
  stringField(o.subjectId, `${label}.subjectId`, 128);
  if (o.chapterTitle !== undefined) stringField(o.chapterTitle, `${label}.chapterTitle`, 160);
  stringField(o.dueDate, `${label}.dueDate`, 32);
  numberField(o.durationMinutes, `${label}.durationMinutes`, 10, 480);
  enumField(o.priority, `${label}.priority`, PRIORITY_VALUES);
  boolField(o.completed, `${label}.completed`);
  enumField(o.type, `${label}.type`, TASK_TYPE_VALUES);
  return o as unknown as StudyTask;
}

function validateScheduleBlock(value: unknown, label: string): ScheduleBlock {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'dayOfWeek', 'startTime', 'endTime', 'subjectId', 'title', 'completed']);
  idField(o.id, `${label}.id`);
  numberField(o.dayOfWeek, `${label}.dayOfWeek`, 0, 6, true);
  stringField(o.startTime, `${label}.startTime`, 10);
  stringField(o.endTime, `${label}.endTime`, 10);
  stringField(o.subjectId, `${label}.subjectId`, 128);
  stringField(o.title, `${label}.title`, 160, 1);
  boolField(o.completed, `${label}.completed`);
  return o as unknown as ScheduleBlock;
}

function validateCountdown(value: unknown, label: string): ExamCountdown {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'title', 'subjectId', 'date', 'syllabusNote']);
  idField(o.id, `${label}.id`);
  stringField(o.title, `${label}.title`, 160, 1);
  if (o.subjectId !== undefined) stringField(o.subjectId, `${label}.subjectId`, 128);
  stringField(o.date, `${label}.date`, 32);
  stringField(o.syllabusNote, `${label}.syllabusNote`, 300);
  return o as unknown as ExamCountdown;
}

function validateResource(value: unknown, label: string): StudyResource {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'title', 'subjectId', 'category', 'format', 'sizeLabel', 'updatedAt', 'summary', 'bookmarked', 'isCustom', 'externalUrl']);
  idField(o.id, `${label}.id`);
  stringField(o.title, `${label}.title`, 180, 1);
  stringField(o.subjectId, `${label}.subjectId`, 128);
  enumField(o.category, `${label}.category`, RESOURCE_CATEGORY_VALUES);
  enumField(o.format, `${label}.format`, RESOURCE_FORMAT_VALUES);
  stringField(o.sizeLabel, `${label}.sizeLabel`, 40);
  stringField(o.updatedAt, `${label}.updatedAt`, 32);
  stringField(o.summary, `${label}.summary`, 600);
  boolField(o.bookmarked, `${label}.bookmarked`);
  if (o.isCustom !== undefined) boolField(o.isCustom, `${label}.isCustom`);
  if (o.externalUrl !== undefined) {
    stringField(o.externalUrl, `${label}.externalUrl`, 500);
    if (o.externalUrl && !/^(https?:\/\/|\/)/.test(o.externalUrl as string)) fail(`${label}.externalUrl must use http(s) or a local path.`);
  }
  return o as unknown as StudyResource;
}

function validateTutorMessage(value: unknown, label: string): TutorMessage {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['id', 'role', 'mode', 'content', 'timestamp', 'subjectName', 'chapterTitle', 'model']);
  idField(o.id, `${label}.id`);
  enumField(o.role, `${label}.role`, ['user', 'assistant', 'error'] as const);
  enumField(o.mode, `${label}.mode`, TUTOR_MODE_VALUES);
  stringField(o.content, `${label}.content`, 12_000, 1);
  stringField(o.timestamp, `${label}.timestamp`, 40);
  stringField(o.subjectName, `${label}.subjectName`, 120);
  if (o.chapterTitle !== undefined) stringField(o.chapterTitle, `${label}.chapterTitle`, 160);
  if (o.model !== undefined) stringField(o.model, `${label}.model`, 80);
  return o as unknown as TutorMessage;
}

function validateActivity(value: unknown, label: string): ActivityBackupRecord {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, ['dayKey', 'day', 'hours', 'target', 'topicsCompleted']);
  stringField(o.dayKey, `${label}.dayKey`, 10, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.dayKey as string)) fail(`${label}.dayKey must use YYYY-MM-DD.`);
  enumField(o.day, `${label}.day`, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const);
  numberField(o.hours, `${label}.hours`, 0, 24);
  numberField(o.target, `${label}.target`, 0, 24);
  numberField(o.topicsCompleted, `${label}.topicsCompleted`, 0, 200, true);
  return o as unknown as ActivityBackupRecord;
}

function validateProfile(value: unknown, label = 'profile', legacy = false): BackupProfile {
  const o = requiredRecord(value, label);
  onlyKeys(o, label, legacy
    ? ['name', 'grade', 'board', 'targetExam', 'dailyGoalHours', 'weeklyGoalHours', 'avatarUrl', 'email', 'streakDays', 'uid']
    : ['name', 'grade', 'board', 'targetExam', 'dailyGoalHours', 'weeklyGoalHours', 'avatarUrl']);
  stringField(o.name, `${label}.name`, 120, 1);
  stringField(o.grade, `${label}.grade`, 60, 1);
  enumField(o.board, `${label}.board`, BOARD_VALUES);
  stringField(o.targetExam, `${label}.targetExam`, 120);
  numberField(o.dailyGoalHours, `${label}.dailyGoalHours`, 0.5, 16);
  numberField(o.weeklyGoalHours, `${label}.weeklyGoalHours`, 0.5, 112);
  stringField(o.avatarUrl, `${label}.avatarUrl`, 500);
  if (o.avatarUrl && !/^(https?:\/\/|\/)/.test(o.avatarUrl as string)) fail(`${label}.avatarUrl must use http(s) or a local path.`);
  return o as unknown as BackupProfile;
}

function validateIdsUnique<T extends { id: string }>(items: T[], label: string): void {
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) fail(`${label} contains duplicate ID ${item.id}.`);
    ids.add(item.id);
  }
}

function countRecords(backup: StudyXBackup): number {
  const { collections } = backup;
  return collections.subjects.length + collections.subjects.reduce((n, s) => n + s.chapters.length + s.chapters.reduce((m, c) => m + c.topics.length, 0), 0)
    + collections.examAttempts.length + collections.tasks.length + collections.scheduleBlocks.length
    + collections.examCountdowns.length + collections.resources.length + collections.tutorHistory.length + collections.activity.length;
}

function normalizeCollections(raw: Record<string, unknown>, label: string, legacy = false): StudyXBackup['collections'] {
  onlyKeys(raw, label, ['subjects', 'examAttempts', 'tasks', 'scheduleBlocks', 'examCountdowns', 'resources', 'tutorHistory', ...(legacy ? [] : ['activity'])]);
  const records: StudyXBackup['collections'] = {
    subjects: arrayField(raw.subjects, `${label}.subjects`, MAX_BACKUP_RECORDS).map((v, i) => validateSubject(v, `${label}.subjects[${i}]`)),
    examAttempts: arrayField(raw.examAttempts, `${label}.examAttempts`, MAX_BACKUP_RECORDS).map((v, i) => validateExamAttempt(v, `${label}.examAttempts[${i}]`)),
    tasks: arrayField(raw.tasks, `${label}.tasks`, MAX_BACKUP_RECORDS).map((v, i) => validateTask(v, `${label}.tasks[${i}]`)),
    scheduleBlocks: arrayField(raw.scheduleBlocks, `${label}.scheduleBlocks`, MAX_BACKUP_RECORDS).map((v, i) => validateScheduleBlock(v, `${label}.scheduleBlocks[${i}]`)),
    examCountdowns: arrayField(raw.examCountdowns, `${label}.examCountdowns`, MAX_BACKUP_RECORDS).map((v, i) => validateCountdown(v, `${label}.examCountdowns[${i}]`)),
    resources: arrayField(raw.resources, `${label}.resources`, MAX_BACKUP_RECORDS).map((v, i) => validateResource(v, `${label}.resources[${i}]`)),
    tutorHistory: arrayField(raw.tutorHistory, `${label}.tutorHistory`, MAX_BACKUP_RECORDS).map((v, i) => validateTutorMessage(v, `${label}.tutorHistory[${i}]`)),
    activity: legacy ? [] : arrayField(raw.activity, `${label}.activity`, MAX_BACKUP_RECORDS).map((v, i) => validateActivity(v, `${label}.activity[${i}]`)),
  };
  validateIdsUnique(records.subjects, `${label}.subjects`);
  validateIdsUnique(records.subjects.flatMap((subject) => subject.chapters), `${label}.chapters`);
  validateIdsUnique(records.examAttempts, `${label}.examAttempts`);
  validateIdsUnique(records.tasks, `${label}.tasks`);
  validateIdsUnique(records.scheduleBlocks, `${label}.scheduleBlocks`);
  validateIdsUnique(records.examCountdowns, `${label}.examCountdowns`);
  validateIdsUnique(records.resources, `${label}.resources`);
  validateIdsUnique(records.tutorHistory, `${label}.tutorHistory`);
  validateIdsUnique(records.activity.map((a) => ({ id: a.dayKey })), `${label}.activity`);
  return records;
}

function validateCurrentBackup(root: Record<string, unknown>): ParsedStudyXBackup {
  onlyKeys(root, 'Backup', ['format', 'version', 'createdAt', 'profile', 'theme', 'collections']);
  if (root.format !== BACKUP_FORMAT || root.version !== BACKUP_VERSION) {
    fail(`Unsupported STUDY-X backup version. This app supports version ${BACKUP_VERSION}.`);
  }
  const profile = validateProfile(root.profile);
  const theme = enumField(root.theme, 'theme', ['dark', 'light'] as const) as ThemeMode;
  const createdAt = stringField(root.createdAt, 'createdAt', 40, 1);
  const rawCollections = requiredRecord(root.collections, 'collections');
  const collections = normalizeCollections(rawCollections, 'collections');
  const backup: StudyXBackup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt, profile, theme, collections };
  if (countRecords(backup) > MAX_BACKUP_RECORDS) fail(`Backup exceeds the supported total of ${MAX_BACKUP_RECORDS} records.`);
  return { backup, warnings: [] };
}

function validateLegacyV2(root: Record<string, unknown>): ParsedStudyXBackup {
  if (root.schemaVersion !== 2) fail('Unsupported STUDY-X backup version. Only legacy version 2 and current version 3 are supported.');
  onlyKeys(root, 'Legacy backup', ['schemaVersion', 'isSampleData', 'theme', 'profile', 'subjects', 'questionBank', 'examAttempts', 'tasks', 'scheduleBlocks', 'examCountdowns', 'resources', 'tutorHistory', 'weeklyActivity']);
  if (root.isSampleData !== undefined) boolField(root.isSampleData, 'legacy backup.isSampleData');
  if (root.questionBank !== undefined) arrayField(root.questionBank, 'legacy backup.questionBank', MAX_BACKUP_RECORDS);
  const legacyProfile = requiredRecord(root.profile, 'legacy backup.profile');
  if (legacyProfile.email !== undefined) stringField(legacyProfile.email, 'legacy backup.profile.email', 254);
  if (legacyProfile.uid !== undefined) stringField(legacyProfile.uid, 'legacy backup.profile.uid', 128);
  if (legacyProfile.streakDays !== undefined) numberField(legacyProfile.streakDays, 'legacy backup.profile.streakDays', 0, 3650, true);
  const profile = validateProfile(legacyProfile, 'legacy backup.profile', true);
  const theme = enumField(root.theme, 'theme', ['dark', 'light'] as const) as ThemeMode;
  const collections = normalizeCollections({
    subjects: root.subjects,
    examAttempts: root.examAttempts,
    tasks: root.tasks,
    scheduleBlocks: root.scheduleBlocks,
    examCountdowns: root.examCountdowns,
    resources: root.resources,
    tutorHistory: root.tutorHistory,
  }, 'legacy backup', true);
  arrayField(root.weeklyActivity, 'legacy backup.weeklyActivity', 30).forEach((raw, i) => {
    const o = requiredRecord(raw, `legacy backup.weeklyActivity[${i}]`);
    onlyKeys(o, `legacy backup.weeklyActivity[${i}]`, ['day', 'hours', 'target', 'topicsCompleted']);
    stringField(o.day, `legacy backup.weeklyActivity[${i}].day`, 12, 1);
    numberField(o.hours, `legacy backup.weeklyActivity[${i}].hours`, 0, 24);
    numberField(o.target, `legacy backup.weeklyActivity[${i}].target`, 0, 24);
    numberField(o.topicsCompleted, `legacy backup.weeklyActivity[${i}].topicsCompleted`, 0, 200, true);
  });
  const backup: StudyXBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    profile,
    theme,
    collections,
  };
  if (countRecords(backup) > MAX_BACKUP_RECORDS) fail(`Backup exceeds the supported total of ${MAX_BACKUP_RECORDS} records.`);
  return {
    backup,
    warnings: [
      'This version 2 backup contains only an undated weekly activity summary. That summary cannot be restored as dated activity. Existing activity records are preserved.',
      ...(root.questionBank !== undefined
        ? ['Version 2 contains a bundled question bank; it is application content and was not imported.']
        : []),
      ...(root.isSampleData === true
        ? ['The legacy sample-data flag is not restored; imported records are added to the currently signed-in account.']
        : []),
      ...(legacyProfile.email !== undefined || legacyProfile.streakDays !== undefined || legacyProfile.uid !== undefined
        ? ['Legacy profile identity and streak fields are not restored: account identity remains tied to the currently signed-in student, and streak is derived from dated activity.']
        : []),
    ],
  };
}

export function parseStudyXBackup(rawJson: string): ParsedStudyXBackup {
  if (typeof rawJson !== 'string') fail('Backup content must be text.');
  if (new TextEncoder().encode(rawJson).byteLength > MAX_BACKUP_BYTES) fail(`Backup exceeds the ${MAX_BACKUP_BYTES / (1024 * 1024)} MB size limit.`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    fail('Backup is not valid JSON. No account data was changed.');
  }
  const root = requiredRecord(parsed, 'Backup');
  if (root.format === BACKUP_FORMAT && root.version === BACKUP_VERSION) return validateCurrentBackup(root);
  if (root.schemaVersion === 2) return validateLegacyV2(root);
  fail(`Unsupported STUDY-X backup version. This app supports legacy version 2 and current version ${BACKUP_VERSION}.`);
}

export function createStudyXBackup(input: Omit<StudyXBackup, 'format' | 'version' | 'createdAt'>): StudyXBackup {
  const backup: StudyXBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    ...input,
  };
  if (countRecords(backup) > MAX_BACKUP_RECORDS) fail(`Account data exceeds the export limit of ${MAX_BACKUP_RECORDS} records.`);
  return backup;
}
