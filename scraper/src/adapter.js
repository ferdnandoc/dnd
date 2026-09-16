'use strict';

/**
 * Generic contract every scraping source must implement. This file defines
 * *only* the contract and the runner - it never points at a specific site.
 *
 * Why: the two competitor platforms named in the brief (Roll20, D&D Beyond)
 * both prohibit automated scraping in their Terms of Service, and their
 * rules text is Wizards of the Coast's copyrighted content, not something
 * either site is licensed to redistribute to a third party. Scraping them
 * would create legal exposure for this project and undermine, rather than
 * support, a future licensing conversation with WotC. See ARCHITECTURE.md
 * for the full reasoning.
 *
 * What this module *is* for: once a legitimately licensed source exists
 * (a site you operate, a partner's licensed API, WotC's own compendium if a
 * license is signed), you implement this interface once and the rest of the
 * ingestion pipeline - normalization, dedup, DB load - doesn't change.
 *
 * @typedef {Object} SourceAdapter
 * @property {string} name                                   - human-readable source name, stored in compendium_sources.name
 * @property {string} license                                 - e.g. "CC-BY-4.0", "proprietary - licensed 2026-01"
 * @property {() => Promise<string[]>} listEntityUrls          - discover the pages/ids to fetch
 * @property {(raw: string, url: string) => object} parseEntity - raw HTML/JSON -> source-specific fields
 * @property {(fields: object) => object} normalize            - source-specific fields -> the SAME shape
 *                                                                monsterParser/spellParser emit (kind: 'monster'|'spell', ...)
 */

/** Throws if an adapter is missing a required piece of the contract. */
function assertValidAdapter(adapter) {
  const required = ['name', 'license', 'listEntityUrls', 'parseEntity', 'normalize'];
  const missing = required.filter((key) => adapter[key] === undefined);
  if (missing.length > 0) {
    throw new Error(`Invalid source adapter "${adapter.name || '?'}": missing ${missing.join(', ')}`);
  }
}

/**
 * Runs a source adapter end-to-end: discover URLs, fetch each one, parse,
 * normalize. `fetchImpl(url) => Promise<string>` is injected so adapters
 * never hardcode how content is retrieved - tests and offline/local sources
 * pass a file-reading stub, production passes a real HTTP client.
 */
async function runAdapter(adapter, fetchImpl) {
  assertValidAdapter(adapter);
  const urls = await adapter.listEntityUrls();

  const entities = [];
  for (const url of urls) {
    const raw = await fetchImpl(url);
    const fields = adapter.parseEntity(raw, url);
    entities.push(adapter.normalize(fields));
  }
  return entities;
}

module.exports = { assertValidAdapter, runAdapter };
