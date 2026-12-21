import test from 'node:test';
import assert from 'node:assert/strict';
import { importCurriculum, type CurriculumWriter } from './importPlan';
import { CLASS10_SCIENCE_NODES, CLASS10_SCIENCE_VERSION } from './data/cbseClass10Science';

test('the Class 10 Science draft imports as a draft and is never published while unverified', async () => {
  const stored: unknown[] = [];
  const events: string[] = [];
  const writer: CurriculumWriter = {
    ensureDraftVersion: async (v) => { events.push(`draft:${v.status}`); },
    existingNodeIds: async () => [],
    createNodes: async (_id, nodes) => { stored.push(...nodes); },
    countNodes: async () => stored.length,
    publishVersion: async () => { events.push('publish'); },
  };
  const result = await importCurriculum(CLASS10_SCIENCE_VERSION, CLASS10_SCIENCE_NODES, writer, { publish: false });
  assert.equal(result.written, CLASS10_SCIENCE_NODES.length);
  assert.ok(!events.includes('publish'));
  assert.ok(stored.every((n) => !JSON.stringify(n).includes('undefined')));
  await assert.rejects(importCurriculum(CLASS10_SCIENCE_VERSION, CLASS10_SCIENCE_NODES, writer, { publish: true }), /not valid/);
});
