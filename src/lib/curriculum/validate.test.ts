import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCurriculumVersion } from './validate';
import { testNode, testTree, testVersion } from './fixtures';

test('accepts a well-formed draft version', () => {
  assert.deepEqual(validateCurriculumVersion(testVersion(), testTree()), { ok: true, errors: [] });
});

test('accepts Devanagari titles', () => {
  const nodes = testTree();
  nodes[1] = { ...nodes[1], title: 'संस्कृत भाषा', titleEnglish: 'Sanskrit language' };
  assert.equal(validateCurriculumVersion(testVersion(), nodes).ok, true);
});

test('rejects duplicate ids, missing parents and wrong nesting', () => {
  const nodes = [
    ...testTree(),
    testNode('t1', 'topic', 'c1', 5),
    testNode('orphan', 'topic', 'nope', 0),
    testNode('bad', 'topic', 's1', 9),
  ];
  const { errors } = validateCurriculumVersion(testVersion(), nodes);
  assert.ok(errors.some((e) => e.includes('duplicate node id "t1"')));
  assert.ok(errors.some((e) => e.includes('missing parent "nope"')));
  assert.ok(errors.some((e) => e.includes('cannot sit under a subject')));
});

test('rejects repeated sibling order and empty titles', () => {
  const nodes = [...testTree(), testNode('t3', 'topic', 'c1', 1, { title: '  ' })];
  const { errors } = validateCurriculumVersion(testVersion(), nodes);
  assert.ok(errors.some((e) => e.includes('repeats order 1')));
  assert.ok(errors.some((e) => e.includes('needs a title')));
});

test('a node from another version is rejected', () => {
  const nodes = [...testTree(), testNode('x', 'subject', null, 4, { versionId: 'other' })];
  assert.ok(validateCurriculumVersion(testVersion(), nodes).errors.some((e) => e.includes('belongs to version "other"')));
});

test('publishing needs an official source and verified nodes', () => {
  const published = testVersion({ status: 'published' });
  assert.equal(validateCurriculumVersion(published, testTree()).ok, true);

  const secondary = testVersion({ status: 'published', source: { ...testVersion().source, kind: 'unverified' } });
  assert.ok(validateCurriculumVersion(secondary, testTree()).errors.some((e) => e.includes('official source')));

  const unverified = testTree();
  unverified[2] = { ...unverified[2], provenance: { sourceKind: 'official', sourceRef: 'p1', verified: false } };
  assert.ok(validateCurriculumVersion(published, unverified).errors.some((e) => e.includes('node "t1" is not verified')));
});

test('retired nodes do not block publishing', () => {
  const nodes = testTree();
  nodes[3] = { ...nodes[3], retired: true, provenance: { sourceKind: 'unverified', sourceRef: '', verified: false } };
  assert.equal(validateCurriculumVersion(testVersion({ status: 'published' }), nodes).ok, true);
});
