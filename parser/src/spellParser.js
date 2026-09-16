'use strict';

const { splitTopLevelSections, parseNamedEntries, extractField } = require('./utils/markdown');

/** "3rd-level Evocation" | "Evocation Cantrip" -> { level, school, isCantrip } */
function parseLevelSchool(raw) {
  if (!raw) return { level: null, school: null, isCantrip: false };
  const clean = raw.replace(/^\*+|\*+$/g, '').trim();

  const leveled = /^(\d+)(?:st|nd|rd|th)-level\s+(.+)$/i.exec(clean);
  if (leveled) return { level: Number(leveled[1]), school: leveled[2].trim(), isCantrip: false };

  const cantrip = /^(.+?)\s+Cantrip$/i.exec(clean);
  if (cantrip) return { level: 0, school: cantrip[1].trim(), isCantrip: true };

  return { level: null, school: clean, isCantrip: false };
}

/** "V, S, M (a tiny ball of bat guano and sulfur)" -> structured components */
function parseComponents(raw) {
  if (!raw) return null;
  const materialMatch = /M\s*\(([^)]*)\)/.exec(raw);
  return {
    raw,
    verbal: /\bV\b/.test(raw),
    somatic: /\bS\b/.test(raw),
    material: /\bM\b/.test(raw)
      ? { required: true, note: materialMatch ? materialMatch[1].trim() : null }
      : null,
  };
}

/** Splits a spell body into blank-line-separated paragraphs. */
function paragraphsOf(body) {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function parseSpellSection(section) {
  const { name, body } = section;
  const paragraphs = paragraphsOf(body);

  const levelSchoolLine = paragraphs.find((p) => /^\*[^*].*\*$/.test(p));
  const fieldsBlock = paragraphs.find((p) => /\*\*Casting Time\*\*/.test(p));

  const namedParagraphs = paragraphs.map((p) => parseNamedEntries(p)[0]);
  const higherLevelsEntry = namedParagraphs.find(
    (e) => e.name && /^At Higher Levels$/i.test(e.name)
  );

  const descriptionParagraphs = paragraphs.filter(
    (p) => p !== levelSchoolLine && p !== fieldsBlock && !(higherLevelsEntry && p.includes(higherLevelsEntry.text) && /^\*\*At Higher Levels/.test(p))
  );

  return {
    kind: 'spell',
    name,
    ...parseLevelSchool(levelSchoolLine),
    castingTime: extractField(body, 'Casting Time'),
    range: extractField(body, 'Range'),
    components: parseComponents(extractField(body, 'Components')),
    duration: extractField(body, 'Duration'),
    description: descriptionParagraphs.join('\n\n'),
    higherLevels: higherLevelsEntry ? higherLevelsEntry.text : null,
  };
}

/** Returns true if a top-level section looks like a spell description. */
function isSpellSection(section) {
  return /\*\*Casting Time\*\*/.test(section.body);
}

/** Parses every spell description found in a markdown document. */
function parseSpells(markdown) {
  return splitTopLevelSections(markdown)
    .filter(isSpellSection)
    .map(parseSpellSection);
}

module.exports = { parseSpells, parseSpellSection, isSpellSection };
