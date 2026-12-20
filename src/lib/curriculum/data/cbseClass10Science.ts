import type { CurriculumNode, CurriculumVersion } from '../types';

/**
 * CBSE Class X Science (086), session 2026-27. DRAFT: nothing here is verified yet.
 *
 * Units, marks and topic wording come from the official CBSE document
 * "Science, Subject Code 086, Class X (2026-27)" (Science_SecP1_2026-27.pdf), read on 2026-12-20.
 * That document lists units and topics, not chapter titles. The 13 chapter titles below were
 * supplied by the owner from the school textbook and must be checked against it before publishing.
 */

export const CLASS10_SCIENCE_VERSION: CurriculumVersion = {
  id: 'cbse-2026-27-x-science-v1',
  board: 'CBSE',
  session: '2026-27',
  classLevel: 10,
  courseName: 'Science',
  courseCode: '086',
  versionNumber: 1,
  status: 'draft',
  source: {
    title: 'Science, Subject Code 086, Class X (2026-27) - CBSE Curriculum',
    url: 'https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart1/Science_SecP1_2026-27.pdf',
    retrievedAt: '2026-12-20',
    kind: 'official',
  },
};

const VERSION_ID = CLASS10_SCIENCE_VERSION.id;
const TEXTBOOK = { book: 'Science textbook for Class X (NCERT)' } as const;
const OWNER_REF = 'Chapter title supplied by the owner from the school textbook, 2026-12-20';
const NOT_IN_OWNER_LIST = 'Official CBSE topic, but not in the owner\'s school chapter list.';

interface ChapterSpec {
  slug: string;
  title: string;
  topics: string[];
  /** Where the title comes from. */
  origin: 'owner' | 'official';
  assessed?: boolean;
  note?: string;
}
interface UnitSpec {
  slug: string;
  title: string;
  marks: number;
  chapters: ChapterSpec[];
}

const UNITS: UnitSpec[] = [
  {
    slug: 'u1', title: 'Chemical Substances - Nature and Behaviour', marks: 25,
    chapters: [
      { slug: 'ch01', origin: 'owner', title: 'Chemical Reactions and Equations', topics: [
        'Chemical reactions and chemical equations', 'Balanced chemical equations',
        'Types of reactions: combination, decomposition, displacement, double displacement, precipitation',
        'Endothermic and exothermic reactions', 'Oxidation and reduction'] },
      { slug: 'ch02', origin: 'owner', title: 'Acids, Bases and Salts', topics: [
        'Acids and bases: definitions in terms of H+ and OH- ions', 'Identifying acids and bases with indicators',
        'Chemical properties, examples and uses', 'Neutralisation', 'The pH scale and its importance in everyday life',
        'Sodium hydroxide, bleaching powder, baking soda, washing soda and plaster of Paris: preparation and uses'],
        note: 'The source text marks several Unit I topics as formative-only in one place, but its closing note names only Periodic Classification. Treated as assessed; confirm with your teacher.' },
      { slug: 'ch03', origin: 'owner', title: 'Metals and Non-Metals', topics: [
        'Properties of metals and non-metals', 'Reactivity series', 'Formation and properties of ionic compounds',
        'Basic metallurgical processes', 'Corrosion and its prevention'],
        note: 'Same formative-only ambiguity as Acids, Bases and Salts.' },
      { slug: 'ch04', origin: 'owner', title: 'Carbon and Its Compounds', topics: [
        'Covalent bonds: formation and properties of covalent compounds', 'Versatile nature of carbon',
        'Hydrocarbons: saturated and unsaturated, homologous series', 'Nomenclature of carbon compounds with functional groups',
        'Chemical properties: combustion, oxidation, addition and substitution', 'Ethanol and ethanoic acid: properties and uses',
        'Soaps and detergents'],
        note: 'Same formative-only ambiguity as Acids, Bases and Salts.' },
      { slug: 'ch05', origin: 'official', title: 'Periodic Classification of Elements', assessed: false, note: NOT_IN_OWNER_LIST, topics: [
        'Dobereiner\'s triads', 'Newlands\' law of octaves', 'Mendeleev\'s periodic table', 'Modern periodic table',
        'Metallic and non-metallic properties'] },
    ],
  },
  {
    slug: 'u2', title: 'World of Living', marks: 25,
    chapters: [
      { slug: 'ch06', origin: 'owner', title: 'Life Processes', topics: [
        'Concept of a living being', 'Nutrition in plants and animals', 'Respiration', 'Transport', 'Excretion'] },
      { slug: 'ch07', origin: 'owner', title: 'Control and Coordination', topics: [
        'Tropic movements in plants', 'Plant hormones: introduction', 'Nervous system in animals',
        'Voluntary, involuntary and reflex action', 'Chemical coordination: animal hormones'] },
      { slug: 'ch08', origin: 'owner', title: 'How Do Organisms Reproduce?', topics: [
        'Asexual and sexual reproduction in animals and plants', 'Reproductive health and methods of family planning',
        'Safe sex and HIV/AIDS', 'Child bearing and women\'s health'] },
      { slug: 'ch09', origin: 'owner', title: 'Heredity', assessed: false, topics: [
        'Heredity and Mendel\'s contribution', 'Laws for inheritance of traits', 'Sex determination'] },
      { slug: 'ch10', origin: 'official', title: 'Evolution', assessed: false, note: NOT_IN_OWNER_LIST, topics: [
        'Acquired and inherited traits', 'Speciation', 'Evolution and classification', 'Tracing evolutionary relationships',
        'Fossils', 'Evolution by stages', 'Human evolution'] },
    ],
  },
  {
    slug: 'u3', title: 'Natural Phenomena', marks: 12,
    chapters: [
      { slug: 'ch11', origin: 'owner', title: 'Light - Reflection and Refraction', topics: [
        'Reflection of light by curved surfaces', 'Images formed by spherical mirrors, mirror formula and magnification',
        'Refraction of light: laws and refractive index', 'Refraction by spherical lenses, lens formula, magnification and power'] },
      { slug: 'ch12', origin: 'owner', title: 'The Human Eye and the Colourful World', topics: [
        'Functioning of the lens in the human eye', 'Defects of vision and their correction',
        'Applications of spherical mirrors and lenses', 'Refraction through a prism and dispersion of light',
        'Scattering of light and its applications in daily life'] },
    ],
  },
  {
    slug: 'u4', title: 'Effects of Current', marks: 13,
    chapters: [
      { slug: 'ch13', origin: 'owner', title: 'Electricity', topics: [
        'Electric current and potential difference', 'Ohm\'s law', 'Resistance, resistivity and what affects resistance',
        'Series and parallel combinations of resistors', 'Heating effect of electric current',
        'Electric power and the relation between P, V, I and R'] },
      { slug: 'ch14', origin: 'owner', title: 'Magnetic Effects of Electric Current', topics: [
        'Magnetic field and field lines', 'Field due to a current-carrying conductor, coil and solenoid',
        'Force on a current-carrying conductor and Fleming\'s left hand rule', 'Direct current',
        'Alternating current: frequency and advantage over DC', 'Domestic electric circuits'],
        note: 'Motor, electromagnetic induction and generator are formative-only (separate topic below). The source\'s closing note names "Electric Effects of Electric Current" as not assessed, which is wider; confirm with your teacher.' },
    ],
  },
  {
    slug: 'u5', title: 'Natural Resources', marks: 5,
    chapters: [
      { slug: 'ch15', origin: 'owner', title: 'Our Environment', topics: [
        'Ecosystem', 'Environmental problems and ozone depletion', 'Waste production and solutions',
        'Biodegradable and non-biodegradable substances'] },
    ],
  },
];

