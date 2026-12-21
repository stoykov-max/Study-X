import type { CurriculumNode } from './types';

export interface ChapterReview {
  id: string;
  title: string;
  unitTitle: string;
  sourceKind: CurriculumNode['provenance']['sourceKind'];
  topicCount: number;
  verifiedTopicCount: number;
  /** The chapter and every one of its topics have been checked. */
  verified: boolean;
  assessedInAnnualExam: boolean;
  reviewNote?: string;
  topics: { id: string; title: string; verified: boolean; assessedInAnnualExam: boolean }[];
}

export interface ReviewSummary {
  chapters: ChapterReview[];
  /** Subject and unit nodes, which are checked together in one step. */
  structureNodeIds: string[];
  structureVerified: boolean;
  totalNodes: number;
  verifiedNodes: number;
  allVerified: boolean;
  openNotes: number;
}

const byOrder = (a: CurriculumNode, b: CurriculumNode) => a.order - b.order;

/** Summarises review progress for the admin page. Retired nodes are ignored. */
export function summarizeReview(allNodes: readonly CurriculumNode[]): ReviewSummary {
  const nodes = allNodes.filter((n) => !n.retired);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const structure = nodes.filter((n) => n.kind === 'subject' || n.kind === 'unit');
  const chapters = nodes
    .filter((n) => n.kind === 'chapter')
    .sort((a, b) => {
      const unitA = byId.get(a.parentId ?? '')?.order ?? 0;
      const unitB = byId.get(b.parentId ?? '')?.order ?? 0;
      return unitA - unitB || byOrder(a, b);
    })
    .map<ChapterReview>((chapter) => {
      const topics = nodes.filter((n) => n.kind === 'topic' && n.parentId === chapter.id).sort(byOrder);
      const verifiedTopics = topics.filter((t) => t.provenance.verified).length;
      return {
        id: chapter.id,
        title: chapter.title,
        unitTitle: byId.get(chapter.parentId ?? '')?.title ?? '',
        sourceKind: chapter.provenance.sourceKind,
        topicCount: topics.length,
        verifiedTopicCount: verifiedTopics,
        verified: chapter.provenance.verified && verifiedTopics === topics.length,
        assessedInAnnualExam: chapter.assessedInAnnualExam !== false,
        reviewNote: chapter.reviewNote,
        topics: topics.map((t) => ({
          id: t.id, title: t.title, verified: t.provenance.verified, assessedInAnnualExam: t.assessedInAnnualExam !== false,
        })),
      };
    });
  const verifiedNodes = nodes.filter((n) => n.provenance.verified).length;
  return {
    chapters,
    structureNodeIds: structure.map((n) => n.id),
    structureVerified: structure.every((n) => n.provenance.verified),
    totalNodes: nodes.length,
    verifiedNodes,
    allVerified: verifiedNodes === nodes.length,
    openNotes: chapters.filter((c) => c.reviewNote && !c.verified).length,
  };
}

/** Ids to mark verified when the owner confirms one chapter: the chapter and all its topics. */
export function nodeIdsForChapter(allNodes: readonly CurriculumNode[], chapterId: string): string[] {
  return allNodes
    .filter((n) => !n.retired && (n.id === chapterId || (n.kind === 'topic' && n.parentId === chapterId)))
    .map((n) => n.id);
}
