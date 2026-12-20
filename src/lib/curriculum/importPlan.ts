import { validateCurriculumVersion } from './validate';
import type { CurriculumNode, CurriculumVersion } from './types';

/** Firestore allows 500 writes per batch; stay well below it. */
export const IMPORT_BATCH_SIZE = 400;

/**
 * What the importer is allowed to do. There is deliberately no delete operation:
 * curriculum nodes are append-only, and mistakes are fixed by publishing a new version.
 */
export interface CurriculumWriter {
  /** Create the version document as a draft, or leave an existing draft in place. */
  ensureDraftVersion(version: CurriculumVersion, nodeCount: number): Promise<void>;
  /** Ids of nodes already stored under this version (lets a failed import be retried safely). */
  existingNodeIds(versionId: string): Promise<string[]>;
  /** Create these nodes. Must only be called with ids that do not exist yet. */
  createNodes(versionId: string, nodes: CurriculumNode[]): Promise<void>;
  /** How many nodes are stored under this version right now. */
  countNodes(versionId: string): Promise<number>;
  /** Move a draft version to published. */
  publishVersion(versionId: string): Promise<void>;
}

export interface ImportResult {
  written: number;
  skippedExisting: number;
  published: boolean;
}

/** Removes undefined fields, which Firestore rejects. */
export function toStoredNode(node: CurriculumNode): CurriculumNode {
  return JSON.parse(JSON.stringify(node)) as CurriculumNode;
}

/**
 * Imports a curriculum version in a safe order:
 * 1. validate everything before touching the database;
 * 2. store the version as a draft (invisible to students);
 * 3. store only the nodes that are missing;
 * 4. confirm the stored node count matches, and only then publish (if requested).
 * Safe to run again after a partial failure.
 */
export async function importCurriculum(
  version: CurriculumVersion,
  nodes: readonly CurriculumNode[],
  writer: CurriculumWriter,
  options: { publish: boolean },
): Promise<ImportResult> {
  const checked = validateCurriculumVersion(
    { ...version, status: options.publish ? 'published' : 'draft' },
    nodes,
  );
  if (!checked.ok) throw new Error(`Curriculum is not valid:\n- ${checked.errors.join('\n- ')}`);

  await writer.ensureDraftVersion({ ...version, status: 'draft' }, nodes.length);

  const existing = new Set(await writer.existingNodeIds(version.id));
  const missing = nodes.filter((n) => !existing.has(n.id)).map(toStoredNode);
  for (let i = 0; i < missing.length; i += IMPORT_BATCH_SIZE) {
    await writer.createNodes(version.id, missing.slice(i, i + IMPORT_BATCH_SIZE));
  }

  const stored = await writer.countNodes(version.id);
  if (stored !== nodes.length) {
    throw new Error(`Stored ${stored} nodes but expected ${nodes.length}; the version was left as a draft.`);
  }
  if (options.publish) await writer.publishVersion(version.id);
  return { written: missing.length, skippedExisting: nodes.length - missing.length, published: options.publish };
}