function build(): CurriculumNode[] {
  const nodes: CurriculumNode[] = [];
  const base = { versionId: VERSION_ID, learningObjectives: [] as string[], retired: false };
  const official = (ref: string) => ({ sourceKind: 'official' as const, sourceRef: ref, verified: false });

  nodes.push({
    ...base, id: 'cbse-x-science', kind: 'subject', parentId: null, order: 0, title: 'Science',
    provenance: official('Science (086) Class X 2026-27, title page'),
  });

  UNITS.forEach((unit, unitIndex) => {
    const unitId = `cbse-x-science-${unit.slug}`;
    nodes.push({
      ...base, id: unitId, kind: 'unit', parentId: 'cbse-x-science', order: unitIndex, title: unit.title,
      marks: unit.marks, provenance: official(`Course structure, ${unit.title}`),
    });
    unit.chapters.forEach((chapter, chapterIndex) => {
      const chapterId = `${unitId}-${chapter.slug}`;
      nodes.push({
        ...base, id: chapterId, kind: 'chapter', parentId: unitId, order: chapterIndex, title: chapter.title,
        textbookRef: TEXTBOOK,
        provenance: chapter.origin === 'owner'
          ? { sourceKind: 'owner-entered', sourceRef: OWNER_REF, verified: false }
          : official(`${unit.title}: ${chapter.title}`),
        ...(chapter.assessed === false ? { assessedInAnnualExam: false } : {}),
        ...(chapter.note ? { reviewNote: chapter.note } : {}),
      });
      chapter.topics.forEach((topic, topicIndex) => {
        nodes.push({
          ...base, id: `${chapterId}-t${String(topicIndex + 1).padStart(2, '0')}`, kind: 'topic', parentId: chapterId,
          order: topicIndex, title: topic, provenance: official(`${unit.title}: ${chapter.title}`),
          ...(chapter.assessed === false ? { assessedInAnnualExam: false } : {}),
        });
      });
    });
  });

  // Formative-only topic named in the source under Unit IV; sits with Magnetic Effects.
  const magnetic = 'cbse-x-science-u4-ch14';
  nodes.push({
    ...base, id: `${magnetic}-t07`, kind: 'topic', parentId: magnetic, order: 6,
    title: 'Motor, electromagnetic induction and electric generator', assessedInAnnualExam: false,
    provenance: official('Unit IV: Effects of Current (formative-only list)'),
  });
  return nodes;
}

export const CLASS10_SCIENCE_NODES: CurriculumNode[] = build();
