import test from 'node:test';
import assert from 'node:assert/strict';
import { diffCurriculum, planProgressCarryOver } from './versionDiff';
import { testNode, testTree } from './fixtures';

test('detects unchanged, changed, added and retired nodes', () => {
  const oldNodes = testTree();
  const newNodes = [
    oldNodes[0],
    { ...oldNodes[1], title: 'Renamed chapter' },
    oldNodes[2],
    testNode('t3', 'topic', 'c1', 2),
    oldNodes[4],
  ];
  const diff = diffCurriculum(oldNodes, newNodes);
  assert.deepEqual(diff.unchanged.sort(), ['c2', 's1', 't1']);
  assert.deepEqual(diff.changed, ['c1']);
  assert.deepEqual(diff.added, ['t3']);
  assert.deepEqual(diff.retired, ['t2']);
});

test('explicit mapping connects a renamed id and does not retire it', () => {
  const oldNodes = testTree();
  const newNodes = [oldNodes[0], oldNodes[1], oldNodes[2], testNode('t2-new', 'topic', 'c1', 1), oldNodes[4]];
  const diff = diffCurriculum(oldNodes, newNodes, [{ fromId: 't2', toId: 't2-new' }]);
  assert.deepEqual(diff.remapped, [{ fromId: 't2', toId: 't2-new' }]);
  assert.deepEqual(diff.retired, []);
  assert.deepEqual(diff.added, []);
});

test('invalid mappings are rejected', () => {
  const oldNodes = testTree();
  assert.throws(() => diffCurriculum(oldNodes, oldNodes, [{ fromId: 'ghost', toId: 't1' }]), /not in the old version/);
  assert.throws(() => diffCurriculum(oldNodes, oldNodes, [{ fromId: 't1', toId: 'ghost' }]), /not in the new version/);
});

test('every progress id is kept, remapped or retained, and none is deleted', () => {
  const oldNodes = testTree();
  const newNodes = [oldNodes[0], oldNodes[1], oldNodes[2], testNode('t2-new', 'topic', 'c1', 1)];
  const diff = diffCurriculum(oldNodes, newNodes, [{ fromId: 't2', toId: 't2-new' }]);
  const plan = planProgressCarryOver(['t1', 't2', 'c2', 'unknown-old'], diff);
  assert.deepEqual(plan.keep.sort(), ['t1', 'unknown-old']);
  assert.deepEqual(plan.remap, [{ fromId: 't2', toId: 't2-new' }]);
  assert.deepEqual(plan.retainAsRetired, ['c2']);
  const all = [...plan.keep, ...plan.remap.map((m) => m.fromId), ...plan.retainAsRetired].sort();
  assert.deepEqual(all, ['c2', 't1', 't2', 'unknown-old']);
});
