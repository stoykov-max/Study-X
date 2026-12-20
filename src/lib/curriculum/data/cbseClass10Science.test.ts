import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASS10_SCIENCE_NODES as nodes, CLASS10_SCIENCE_VERSION as version } from './cbseClass10Science';
import { validateCurriculumVersion } from '../validate';

test('the draft is structurally valid', () => {
  assert.deepEqual(validateCurriculumVersion(version, nodes).errors, []);
});

test('unit marks add up to the 80 theory marks in the source', () => {
  const total = nodes.filter((n) => n.kind === 'unit').reduce((sum, n) => sum + (n.marks ?? 0), 0);
  assert.equal(total, 80);
});

test('the owner\'s 13 chapters are all present with owner-entered provenance', () => {
  const ownerTitles = [
    'Chemical Reactions and Equations', 'Acids, Bases and Salts', 'Metals and Non-Metals', 'Carbon and Its Compounds',
    'Life Processes', 'Control and Coordination', 'How Do Organisms Reproduce?', 'Heredity',
    'Light - Reflection and Refraction', 'The Human Eye and the Colourful World', 'Electricity',
    'Magnetic Effects of Electric Current', 'Our Environment',
  ];
  const ownerChapters = nodes.filter((n) => n.kind === 'chapter' && n.provenance.sourceKind === 'owner-entered');
  assert.deepEqual(ownerChapters.map((n) => n.title).sort(), [...ownerTitles].sort());
});

test('the two official-only chapters are present and not assessed in the annual exam', () => {
  for (const title of ['Periodic Classification of Elements', 'Evolution']) {
    const chapter = nodes.find((n) => n.kind === 'chapter' && n.title === title);
    assert.ok(chapter, `${title} missing`);
    assert.equal(chapter.assessedInAnnualExam, false);
    assert.equal(chapter.provenance.sourceKind, 'official');
  }
});

test('nothing is verified yet, so the draft cannot be published by mistake', () => {
  assert.ok(nodes.every((n) => n.provenance.verified === false));
  const attempt = validateCurriculumVersion({ ...version, status: 'published' }, nodes);
  assert.equal(attempt.ok, false);
  assert.ok(attempt.errors.some((e) => e.includes('not verified')));
});

test('no invented NCERT chapter numbers are stored', () => {
  assert.ok(nodes.every((n) => n.textbookRef === undefined || n.textbookRef.chapterNumber === undefined));
});
