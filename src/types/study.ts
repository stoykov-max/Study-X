export type TopicStatus =
  | 'Mastered'
  | 'Studied'
  | 'Studied partially'
  | 'Not revised'
  | 'Not started';

export const TOPIC_STATUSES: TopicStatus[] = [
  'Mastered',
  'Studied',
  'Studied partially',
  'Not revised',
  'Not started',
];

export type EducationBoard =
  | 'CBSE'
  | 'ICSE'
  | 'IB Diploma'
  | 'IGCSE'
  | 'State Board'
  | 'JEE Main / Advanced'
  | 'NEET UG';

export type QuestionType = 'mcq' | 'short' | 'long';

export type PriorityLevel = 'High' | 'Medium' | 'Low';

export type TutorMode =
  | 'concept'
  | 'step-by-step'
  | 'doubt'
  | 'summary'
  | 'practice';

export type ThemeMode = 'dark' | 'light';

export interface StudentProfile {
  name: string;
  email: string;
  grade: string;
  board: EducationBoard;
  targetExam: string;
  dailyGoalHours: number;
  weeklyGoalHours: number;
  avatarUrl: string;
  streakDays: number;
}

export interface Topic {
  id: string;
  title: string;
  status: TopicStatus;
  estimatedMinutes: number;
  difficulty: 'Core' | 'Moderate' | 'Advanced';
  lastUpdated: string;
  notes: string;
  lessonsTotal: number;
  lessonsCompleted: number;
}

export interface Chapter {
  id: string;
  title: string;
  order: number;
  weightageMarks: number;
  targetDate: string;
  topics: Topic[];
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  instructor: string;
  color: string;
  description: string;
  examDate: string;
  chapters: Chapter[];
}

export interface ExamQuestion {
  id: string;
  subjectId: string;
  chapterTitle: string;
  type: QuestionType;
  prompt: string;
  options?: string[];
  correctOptionIndex?: number;
  modelAnswer: string;
  keyPoints?: string[];
  explanation: string;
  marks: number;
}

export interface ExamConfig {
  id: string;
  title: string;
  subjectIds: string[];
  durationMinutes: number;
  marksPerMcq: number;
  marksPerShort: number;
  marksPerLong: number;
  negativeMarkingEnabled: boolean;
  negativeMarksMcq: number;
  includeTypes: QuestionType[];
  questionCount: number;
}

export interface ExamResponse {
  questionId: string;
  selectedOptionIndex?: number;
  textAnswer?: string;
  markedForReview?: boolean;
  selfAssessedScore?: number;
}

export interface ExamQuestionReview {
  questionId: string;
  prompt: string;
  type: QuestionType;
  subjectId: string;
  chapterTitle: string;
  maxMarks: number;
  awardedMarks: number;
  negativeApplied: number;
  status: 'correct' | 'incorrect' | 'unattempted' | 'pending-review';
  studentAnswerLabel: string;
  correctAnswerLabel: string;
  explanation: string;
}

export interface ExamAttempt {
  id: string;
  examTitle: string;
  subjectIds: string[];
  date: string;
  durationMinutes: number;
  timeSpentSeconds: number;
  totalMarks: number;
  obtainedMarks: number;
  negativeMarksTotal: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  pendingReviewCount: number;
  negativeMarkingEnabled: boolean;
  negativeMarksMcq: number;
  reviews: ExamQuestionReview[];
}

export interface StudyTask {
  id: string;
  title: string;
  subjectId: string;
  chapterTitle?: string;
  dueDate: string;
  durationMinutes: number;
  priority: PriorityLevel;
  completed: boolean;
  type: 'Revision' | 'Practice' | 'Lecture' | 'Mock Test' | 'Reading';
}

export interface ScheduleBlock {
  id: string;
  dayOfWeek: number; // 0 = Mon, 6 = Sun
  startTime: string; // "07:30"
  endTime: string;   // "09:00"
  subjectId: string;
  title: string;
  completed: boolean;
}

export interface ExamCountdown {
  id: string;
  title: string;
  subjectId?: string;
  date: string;
  syllabusNote: string;
}

export interface StudyResource {
  id: string;
  title: string;
  subjectId: string;
  category: 'Formula Sheet' | 'Lecture Notes' | 'Past Paper' | 'Reference Guide' | 'Summary';
  format: 'PDF Guide' | 'Notes' | 'Worksheet' | 'Archive';
  sizeLabel: string;
  updatedAt: string;
  summary: string;
  bookmarked: boolean;
  isCustom?: boolean;
  externalUrl?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  mode: TutorMode;
  content: string;
  timestamp: string;
  subjectName: string;
  chapterTitle?: string;
  model?: string;
}

export interface WeeklyActivityPoint {
  day: string;
  hours: number;
  target: number;
  topicsCompleted: number;
}

export interface StudyStoreData {
  schemaVersion: number;
  isSampleData: boolean;
  theme: ThemeMode;
  profile: StudentProfile;
  subjects: Subject[];
  questionBank: ExamQuestion[];
  examAttempts: ExamAttempt[];
  tasks: StudyTask[];
  scheduleBlocks: ScheduleBlock[];
  examCountdowns: ExamCountdown[];
  resources: StudyResource[];
  tutorHistory: TutorMessage[];
  weeklyActivity: WeeklyActivityPoint[];
}
