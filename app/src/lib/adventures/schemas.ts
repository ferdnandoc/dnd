import { z } from 'zod';

/**
 * Zod mirror of docs/adventure-templates/adventure.schema.json and book.schema.json
 * (schema_version 1). Every object is strict: an unknown field is an error.
 * Cross-field rules (unique keys, references, grid math, zip files) live in
 * validate.ts. The regex messages are format ids, translated in messages.ts.
 *
 * Owner decisions (2026-12-02): one map per scene (no GM-only map), square grid
 * only, Book is read-only reference text.
 */

export const KEY_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const PREFIXED_SLUG_RE = /^[a-z0-9]{1,15}_[a-z0-9]+(-[a-z0-9]+)*$/;
export const COMPENDIUM_SLUG_RE = /^[a-z0-9]+([_-][a-z0-9]+)*$/;
// eslint-disable-next-line no-control-regex
export const ONE_LINE_RE = /^[^\s\u0000-\u001F\u007F]([^\u0000-\u001F\u007F]*[^\s\u0000-\u001F\u007F])?$/;
export const SEMVER_RE = /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/;
export const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export const ASSET_PATH_RE = /^images\/[a-z0-9]+([-_/][a-z0-9]+)*\.(png|jpg|jpeg|webp)$/;
export const SOURCE_RE = /^[A-Za-z0-9]{1,16}$/;
export const PREFIX_RE = /^([a-z0-9]{1,15}_)?$/;
export const CONVERTER_VERSION_RE = /^[A-Za-z0-9._+-]+$/;

const key = z.string().min(1).max(60).regex(KEY_RE, 'key');
const prefixedSlug = z.string().min(3).max(120).regex(PREFIXED_SLUG_RE, 'prefixed_slug');
const compendiumSlug = z.string().min(1).max(120).regex(COMPENDIUM_SLUG_RE, 'compendium_slug');
const label = z.string().min(1).max(80).regex(ONE_LINE_RE, 'one_line');
const title = z.string().min(1).max(120).regex(ONE_LINE_RE, 'one_line');
const edition = z.enum(['2024', '2014']);
const license = z.enum(['personal-copy', 'own', 'cc-by-4.0']);
const sourceCode = z.string().regex(SOURCE_RE, 'source');
const semver = z.string().regex(SEMVER_RE, 'semver');
const color = z.string().regex(COLOR_RE, 'color');
export const TOKEN_SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
const size = z.enum(TOKEN_SIZES);
const coord = z.number().int().min(0).max(299);
const cell = z.tuple([coord, coord]);
const rect = z.tuple([coord, coord, coord, coord]);
const md = z.string().max(5000);

export const ASSET_USES = ['map', 'token', 'book-image', 'handout'] as const;

const adventureInfo = z
  .object({
    slug: prefixedSlug,
    title,
    edition,
    source: sourceCode,
    license,
    attribution: z.string().max(1000),
    version: semver,
    summary: z.string().max(1000).optional(),
    levels: z
      .object({ min: z.number().int().min(1).max(20), max: z.number().int().min(1).max(20) })
      .strict(),
    starting_scene: key,
    sound_theme: key.optional(),
    compendium_prefixes: z
      .array(z.string().regex(PREFIX_RE, 'prefix'))
      .max(10)
      .refine((a) => new Set(a).size === a.length, { message: 'not_unique' }),
    converter: z
      .object({
        name: label,
        version: z.string().min(1).max(40).regex(CONVERTER_VERSION_RE, 'converter_version'),
      })
      .strict(),
  })
  .strict();

const asset = z
  .object({
    id: key,
    path: z.string().max(200).regex(ASSET_PATH_RE, 'asset_path'),
    media_type: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    width: z.number().int().min(1).max(16384),
    height: z.number().int().min(1).max(16384),
    use: z.enum(ASSET_USES),
  })
  .strict();

const grid = z
  .object({
    type: z.literal('square', { errorMap: () => ({ message: 'grid_square_only' }) }),
    cell_size_px: z.number().int().min(16).max(400),
    offset_x_px: z.number().int().min(0).max(399),
    offset_y_px: z.number().int().min(0).max(399),
    cols: z.number().int().min(1).max(300),
    rows: z.number().int().min(1).max(300),
  })
  .strict();

const fog = z
  .object({
    enabled: z.boolean(),
    revealed_rects: z.array(rect).max(500).optional(),
    revealed_cells: z.array(cell).max(10000).optional(),
  })
  .strict();

const pin = z
  .object({
    key,
    name: label,
    cell,
    note_md: z.string().max(2000).optional(),
    book_section: key.optional(),
  })
  .strict();

/** Corner of the grid in squares: [0, 0] is the top-left corner of cell [0, 0]; fractions are allowed. */
const point = z.tuple([z.number().min(0).max(300), z.number().min(0).max(300)]);
const feet = z.number().int().min(0).max(1000);

export const WALL_KINDS = ['wall', 'door', 'window'] as const;

/** A line of two or more points; each pair of neighbors is one segment of the map. */
const wall = z
  .object({
    points: z.array(point).min(2).max(200),
    kind: z.enum(WALL_KINDS).optional(),
    open: z.boolean().optional(),
    secret: z.boolean().optional(),
  })
  .strict()
  .superRefine((w, ctx) => {
    const isDoor = w.kind === 'door';
    if (isDoor && w.points.length !== 2) ctx.addIssue({ code: 'custom', path: ['points'], message: 'door_two_points' });
    for (const f of ['open', 'secret'] as const) {
      if (!isDoor && w[f] !== undefined) ctx.addIssue({ code: 'custom', path: [f], message: 'door_only' });
    }
    w.points.forEach((p, i) => {
      const prev = w.points[i - 1];
      if (prev && prev[0] === p[0] && prev[1] === p[1]) {
        ctx.addIssue({ code: 'custom', path: ['points', i], message: 'repeated_point' });
      }
    });
  });

