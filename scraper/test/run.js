'use strict';

const assert = require('assert');
const { runAdapter } = require('../src/adapter');
const { exampleLicensedSource } = require('../src/sources/example-licensed-source');
const { readLocalFile } = require('../src/index');

(async () => {
  const [ogre] = await runAdapter(exampleLicensedSource, readLocalFile);

  assert.strictEqual(ogre.kind, 'monster');
  assert.strictEqual(ogre.name, 'Ogre');
  assert.strictEqual(ogre.size, 'Large');
  assert.strictEqual(ogre.type, 'Giant');
  assert.strictEqual(ogre.alignment, 'Chaotic Evil');
  assert.deepStrictEqual(ogre.armorClass, { value: 11, note: 'Hide Armor' });
  assert.deepStrictEqual(ogre.hitPoints, { average: 59, dice: '7d10 + 21' });
  assert.strictEqual(ogre.speed, '40 ft.');
  assert.deepStrictEqual(ogre.abilityScores.str, { score: 19, modifier: 4 });
  assert.deepStrictEqual(ogre.challengeRating, { rating: '2', xp: 450, proficiencyBonus: 2 });
  assert.strictEqual(ogre.actions.length, 1);
  assert.strictEqual(ogre.actions[0].name, 'Greatclub');

  // Same shape as the markdown parser's output -> the DB loader can treat
  // both pipelines identically.
  assert.deepStrictEqual(Object.keys(ogre).sort(), [
    'abilityScores', 'actions', 'alignment', 'armorClass', 'bonusActions',
    'challengeRating', 'hitPoints', 'initiative', 'kind', 'languages',
    'legendaryActions', 'name', 'reactions', 'senses', 'size', 'skills',
    'speed', 'tags', 'traits', 'type',
  ].sort());

  console.log('OK - example source adapter parsed and normalized 1 monster.');
})();
