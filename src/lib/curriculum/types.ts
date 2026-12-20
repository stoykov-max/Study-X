/**
 * Phase 1 curriculum data model.
 *
 * Shared, read-only curriculum lives in `curriculumVersions/{versionId}` and its `nodes`
 * subcollection. A student's own progress lives in `users/{uid}/curriculumProgress/{nodeId}`
 * and is keyed by the STABLE node id, so publishing a new curriculum version can never
 * remove or overwrite it.
 */

export type NodeKind = 'subject' | 'unit' | 'chapter' | 'topic' | 'subtopic';

/** Which parent kinds are allowed for each node kind. `null` means a root (no parent). */
export const ALLOWED_PARENT_KINDS: Record<NodeKind, ReadonlyArray<NodeKind | null>> = {
  subject: [null],
  unit: ['subject'],
  chapter: ['subject', 'unit'],
  topic: ['chapter'],
  subtopic: ['topic'],
};

export type VersionStatus = 'draft' | 'published' | 'retired';
export type SourceKind = 'official' | 'owner-entered' | 'unverified';

export interface CurriculumSource {
  /** Title of the source document, exactly as published. */
  title: string;
  /** Where it was obtained. Official versions must point at the board's own publication. */
  url: string;
  /** ISO date the document was retrieved. */
  retrievedAt: string;
  kind: SourceKind;
}

export interface CurriculumVersion {
  id: string;
  board: string;
  /** e.g. "2026-27" */
  session: string;
  classLevel: number;
  /** Human name of the course, e.g. "Science" or "Mathematics (Standard)". */
  courseName: string;
  /** Official course code when known. Never guessed; leave undefined if unverified. */
  courseCode?: string;
  versionNumber: number;
  status: VersionStatus;
  source: CurriculumSource;
}

export interface NcertReference {
  book: string;
  part?: string;
  chapterNumber?: number;
}

export interface NodeProvenance {
  sourceKind: SourceKind;
  /** Where in the source this node comes from (page, unit heading, ...). */
  sourceRef: string;
  /** True only after the owner/reviewer has checked it against the source. */
  verified: boolean;
}

export interface CurriculumNode {
  /** Stable across versions. Never reused for a different concept. */
  id: string;
  versionId: string;
  kind: NodeKind;
  parentId: string | null;
  order: number;
  /** Title in its original script (Devanagari for Hindi/Marathi/Sanskrit is fine). */
  title: string;
  titleEnglish?: string;
  learningObjectives: string[];
  /** Prescribed textbook reference (NCERT, or a state textbook for Marathi). */
  textbookRef?: NcertReference;
  marks?: number;
  provenance: NodeProvenance;
  /** Retired nodes stay in the data; they are never deleted. */
  retired: boolean;
  /**
   * False for topics the board lists in the syllabus but does not assess in the annual exam
   * (formative only). Treated as true when missing.
   */
  assessedInAnnualExam?: boolean;
  /** Open question for the reviewer (for example, a conflict inside the source document). */
  reviewNote?: string;
}

export type ProgressStatus =
  | 'not_started'
  | 'studied_partially'
  | 'studied'
  | 'not_revised'
  | 'completed'
  | 'mastered';

export const PROGRESS_STATUSES: readonly ProgressStatus[] = [
  'not_started', 'studied_partially', 'studied', 'not_revised', 'completed', 'mastered',
];

/** The student's own claim about a node. Never treated as demonstrated performance. */
export interface StudentNodeProgress {
  nodeId: string;
  curriculumVersionId: string;
  status: ProgressStatus;
  /** 1-5 self-rated confidence. */
  confidence?: number;
  revisionCount?: number;
}

/** Results from real assessments (exam attempts), tracked separately from self-report. */
export interface AssessmentEvidence {
  nodeId: string;
  correct: number;
  total: number;
}
