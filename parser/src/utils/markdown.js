'use strict';

/**
 * Splits a markdown document into top-level ("## ") sections.
 * Each section keeps everything up to (but not including) the next "## " heading,
 * so "### " subsections stay inside their parent's body.
 */
function splitTopLevelSections(markdown) {
  const lines = markdown.split(/\r?\n/);
  const sections = [];
  let current = null;

  for (const line of lines) {
    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (match) {
      if (current) sections.push(current);
      current = { name: match[1].trim(), body: [] };
      continue;
    }
    if (current) current.body.push(line);
  }
  if (current) sections.push(current);

  return sections.map((s) => ({ name: s.name, body: s.body.join('\n').trim() }));
}

/**
 * Splits a section body into "### " subsections (e.g. Traits, Actions).
 */
function splitSubsections(body) {
  const lines = body.split(/\r?\n/);
  const subsections = {};
  let currentName = null;
  let currentLines = [];

  const flush = () => {
    if (currentName) subsections[currentName] = currentLines.join('\n').trim();
  };

  for (const line of lines) {
    const match = /^###\s+(.+?)\s*$/.exec(line);
    if (match) {
      flush();
      currentName = match[1].trim();
      currentLines = [];
      continue;
    }
    if (currentName) currentLines.push(line);
  }
  flush();

  return subsections;
}

/**
 * Parses a block of "**Name.** free-form text" entries (D&D stat block
 * traits/actions convention) into [{ name, text }], one per blank-line-
 * separated paragraph.
 */
function parseNamedEntries(body) {
  if (!body) return [];
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return paragraphs.map((paragraph) => {
    const match = /^\*\*(.+?)\.\*\*\s*([\s\S]*)$/.exec(paragraph);
    if (!match) return { name: null, text: paragraph };
    return { name: match[1].trim(), text: match[2].trim() };
  });
}

/** Extracts the value following a "**Label** value" marker on its own line. */
function extractField(body, label) {
  const re = new RegExp(`\\*\\*${label}\\*\\*\\s*(.+)`);
  const match = re.exec(body);
  return match ? match[1].trim() : null;
}

/** Parses the first markdown table found in a body into an array of row-cell arrays. */
function parseFirstTable(body) {
  const lines = body.split(/\r?\n/).map((l) => l.trim());
  const tableStart = lines.findIndex((l) => l.startsWith('|'));
  if (tableStart === -1) return null;

  const tableLines = [];
  for (let i = tableStart; i < lines.length && lines[i].startsWith('|'); i++) {
    tableLines.push(lines[i]);
  }
  // Drop the "|:---:|:---:|" alignment row.
  const rows = tableLines
    .filter((l) => !/^\|[\s:|-]+\|$/.test(l))
    .map((l) =>
      l
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim())
    );

  return rows;
}

module.exports = { splitTopLevelSections, splitSubsections, parseNamedEntries, extractField, parseFirstTable };
