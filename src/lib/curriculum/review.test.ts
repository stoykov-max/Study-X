import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeIdsForChapter, summarizeReview } from './review';
import { testNode, testTree } from './fixtures';
import { CLASS10_SCIENCE_NODES } from './data/cbseClass10Science';
import type { CurriculumNode } from './types';

const verify = (nodes: CurriculumNode[], ids: string[]) =>
  nodes.map((n) => (ids.includes(n.id) ? { ...n, provenance: { ...n.provenance, verified: true } } : n));

test('chapters report their topics and verification state', () => {
  const nodes = testTree().map((n) => ({ ...n, provenance: { ...n.provenance, verified: false } }));
  const summary = summarizeReview(nodes);
  assert.equal(summary.chapters.length, 2);
  assert.equal(summary.chapters[0].topicCount, 2);
  assert.equal(summary.allVerified, false);

  const partial = verify(nodes, ['c1', 't1']);
  assert.equal(summarizeReview(partial).chapters[0].verified, false, 'a chapter with an unchecked topic is not verified');
  const done = verify(nodes, nodeIdsForChapter(nodes, 'c1'));
  assert.equal(summarizeReview(done).chapters[0].verified, true);
});

test('retired nodes are ignored and structure nodes are tracked separately', () => {
  const nodes = [...testTree(), testNode('old', 'topic', 'c1', 9, { retired: true, provenance: { sourceKind: 'unverified', sourceRef: '', verified: false } })];
  const summary = summarizeReview(nodes);
  assert.equal(summary.totalNodes, 5);
  assert.deepEqual(summary.structureNodeIds, ['s1']);
});

test('nodeIdsForChapter returns the chapter and only its own topics', () => {
  assert.deepEqual(nodeIdsForChapter(testTree(), 'c1').sort(), ['c1', 't1', 't2']);
  assert.deepEqual(nodeIdsForChapter(testTree(), 'c2'), ['c2']);
});

test('the Class 10 Science draft starts fully unverified with 15 chapters in unit order', () => {
  const summary = summarizeReview(CLASS10_SCIENCE_NODES);
  assert.equal(summary.chapters.length, 15);
  assert.equal(summary.verifiedNodes, 0);
  assert.equal(summary.allVerified, false);
  assert.equal(summary.chapters[0].title, 'Chemical Reactions and Equations');
  assert.equal(summary.chapters.at(-1)?.title, 'Our Environment');
  const done = verify([...CLASS10_SCIENCE_NODES], CLASS10_SCIENCE_NODES.map((n) => n.id));
  assert.equal(summarizeReview(done).allVerified, true);
});
