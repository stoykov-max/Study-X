import type { CurriculumNode } from './types';

export interface IdMapping {
  fromId: string;
  toId: string;
}

export interface CurriculumDiff {
  /** Present in both versions with the same id. */
  unchanged: string[];
  /** Same id, but the title or parent changed. */
  changed: string[];
  /** Only in the new version. */
  added: string[];
  /** Old node replaced by a different id through an explicit mapping. */
  remapped: IdMapping[];
  /** Only in the old version and not mapped: kept as retired, never deleted. */
  retired: string[];
}

/** Compares two curriculum versions. Same id means same concept; renames need an explicit mapping. */
export function diffCurriculum(
  oldNodes: readonly CurriculumNode[],
  newNodes: readonly CurriculumNode[],
  mappings: readonly IdMapping[] = [],
): CurriculumDiff {
  const oldById = new Map(oldNodes.map((n) => [n.id, n]));
  const newById = new Map(newNodes.map((n) => [n.id, n]));
  const mapped = new Map<string, string>();
  for (const m of mappings) {
    if (!oldById.has(m.fromId)) throw new Error(`mapping source "${m.fromId}" is not in the old version`);
    if (!newById.has(m.toId)) throw new Error(`mapping target "${m.toId}" is not in the new version`);
    if (oldById.has(m.toId) && m.toId !== m.fromId) throw new Error(`mapping target "${m.toId}" already exists in the old version`);
    if (mapped.has(m.fromId)) throw new Error(`"${m.fromId}" is mapped twice`);
    mapped.set(m.fromId, m.toId);
  }

  const diff: CurriculumDiff = { unchanged: [], changed: [], added: [], remapped: [], retired: [] };
  const claimedNew = new Set<string>();
  for (const [id, oldNode] of oldById) {
    const newNode = newById.get(id);
    if (newNode) {
      claimedNew.add(id);
      (oldNode.title === newNode.title && oldNode.parentId === newNode.parentId ? diff.unchanged : diff.changed).push(id);
    } else if (mapped.has(id)) {
      const toId = mapped.get(id) as string;
      claimedNew.add(toId);
      diff.remapped.push({ fromId: id, toId });
    } else {
      diff.retired.push(id);
    }
  }
  for (const id of newById.keys()) if (!claimedNew.has(id)) diff.added.push(id);
  return diff;
}

export interface ProgressCarryOver {
  /** Progress that stays attached to the same node id. */
  keep: string[];
  /** Progress that moves to a new id because the concept was renamed. */
  remap: IdMapping[];
  /** Progress on nodes that no longer exist in the new version: kept and flagged, never deleted. */
  retainAsRetired: string[];
}

/**
 * Decides what happens to a student's existing progress when a new version is published.
 * Every progress id lands in exactly one bucket, and no bucket deletes anything.
 */
export function planProgressCarryOver(progressNodeIds: readonly string[], diff: CurriculumDiff): ProgressCarryOver {
  const remapByFrom = new Map(diff.remapped.map((m) => [m.fromId, m]));
  const plan: ProgressCarryOver = { keep: [], remap: [], retainAsRetired: [] };
  for (const id of new Set(progressNodeIds)) {
    const remap = remapByFrom.get(id);
    if (remap) plan.remap.push(remap);
    else if (diff.retired.includes(id)) plan.retainAsRetired.push(id);
    else plan.keep.push(id);
  }
  return plan;
}
