'use strict';

const fs = require('fs');
const path = require('path');
const { parseMonsters } = require('./monsterParser');
const { parseSpells } = require('./spellParser');

/** Parses a compendium markdown file into { monsters, spells }. */
function parseCompendiumFile(filePath) {
  const markdown = fs.readFileSync(filePath, 'utf8');
  return {
    monsters: parseMonsters(markdown),
    spells: parseSpells(markdown),
  };
}

function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error('Usage: node src/index.js <path-to-markdown> [output.json]');
    process.exit(1);
  }

  const result = parseCompendiumFile(path.resolve(inputPath));
  const json = JSON.stringify(result, null, 2);

  const outputPath = process.argv[3];
  if (outputPath) {
    fs.writeFileSync(path.resolve(outputPath), json);
    console.error(`Wrote ${result.monsters.length} monster(s) and ${result.spells.length} spell(s) to ${outputPath}`);
  } else {
    console.log(json);
  }
}

if (require.main === module) main();

module.exports = { parseCompendiumFile };
