import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteAllPages, splitIntoBatches } from './pagination';

test('deleteAllPages removes every record across multiple bounded pages', async () => {
  const records = Array.from({ length: 1_050 }, (_, id) => id);
  const deleted: number[] = [];
  const pageSizes: number[] = [];
  const count = await deleteAllPages(
    async (pageSize) => {
      pageSizes.push(pageSize);
      return records.slice(0, pageSize);
    },
    async (page) => {
      deleted.push(...page);
      records.splice(0, page.length);
    },
    400,
  );
  assert.equal(count, 1_050);
  assert.equal(deleted.length, 1_050);
  assert.equal(records.length, 0);
  assert.deepEqual(pageSizes, [400, 400, 400]);
});

test('deleteAllPages propagates a page failure without continuing', async () => {
  let loads = 0;
  await assert.rejects(
    deleteAllPages(
      async () => {
        loads += 1;
        return [1, 2, 3];
      },
      async () => { throw new Error('commit failed'); },
      10,
    ),
    /commit failed/,
  );
  assert.equal(loads, 1);
});

test('splitIntoBatches never exceeds the Firestore operation safety margin', () => {
  const batches = splitIntoBatches(Array.from({ length: 1_001 }, (_, id) => id), 400);
  assert.deepEqual(batches.map((batch) => batch.length), [400, 400, 201]);
  assert.throws(() => splitIntoBatches([1], 500), /between 1 and 450/);
});
