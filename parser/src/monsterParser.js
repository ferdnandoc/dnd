'use strict';

const {
  splitTopLevelSections,
  splitSubsections,
  parseNamedEntries,
  extractField,
  parseFirstTable,
} = require('./utils/markdown');

const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/** "Large Monstrosity, Unaligned" / "Small Fey (Goblinoid), Neutral Evil" -> parts */
function parseSizeTypeAlignment(line) {
  if (!line) return { size: null, type: null, tags: [], alignment: null };
  const clean = line.replace(/^\*|\*$/g, '').trim();
  const [creaturePart, ...alignmentParts] = clean.split(',');
  const alignment = alignmentParts.join(',').trim() || null;

  const tagMatch = /^(\S+)\s+(\S+)\s*(?:\(([^)]+)\))?$/.exec(creaturePart.trim());
  if (!tagMatch) {
    return { size: null, type: creaturePart.trim(), tags: [], alignment };
  }
  const [, size, type, tags] = tagMatch;
  return {
    size,
    type,
    tags: tags ? tags.split(',').map((t) => t.trim()) : [],
    alignment,
  };
}

/** "15 (Leather Armor, Shield)" -> { value: 15, note: 'Leather Armor, Shield' } */
function parseValueWithNote(raw) {
  if (!raw) return null;
  const match = /^(\d+)\s*(?:\(([^)]*)\))?/.exec(raw);
  if (!match) return { value: null, note: raw };
  return { value: Number(match[1]), note: match[2] || null };
}

/** "+2 (12)" -> { modifier: 2, score: 12 } */
function parseModifierAndScore(raw) {
  if (!raw) return null;
  const match = /^([+-]?\d+)\s*\((\d+)\)/.exec(raw);
  if (!match) return null;
  return { modifier: Number(match[1]), score: Number(match[2]) };
}

/** "7 (2d6)" -> { average: 7, dice: '2d6' } */
function parseHitPoints(raw) {
  if (!raw) return null;
  const match = /^(\d+)\s*\(([^)]+)\)/.exec(raw);
  if (!match) return { average: Number(raw), dice: null };
  return { average: Number(match[1]), dice: match[2].trim() };
}

function parseAbilityScores(body) {
  const table = parseFirstTable(body);
  if (!table || table.length < 2) return null;
  const [, valuesRow] = table; // row 0 is the STR/DEX/.../CHA header
  const abilities = {};
  ABILITY_KEYS.forEach((key, i) => {
    const cell = valuesRow[i];
    const match = /^(\d+)\s*\(([+-]?\d+)\)/.exec(cell || '');
    abilities[key] = match ? { score: Number(match[1]), modifier: Number(match[2]) } : null;
  });
  return abilities;
}

/** "1/4 (XP 50; PB +2)" -> { rating: '1/4', xp: 50, proficiencyBonus: 2 } */
function parseChallengeRating(raw) {
  if (!raw) return null;
  const match = /^([\d/]+)\s*\(XP\s*([\d,]+)(?:;\s*PB\s*([+-]?\d+))?\)/.exec(raw);
  if (!match) return { rating: raw, xp: null, proficiencyBonus: null };
  return {
    rating: match[1],
    xp: Number(match[2].replace(/,/g, '')),
    proficiencyBonus: match[3] ? Number(match[3]) : null,
  };
}

/** Parses a single "## MonsterName" section body into a structured record. */
function parseMonsterSection(section) {
  const { name, body } = section;
  const firstLine = body.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  const subsections = splitSubsections(body);

  return {
    kind: 'monster',
    name,
    ...parseSizeTypeAlignment(firstLine),
    armorClass: parseValueWithNote(extractField(body, 'Armor Class')),
    initiative: parseModifierAndScore(extractField(body, 'Initiative')),
    hitPoints: parseHitPoints(extractField(body, 'Hit Points')),
    speed: extractField(body, 'Speed'),
    abilityScores: parseAbilityScores(body),
    skills: extractField(body, 'Skills'),
    senses: extractField(body, 'Senses'),
    languages: extractField(body, 'Languages'),
    challengeRating: parseChallengeRating(extractField(body, 'Challenge Rating')),
    traits: parseNamedEntries(subsections.Traits),
    actions: parseNamedEntries(subsections.Actions),
    bonusActions: parseNamedEntries(subsections['Bonus Actions']),
    reactions: parseNamedEntries(subsections.Reactions),
    legendaryActions: parseNamedEntries(subsections['Legendary Actions']),
  };
}

/** Returns true if a top-level section looks like a monster stat block. */
function isMonsterSection(section) {
  return /\*\*Armor Class\*\*/.test(section.body);
}

/** Parses every monster stat block found in a markdown document. */
function parseMonsters(markdown) {
  return splitTopLevelSections(markdown)
    .filter(isMonsterSection)
    .map(parseMonsterSection);
}

module.exports = { parseMonsters, parseMonsterSection, isMonsterSection };
