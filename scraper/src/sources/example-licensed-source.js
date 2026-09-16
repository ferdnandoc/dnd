'use strict';

const cheerio = require('cheerio');

const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

// Small parsing helpers, intentionally duplicated from parser/src/monsterParser.js
// rather than imported across the package boundary. In a real monorepo these
// would be hoisted into a shared @dnd-vtt/normalize package once a second
// source needs them - see ARCHITECTURE.md "Shared normalization" note.
function parseValueWithNote(raw) {
  const match = /^(\d+)\s*(?:\(([^)]*)\))?/.exec(raw || '');
  return match ? { value: Number(match[1]), note: match[2] || null } : null;
}

function parseHitPoints(raw) {
  const match = /^(\d+)\s*\(([^)]+)\)/.exec(raw || '');
  return match ? { average: Number(match[1]), dice: match[2].trim() } : null;
}

function parseChallengeRating(raw) {
  const match = /^([\d/]+)\s*\(XP\s*([\d,]+)(?:;\s*PB\s*([+-]?\d+))?\)/.exec(raw || '');
  if (!match) return null;
  return {
    rating: match[1],
    xp: Number(match[2].replace(/,/g, '')),
    proficiencyBonus: match[3] ? Number(match[3]) : null,
  };
}

/**
 * Example SourceAdapter (see ../adapter.js) for a hypothetical licensed
 * compendium site. `listEntityUrls`/fetching are wired to a local fixture
 * file here purely so this can be exercised offline in tests; swapping in a
 * real licensed source means changing only the fetch implementation passed
 * to runAdapter, not this file's selectors or normalize().
 */
const exampleLicensedSource = {
  name: 'Example Licensed Compendium',
  license: 'proprietary - example fixture',

  async listEntityUrls() {
    return ['fixtures/example-site-monster.html'];
  },

  parseEntity(html) {
    const $ = cheerio.load(html);
    const article = $('.statblock');

    const field = (label) =>
      article.find(`dt:contains("${label}")`).next('dd').text().trim();

    const abilityCells = article.find('.statblock__abilities tr').eq(1).find('td');
    const abilities = {};
    ABILITY_KEYS.forEach((key, i) => {
      const cellText = abilityCells.eq(i).text().trim();
      const match = /^(\d+)\s*\(([+-]?\d+)\)/.exec(cellText);
      abilities[key] = match ? { score: Number(match[1]), modifier: Number(match[2]) } : null;
    });

    const actions = article
      .find('.statblock__actions p')
      .map((_, el) => $(el).text().trim())
      .get()
      .map((text) => {
        const match = /^(.+?)\.\s*([\s\S]*)$/.exec(text);
        return match ? { name: match[1].trim(), text: match[2].trim() } : { name: null, text };
      });

    const [size, type, alignment] = (() => {
      const meta = article.find('.statblock__meta').text().trim(); // "Large Giant, Chaotic Evil"
      const [creaturePart, ...rest] = meta.split(',');
      const [s, t] = creaturePart.trim().split(/\s+/);
      return [s, t, rest.join(',').trim()];
    })();

    return {
      name: article.find('.statblock__name').text().trim(),
      size,
      type,
      alignment,
      armorClassRaw: field('Armor Class'),
      hitPointsRaw: field('Hit Points'),
      speed: field('Speed'),
      challengeRatingRaw: field('Challenge Rating'),
      abilities,
      actions,
    };
  },

  normalize(fields) {
    return {
      kind: 'monster',
      name: fields.name,
      size: fields.size,
      type: fields.type,
      tags: [],
      alignment: fields.alignment,
      armorClass: parseValueWithNote(fields.armorClassRaw),
      initiative: null,
      hitPoints: parseHitPoints(fields.hitPointsRaw),
      speed: fields.speed,
      abilityScores: fields.abilities,
      skills: null,
      senses: null,
      languages: null,
      challengeRating: parseChallengeRating(fields.challengeRatingRaw),
      traits: [],
      actions: fields.actions,
      bonusActions: [],
      reactions: [],
      legendaryActions: [],
    };
  },
};

module.exports = { exampleLicensedSource };
