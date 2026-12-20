import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareClaimWithEvidence, computeDemonstratedPerformance, computeSelfReportedProgress, MIN_ASSESSED_QUESTIONS, STATUS_WEIGHT,
} from './progress';
import { testNode, testTree } from './fixtures';
import type { StudentNodeProgress } from './types';

const p = (nodeId: string, status: StudentNodeProgress['status']): StudentNodeProgress => ({ nodeId, curriculumVersionId: 'test-v1', status });

test('subject progress is the average weight of its leaf topics', () => {
  // leaves: t1, t2, c2 (a chapter with no topics counts as a leaf)
  const result = computeSelfReportedProgress('s1', testTree(), [p('t1', 'mastered'), p('t2', 'studied')]);
  assert.equal(result.leafCount, 3);
  assert.equal(result.trackedLeaves, 2);
  assert.equal(result.percent, Math.round(((STATUS_WEIGHT.mastered + STATUS_WEIGHT.studied + 0) / 3) * 100));
  assert.equal(result.counts.not_started, 1);
});

test('retired nodes are ignored and progress for unknown nodes does not count', () => {
  const nodes = [...testTree(), testNode('t9', 'topic', 'c1', 9, { retired: true })];
  const result = computeSelfReportedProgress('c1', nodes, [p('t9', 'mastered'), p('t1', 'completed')]);
  assert.equal(result.leafCount, 2);
  assert.equal(result.trackedLeaves, 1);
  assert.equal(result.percent, Math.round(((STATUS_WEIGHT.completed + 0) / 2) * 100));
});

test('an empty subtree reports 0% instead of dividing by zero', () => {
  assert.equal(computeSelfReportedProgress('missing', testTree(), []).percent, 0);
});

test('demonstrated accuracy needs enough questions and ignores self-report', () => {
  const few = computeDemonstratedPerformance('t1', [{ nodeId: 't1', correct: 2, total: MIN_ASSESSED_QUESTIONS - 1 }]);
  assert.equal(few.accuracy, null);
  const enough = computeDemonstratedPerformance('t1', [
    { nodeId: 't1', correct: 3, total: 5 }, { nodeId: 't1', correct: 4, total: 5 }, { nodeId: 't2', correct: 0, total: 9 },
  ]);
  assert.equal(enough.assessedQuestions, 10);
  assert.equal(enough.accuracy, 0.7);
});

test('accuracy cannot exceed 100% even with bad input', () => {
  const result = computeDemonstratedPerformance('t1', [{ nodeId: 't1', correct: 99, total: 10 }]);
  assert.equal(result.accuracy, 1);
});

test('a mastered claim is only validated by real assessment results', () => {
  const strong = { accuracy: 0.9, assessedQuestions: 20 };
  const weak = { accuracy: 0.4, assessedQuestions: 20 };
  const none = { accuracy: null, assessedQuestions: 2 };
  assert.equal(compareClaimWithEvidence('mastered', strong), 'validated');
  assert.equal(compareClaimWithEvidence('mastered', weak), 'needs_check');
  assert.equal(compareClaimWithEvidence('mastered', none), 'not_enough_evidence');
  assert.equal(compareClaimWithEvidence('studied', weak), 'not_claimed');
  assert.equal(compareClaimWithEvidence(undefined, strong), 'not_claimed');
});
