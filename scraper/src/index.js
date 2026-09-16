'use strict';

const fs = require('fs');
const path = require('path');
const { runAdapter } = require('./adapter');
const { exampleLicensedSource } = require('./sources/example-licensed-source');

/** Reads a fixture/local path relative to the scraper package root. Swap for a real HTTP fetch in production. */
async function readLocalFile(relativePath) {
  return fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');
}

async function main() {
  const entities = await runAdapter(exampleLicensedSource, readLocalFile);
  console.log(JSON.stringify({ monsters: entities.filter((e) => e.kind === 'monster'), spells: [] }, null, 2));
}

if (require.main === module) main();

module.exports = { readLocalFile };
