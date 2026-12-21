import test from 'node:test';
import assert from 'node:assert/strict';
import { importCurriculum, IMPORT_BATCH_SIZE, type CurriculumWriter } from './importPlan';
import { testNode, testTree, testVersion } from './fixtures';
import type { CurriculumNode } from './types';

function fakeWriter(initial: string[] = [], failOnBatch?: number) {
  const stored = new Set(initial);
  const events: string[] = [];
  let batches = 0;
  const writer: CurriculumWriter = {
    ensureDraftVersion: async (v, n) => { events.push(`draft:${v.id}:${n}`); },
    existingNodeIds: async () => [...stored],
    createNodes: async (_id, nodes) => {
      batches += 1;
      if (failOnBatch === batches) throw new Error('network down');
      for (const n of nodes) {
        assert.ok(!stored.has(n.id), `tried to rewrite existing node ${n.id}`);
        stored.add(n.id);
      }
      events.push(`nodes:${nodes.length}`);
    },
    countNodes: async () => stored.size,
    publishVersion: async (id) => { events.push(`publish:${id}`); },
  };
  return { writer, events, stored };
}

test('stores the draft, then the nodes, then publishes after the count matches', async () => {
  const { writer, events } = fakeWriter();
  const result = await importCurriculum(testVersion(), testTree(), writer, { publish: true });
  assert.deepEqual(events, ['draft:test-v1:5', 'nodes:5', 'publish:test-v1']);
  assert.deepEqual(result, { written: 5, skippedExisting: 0, published: true });
});

test('an invalid or unverified curriculum is rejected before anything is written', async () => {
  const { writer, events } = fakeWriter();
  const unverified: CurriculumNode[] = testTree().map((n) => ({ ...n, provenance: { ...n.provenance, verified: false } }));
  await assert.rejects(importCurriculum(testVersion(), unverified, writer, { publish: true }), /not valid/);
  assert.equal(events.length, 0);
  // The same data can still be saved as a draft for review.
  await importCurriculum(testVersion(), unverified, writer, { publish: false });
  assert.ok(events.includes('nodes:5'));
  assert.ok(!events.some((e) => e.startsWith('publish')));
});

test('a retry after a partial failure only writes the missing nodes', async () => {
  const many: CurriculumNode[] = [testNode('s1', 'subject', null, 0)];
  for (let i = 0; i < IMPORT_BATCH_SIZE + 50; i += 1) many.push(testNode(`c${i}`, 'chapter', 's1', i));
  const first = fakeWriter([], 2);
  await assert.rejects(importCurriculum(testVersion(), many, first.writer, { publish: true }), /network down/);
  assert.ok(!first.events.some((e) => e.startsWith('publish')));

  const retry = fakeWriter([...first.stored]);
  const result = await importCurriculum(testVersion(), many, retry.writer, { publish: true });
  assert.equal(result.written, many.length - first.stored.size);
  assert.equal(result.published, true);
});

test('a count mismatch leaves the version as a draft', async () => {
  const { writer, events } = fakeWriter();
  const lying: CurriculumWriter = { ...writer, countNodes: async () => 3 };
  await assert.rejects(importCurriculum(testVersion(), testTree(), lying, { publish: true }), /left as a draft/);
  assert.ok(!events.some((e) => e.startsWith('publish')));
});

test('undefined fields are removed before storing', async () => {
  const captured: CurriculumNode[] = [];
  const { writer } = fakeWriter();
  const spy: CurriculumWriter = { ...writer, createNodes: async (_id, nodes) => { captured.push(...nodes); } , countNodes: async () => 5 };
  const nodes = testTree().map((n) => ({ ...n, titleEnglish: undefined }));
  await importCurriculum(testVersion(), nodes, spy, { publish: false });
  assert.ok(captured.every((n) => !('titleEnglish' in n)));
});
