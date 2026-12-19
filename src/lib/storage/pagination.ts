export const FIRESTORE_SAFE_BATCH_SIZE = 400;

/**
 * Repeatedly fetches and deletes the first page until the collection is empty.
 * The page callback must return only records owned by the current operation.
 */
export async function deleteAllPages<T>(
  loadPage: (limit: number) => Promise<T[]>,
  deletePage: (page: T[]) => Promise<void>,
  pageSize = FIRESTORE_SAFE_BATCH_SIZE,
): Promise<number> {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 450) {
    throw new Error('Deletion page size must be an integer between 1 and 450.');
  }

  let deleted = 0;
  for (let pageNumber = 0; pageNumber < 100_000; pageNumber += 1) {
    const page = await loadPage(pageSize);
    if (page.length === 0) return deleted;
    if (page.length > pageSize) throw new Error('Deletion query returned more records than requested.');
    await deletePage(page);
    deleted += page.length;
    if (page.length < pageSize) return deleted;
  }
  throw new Error('Deletion stopped after reaching the safety page limit.');
}

export function splitIntoBatches<T>(items: readonly T[], batchSize = FIRESTORE_SAFE_BATCH_SIZE): T[][] {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 450) {
    throw new Error('Batch size must be an integer between 1 and 450.');
  }
  const batches: T[][] = [];
  for (let start = 0; start < items.length; start += batchSize) {
    batches.push(items.slice(start, start + batchSize));
  }
  return batches;
}
