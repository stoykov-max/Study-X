import type { CurriculumNode, CurriculumVersion, NodeKind } from './types';

export const testVersion = (over: Partial<CurriculumVersion> = {}): CurriculumVersion => ({
  id: 'test-v1', board: 'TEST', session: '2026-27', classLevel: 10, courseName: 'Test Course',
  versionNumber: 1, status: 'draft',
  source: { title: 'Test source', url: 'https://example.test/source', retrievedAt: '2026-12-20', kind: 'official' },
  ...over,
});

export const testNode = (
  id: string, kind: NodeKind, parentId: string | null, order: number, over: Partial<CurriculumNode> = {},
): CurriculumNode => ({
  id, versionId: 'test-v1', kind, parentId, order, title: `Title ${id}`, learningObjectives: [],
  provenance: { sourceKind: 'official', sourceRef: 'test ref', verified: true }, retired: false, ...over,
});

/** subject > chapter c1 > topics t1, t2 ; chapter c2 (no topics) */
export const testTree = (): CurriculumNode[] => [
  testNode('s1', 'subject', null, 0),
  testNode('c1', 'chapter', 's1', 0),
  testNode('t1', 'topic', 'c1', 0),
  testNode('t2', 'topic', 'c1', 1),
  testNode('c2', 'chapter', 's1', 1),
];