const light = z
  .object({
    cell,
    bright_ft: feet,
    dim_ft: feet.optional(),
    kind: z.enum(['light', 'darkness']).optional(),
    angle: z.number().int().min(10).max(360).optional(),
    rotation: z.number().int().min(0).max(359).optional(),
    sharpness: z.number().int().min(0).max(100).optional(),
    note: z.string().min(1).max(60).regex(ONE_LINE_RE, 'one_line').optional(),
  })
  .strict()
  .superRefine((l, ctx) => {
    if (l.bright_ft + (l.dim_ft ?? 0) === 0) ctx.addIssue({ code: 'custom', path: ['bright_ft'], message: 'light_no_range' });
    if (l.kind === 'darkness' && (l.dim_ft ?? 0) > 0) ctx.addIssue({ code: 'custom', path: ['dim_ft'], message: 'darkness_no_dim' });
  });

const token = z
  .object({
    key,
    kind: z.enum(['monster', 'npc', 'custom']),
    monster_slug: compendiumSlug.optional(),
    label,
    size: size.optional(),
    color: color.optional(),
    positions: z.array(cell).min(1).max(50),
    visible_to_players: z.boolean().optional(),
    gm_note: z.string().max(1000).optional(),
    image: key.optional(),
    light: z.object({ bright_ft: feet, dim_ft: feet.optional() }).strict().optional(),
  })
  .strict()
  .superRefine((t, ctx) => {
    if (t.monster_slug === undefined && t.size === undefined) {
      ctx.addIssue({ code: 'custom', path: ['size'], message: 'size_required' });
    }
    if (t.kind === 'custom' && t.monster_slug !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['monster_slug'], message: 'custom_no_slug' });
    }
  });

const scene = z
  .object({
    key,
    name: label,
    map: z.object({ asset: key }).strict(),
    grid,
    fog,
    lighting: z.object({ ambient: z.enum(['bright', 'dim', 'dark']) }).strict().optional(),
    sound_theme: key.optional(),
    walls: z.array(wall).max(500).optional(),
    lights: z.array(light).max(200).optional(),
    notes: z
      .object({
        intro_md: md.optional(),
        purpose_md: md.optional(),
        outcomes_md: md.optional(),
      })
      .strict(),
    book_section: key.optional(),
    pins: z.array(pin).max(100).optional(),
    tokens: z.array(token).max(300),
  })
  .strict();

const reinforcement = z
  .object({
    monster_slug: compendiumSlug,
    label,
    positions: z.array(cell).min(1).max(50),
    visible_to_players: z.boolean().optional(),
  })
  .strict();

const encounter = z
  .object({
    key,
    name: label,
    scene: key,
    sound_theme: key.optional(),
    difficulty: z.string().max(80).optional(),
    tokens: z
      .array(key)
      .max(50)
      .refine((a) => new Set(a).size === a.length, { message: 'not_unique' }),
    reinforcements: z.array(reinforcement).max(20).optional(),
    notes_md: md.optional(),
    book_section: key.optional(),
  })
  .strict();

export const adventureSchema = z
  .object({
    $schema: z.string().max(200).optional(),
    format: z.literal('dnd-vtt-adventure'),
    schema_version: z.literal(1),
    adventure: adventureInfo,
    assets: z.array(asset).min(1).max(300),
    scenes: z.array(scene).min(1).max(50),
    encounters: z.array(encounter).max(100).optional(),
  })
  .strict();

const bookInfo = z
  .object({
    slug: prefixedSlug,
    adventure: prefixedSlug,
    title,
    edition,
    source: sourceCode,
    license,
    attribution: z.string().max(1000),
    version: semver,
  })
  .strict();

const markdownBlock = z
  .object({ type: z.literal('markdown'), md: z.string().min(1).max(20000) })
  .strict();
const readAloudBlock = z
  .object({
    type: z.literal('read_aloud'),
    md: z.string().min(1).max(5000),
    shareable: z.boolean().optional(),
  })
  .strict();
const imageBlock = z
  .object({
    type: z.literal('image'),
    asset: key,
    caption: z.string().max(300).optional(),
    shareable: z.boolean().optional(),
  })
  .strict();
const handoutBlock = z
  .object({
    type: z.literal('handout'),
    key,
    title,
    md: z.string().min(1).max(5000).optional(),
    asset: key.optional(),
    shareable: z.boolean().optional(),
  })
  .strict();

const block = z
  .discriminatedUnion('type', [markdownBlock, readAloudBlock, imageBlock, handoutBlock])
  .superRefine((b, ctx) => {
    if (b.type === 'handout' && b.md === undefined && b.asset === undefined) {
      ctx.addIssue({ code: 'custom', message: 'handout_content' });
    }
  });

const section = z
  .object({
    id: key,
    title,
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    scene: key.optional(),
    blocks: z.array(block).min(1).max(60),
  })
  .strict();

export const bookSchema = z
  .object({
    $schema: z.string().max(200).optional(),
    format: z.literal('dnd-vtt-book'),
    schema_version: z.literal(1),
    book: bookInfo,
    sections: z.array(section).min(1).max(1000),
  })
  .strict();

export type Adventure = z.infer<typeof adventureSchema>;
export type AdventureScene = Adventure['scenes'][number];
export type AdventureWall = NonNullable<AdventureScene['walls']>[number];
export type AdventureToken = AdventureScene['tokens'][number];
export type Book = z.infer<typeof bookSchema>;
export type BookBlock = Book['sections'][number]['blocks'][number];
