import type { AssessmentEvidence, CurriculumNode, ProgressStatus, StudentNodeProgress } from './types';

/**
 * How much each self-reported status counts toward progress.
 * These are plain constants so the formula is visible and can be changed in one place.
 */
export const STATUS_WEIGHT: Record<ProgressStatus, number> = {
  not_started: 0,
  studied_partially: 0.25,
  studied: 0.5,
  not_revised: 0.5,
  completed: 0.8,
  mastered: 1,
};

/** Fewest assessed questions before accuracy is treated as meaningful. */
export const MIN_ASSESSED_QUESTIONS = 5;
/** Below this accuracy a "mastered" claim is flagged for checking. */
export const MASTERY_ACCURACY_THRESHOLD = 0.7;

export interface SelfReportedProgress {
  /** 0-100, rounded to a whole number. */
  percent: number;
  leafCount: number;
  /** Leaves the student has marked at all (anything other than missing). */
  trackedLeaves: number;
  counts: Record<ProgressStatus, number>;
}

function leavesUnder(rootId: string, nodes: readonly CurriculumNode[]): CurriculumNode[] {
  const children = new Map<string, CurriculumNode[]>();
  for (const n of nodes) {
    if (n.retired || n.parentId === null) continue;
    children.set(n.parentId, [...(children.get(n.parentId) ?? []), n]);
  }
  const leaves: CurriculumNode[] = [];
  const stack = [rootId];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  while (stack.length) {
    const id = stack.pop() as string;
    const kids = children.get(id) ?? [];
    const node = byId.get(id);
    if (!kids.length && node && !node.retired) leaves.push(node);
    stack.push(...kids.map((k) => k.id));
  }
  return leaves;
}

/**
 * Self-reported progress for one node: the average status weight of its leaf descendants.
 * A leaf with no saved progress counts as "not started", and is reported via trackedLeaves.
 */
export function computeSelfReportedProgress(
  nodeId: string,
  nodes: readonly CurriculumNode[],
  progress: readonly StudentNodeProgress[],
): SelfReportedProgress {
  const byNode = new Map(progress.map((p) => [p.nodeId, p]));
  const counts: Record<ProgressStatus, number> = {
    not_started: 0, studied_partially: 0, studied: 0, not_revised: 0, completed: 0, mastered: 0,
  };
  const leaves = leavesUnder(nodeId, nodes);
  let total = 0;
  let tracked = 0;
  for (const leaf of leaves) {
    const entry = byNode.get(leaf.id);
    if (entry) tracked += 1;
    const status = entry?.status ?? 'not_started';
    counts[status] += 1;
    total += STATUS_WEIGHT[status];
  }
  return {
    percent: leaves.length ? Math.round((total / leaves.length) * 100) : 0,
    leafCount: leaves.length,
    trackedLeaves: tracked,
    counts,
  };
}

export interface DemonstratedPerformance {
  /** 0-1, or null when there are too few assessed questions to say anything. */
  accuracy: number | null;
  assessedQuestions: number;
}

/** Accuracy from real assessments only. Self-reported status never enters this number. */
export function computeDemonstratedPerformance(
  nodeId: string,
  evidence: readonly AssessmentEvidence[],
): DemonstratedPerformance {
  let correct = 0;
  let total = 0;
  for (const e of evidence) {
    if (e.nodeId !== nodeId) continue;
    correct += Math.max(0, Math.min(e.correct, e.total));
    total += Math.max(0, e.total);
  }
  return { accuracy: total >= MIN_ASSESSED_QUESTIONS ? correct / total : null, assessedQuestions: total };
}

export type ValidationState = 'validated' | 'needs_check' | 'not_enough_evidence' | 'not_claimed';

/**
 * Compares what the student says with what assessments show, without merging the two.
 * Only a "mastered" claim is challenged: it needs enough assessed questions at good accuracy.
 */
export function compareClaimWithEvidence(status: ProgressStatus | undefined, performance: DemonstratedPerformance): ValidationState {
  if (status !== 'mastered') return 'not_claimed';
  if (performance.accuracy === null) return 'not_enough_evidence';
  return performance.accuracy >= MASTERY_ACCURACY_THRESHOLD ? 'validated' : 'needs_check';
}
