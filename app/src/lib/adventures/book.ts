/**
 * Pure logic of the Book panel (phase A3): outline, scene sections, search snippets and the
 * "Send to table log" text. No React and no database here, so it is all covered by Vitest.
 * The Book is game master only: nothing in this file is ever called for a player.
 */
import { MAX_MESSAGE_LENGTH } from '@/lib/chat';

export type BookBlockRow =
  | { type: 'markdown'; md: string }
  | { type: 'read_aloud'; md: string; shareable?: boolean }
  | { type: 'image'; asset: string; caption?: string; shareable?: boolean }
  | { type: 'handout'; key: string; title: string; md?: string; asset?: string; shareable?: boolean };

/** A `book_sections` row without its blocks (what the index needs). */
export type SectionHead = {
  section_key: string;
  position: number;
  level: number;
  title: string;
  scene_key: string | null;
};

export type OutlineEntry = SectionHead & {
  /** Level 1 to 3 as stored; the indent uses it as is. */
  depth: number;
  /** Key of the closest earlier section with a smaller level, or null at the top. */
  parent: string | null;
  hasChildren: boolean;
};

/** Sections in reading order with their parent (by level) and whether they have children. */
export function buildOutline(sections: SectionHead[]): OutlineEntry[] {
  const sorted = [...sections].sort((a, b) => a.position - b.position);
  const stack: OutlineEntry[] = [];
  const out: OutlineEntry[] = [];
  for (const s of sorted) {
    while (stack.length > 0 && stack[stack.length - 1].level >= s.level) stack.pop();
    const parent = stack.length > 0 ? stack[stack.length - 1] : null;
    const entry: OutlineEntry = { ...s, depth: s.level, parent: parent ? parent.section_key : null, hasChildren: false };
    if (parent) parent.hasChildren = true;
    stack.push(entry);
    out.push(entry);
  }
  return out;
}

/** The outline without the descendants of collapsed sections. */
export function visibleOutline(outline: OutlineEntry[], collapsed: ReadonlySet<string>): OutlineEntry[] {
  const byKey = new Map(outline.map((e) => [e.section_key, e]));
  const hidden = (e: OutlineEntry): boolean => {
    let p = e.parent;
    while (p !== null) {
      if (collapsed.has(p)) return true;
      p = byKey.get(p)?.parent ?? null;
    }
    return false;
  };
  return outline.filter((e) => !hidden(e));
}

/**
 * Sections tied to the open scene: those whose `scene` is the scene key, plus the section the
 * scene itself names (`book_section`), without repeats, in reading order.
 */
export function sectionsForScene(sections: SectionHead[], sceneKey: string | null, namedSection: string | null): SectionHead[] {
  if (!sceneKey && !namedSection) return [];
  const out = sections.filter(
    (s) => (sceneKey !== null && s.scene_key === sceneKey) || (namedSection !== null && s.section_key === namedSection),
  );
  return out.sort((a, b) => a.position - b.position);
}

/** The text of a block, for search snippets (images contribute their caption only). */
export function blockText(b: BookBlockRow): string {
  switch (b.type) {
    case 'markdown':
    case 'read_aloud':
      return b.md;
    case 'image':
      return b.caption ?? '';
    case 'handout':
      return [b.title, b.md ?? ''].join(' ');
  }
}

/** Markdown links and emphasis out of a text: `[[monster:bk_ghoul|Ghoul]]` becomes `Ghoul`. */
export function stripMarkdown(md: string): string {
  return md
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[(?:[a-z-]+:)?([^\]|]+)\]\]/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^\w])_([^_]+)_(?=[^\w]|$)/g, '$1$2')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/^#{1,4} +/gm, '')
    .replace(/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/gm, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// Same accent folding as the search index (public.unaccent_basic) and the compendium search.
const FROM = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const TO = 'aaaaaeeeeiiiiooooouuuucn';
function fold(text: string): string {
  let out = '';
  for (const ch of text.toLowerCase()) {
    const i = FROM.indexOf(ch);
    out += i >= 0 ? TO[i] : ch;
  }
  return out.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Words of a typed query as the index sees them (lowercase, no accents). */
export function queryWords(query: string): string[] {
  return fold(query).match(/[a-z0-9]+/g) ?? [];
}

/**
 * A short passage around the first match of the query in the section text, with an ellipsis on a
 * cut side. Falls back to the start of the text when no word is found (the match was in the title).
 */
export function snippet(text: string, query: string, max = 140): string {
  const plain = stripMarkdown(text);
  if (plain === '') return '';
  const words = queryWords(query);
  const folded = fold(plain);
  let at = -1;
  for (const w of words) {
    const i = folded.indexOf(w);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) at = 0;
  const start = Math.max(0, at - Math.floor(max / 3));
  const end = Math.min(plain.length, start + max);
  const body = plain.slice(start, end).trim();
  return `${start > 0 ? '… ' : ''}${body}${end < plain.length ? ' …' : ''}`;
}

/** Plain text of a whole section, for the snippet. */
export function sectionText(blocks: BookBlockRow[]): string {
  return blocks.map(blockText).filter((t) => t !== '').join('\n\n');
}

export const LOG_TOO_LONG = `This passage is longer than the ${MAX_MESSAGE_LENGTH} characters the table log accepts. Nothing was sent.`;

export type LogText = { ok: true; body: string } | { ok: false; error: string };

/**
 * The text "Send to table log" publishes. Links and formatting become plain words, so a link to a
 * monster in the text does not hand the players a clickable entry. Longer than the chat accepts
 * (2000 characters) is refused, never cut.
 */
export function readAloudToLog(md: string): LogText {
  const body = stripMarkdown(md);
  if (body === '') return { ok: false, error: 'There is nothing to send.' };
  if (body.length > MAX_MESSAGE_LENGTH) return { ok: false, error: LOG_TOO_LONG };
  return { ok: true, body };
}

/** The section `step` positions away in reading order, or null at the ends. */
export function neighbour(outline: OutlineEntry[], key: string, step: 1 | -1): OutlineEntry | null {
  const i = outline.findIndex((e) => e.section_key === key);
  if (i < 0) return null;
  return outline[i + step] ?? null;
}
