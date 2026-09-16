'use strict';

const assert = require('assert');
const path = require('path');
const { parseCompendiumFile } = require('../src/index');

const fixture = path.join(__dirname, '..', 'fixtures', 'srd-sample.md');
const { monsters, spells } = parseCompendiumFile(fixture);

// --- monsters -------------------------------------------------------------

assert.strictEqual(monsters.length, 2, `expected 2 monsters, got ${monsters.length}`);

const goblin = monsters.find((m) => m.name === 'Goblin');
assert.ok(goblin, 'Goblin not parsed');
assert.strictEqual(goblin.size, 'Small');
assert.strictEqual(goblin.type, 'Fey');
assert.deepStrictEqual(goblin.tags, ['Goblinoid']);
assert.strictEqual(goblin.alignment, 'Neutral Evil');
assert.deepStrictEqual(goblin.armorClass, { value: 15, note: 'Leather Armor, Shield' });
assert.deepStrictEqual(goblin.initiative, { modifier: 2, score: 12 });
assert.deepStrictEqual(goblin.hitPoints, { average: 7, dice: '2d6' });
assert.strictEqual(goblin.speed, '30 ft.');
assert.deepStrictEqual(goblin.abilityScores.dex, { score: 15, modifier: 2 });
assert.deepStrictEqual(goblin.challengeRating, { rating: '1/4', xp: 50, proficiencyBonus: 2 });
assert.strictEqual(goblin.traits.length, 1);
assert.strictEqual(goblin.traits[0].name, 'Nimble Escape');
assert.strictEqual(goblin.actions.length, 2);
assert.strictEqual(goblin.actions[0].name, 'Scimitar');

const owlbear = monsters.find((m) => m.name === 'Owlbear');
assert.ok(owlbear, 'Owlbear not parsed');
assert.strictEqual(owlbear.actions.length, 3);
assert.strictEqual(owlbear.actions[0].name, 'Multiattack');
assert.deepStrictEqual(owlbear.challengeRating, { rating: '3', xp: 700, proficiencyBonus: 2 });

// --- spells -----------------------------------------------------------------

assert.strictEqual(spells.length, 2, `expected 2 spells, got ${spells.length}`);

const fireball = spells.find((s) => s.name === 'Fireball');
assert.ok(fireball, 'Fireball not parsed');
assert.strictEqual(fireball.level, 3);
assert.strictEqual(fireball.school, 'Evocation');
assert.strictEqual(fireball.isCantrip, false);
assert.strictEqual(fireball.castingTime, 'Action');
assert.strictEqual(fireball.range, '150 feet');
assert.deepStrictEqual(fireball.components, {
  raw: 'V, S, M (a tiny ball of bat guano and sulfur)',
  verbal: true,
  somatic: true,
  material: { required: true, note: 'a tiny ball of bat guano and sulfur' },
});
assert.ok(fireball.description.startsWith('A bright streak'));
assert.ok(fireball.higherLevels.startsWith('The damage increases'));

const magicMissile = spells.find((s) => s.name === 'Magic Missile');
assert.ok(magicMissile, 'Magic Missile not parsed');
assert.strictEqual(magicMissile.level, 1);
assert.deepStrictEqual(magicMissile.components.material, null);

console.log(`OK - ${monsters.length} monsters, ${spells.length} spells parsed and verified.`);
