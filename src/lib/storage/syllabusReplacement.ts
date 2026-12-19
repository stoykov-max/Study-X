export interface SyllabusReplacementOperations<TSubject, TChapter> {
  readPreviousSubjects: () => Promise<TSubject[]>;
  readPreviousChapters: () => Promise<TChapter[]>;
  stageReplacement: () => Promise<void>;
  markReplacementStaged?: () => void;
  deletePreviousSubjects: (records: TSubject[]) => Promise<void>;
  deletePreviousChapters: (records: TChapter[]) => Promise<void>;
}

/**
 * Captures only syllabus collections, writes the replacement before cleanup,
 * then deletes only the captured subject and chapter records. Other student
 * collections are intentionally not represented by this operation.
 */
export async function replaceOnlySyllabusCollections<TSubject, TChapter>(
  operations: SyllabusReplacementOperations<TSubject, TChapter>,
): Promise<void> {
  const [previousSubjects, previousChapters] = await Promise.all([
    operations.readPreviousSubjects(),
    operations.readPreviousChapters(),
  ]);
  await operations.stageReplacement();
  operations.markReplacementStaged?.();
  await operations.deletePreviousSubjects(previousSubjects);
  await operations.deletePreviousChapters(previousChapters);
}
