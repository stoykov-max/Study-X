import { ALLOWED_PARENT_KINDS, type CurriculumNode, type CurriculumVersion } from './types';

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_TITLE = 200;

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

/**
 * Checks a curriculum version and its nodes before anything is published.
 * Pure function: no database access, so it can be unit-tested and reused by the import script.
 */
export function validateCurriculumVersion(
  version: CurriculumVersion,
  nodes: readonly CurriculumNode[],
): ValidationResult {
  const errors: string[] = [];
  if (!ID_PATTERN.test(version.id)) errors.push(`version id "${version.id}" is not a valid id`);
  if (!version.board.trim()) errors.push('version board is empty');
  if (!/^\d{4}-\d{2}$/.test(version.session)) errors.push(`session "${version.session}" must look like 2026-27`);
  if (!Number.isInteger(version.classLevel) || version.classLevel < 1 || version.classLevel > 12) {
    errors.push(`classLevel ${version.classLevel} must be a whole number from 1 to 12`);
  }
  if (!version.courseName.trim()) errors.push('courseName is empty');
  if (!Number.isInteger(version.versionNumber) || version.versionNumber < 1) errors.push('versionNumber must be 1 or more');
  if (!version.source.title.trim() || !version.source.url.trim()) errors.push('source needs a title and a url');

  const byId = new Map<string, CurriculumNode>();
  for (const node of nodes) {
    if (!ID_PATTERN.test(node.id)) errors.push(`node id "${node.id}" is not a valid id`);
    if (byId.has(node.id)) errors.push(`duplicate node id "${node.id}"`);
    byId.set(node.id, node);
  }

  const siblingOrders = new Map<string, Set<number>>();
  for (const node of nodes) {
    const label = `node "${node.id}"`;
    if (node.versionId !== version.id) errors.push(`${label} belongs to version "${node.versionId}", not "${version.id}"`);
    const title = node.title.trim();
    if (!title || title.length > MAX_TITLE) errors.push(`${label} needs a title of 1-${MAX_TITLE} characters`);
    if (!Number.isInteger(node.order) || node.order < 0) errors.push(`${label} order must be a whole number, 0 or more`);

    const parent = node.parentId === null ? null : byId.get(node.parentId);
    if (node.parentId !== null && !parent) {
      errors.push(`${label} has missing parent "${node.parentId}"`);
    } else if (!ALLOWED_PARENT_KINDS[node.kind].includes(parent ? parent.kind : null)) {
      errors.push(`${label} (${node.kind}) cannot sit under a ${parent ? parent.kind : 'root'}`);
    }

    const siblingKey = node.parentId ?? '__root__';
    const seen = siblingOrders.get(siblingKey) ?? new Set<number>();
    if (seen.has(node.order)) errors.push(`${label} repeats order ${node.order} among its siblings`);
    seen.add(node.order);
    siblingOrders.set(siblingKey, seen);

    if (node.textbookRef && !node.textbookRef.book.trim()) errors.push(`${label} has a textbook reference without a book name`);
    if (node.marks !== undefined && (!Number.isFinite(node.marks) || node.marks < 0)) errors.push(`${label} marks must be 0 or more`);
  }

  if (version.status === 'published') {
    if (version.source.kind !== 'official') errors.push('only a version with an official source can be published');
    if (!nodes.some((n) => n.kind === 'subject' && !n.retired)) errors.push('a published version needs at least one subject');
    for (const node of nodes) {
      if (node.retired) continue;
      if (!node.provenance.verified) errors.push(`node "${node.id}" is not verified yet, so the version cannot be published`);
      if (!node.provenance.sourceRef.trim()) errors.push(`node "${node.id}" has no source reference`);
    }
  }

  return { ok: errors.length === 0, errors };
}
