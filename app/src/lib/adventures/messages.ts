export type Severity = 'error' | 'warning';
export type Lang = 'en' | 'pt';
export type Params = Record<string, unknown>;

export interface Issue {
  severity: Severity;
  code: string;
  /** File inside the package ("adventure.json", "book.json", an image path). */
  file: string;
  /** Field path inside the file, e.g. scenes[1].tokens[0].positions[0]. Empty for whole-file issues. */
  path: string;
  params: Params;
}

export function issue(
  severity: Severity,
  code: string,
  file: string,
  path: string,
  params: Params = {},
): Issue {
  return { severity, code, file, path, params };
}

export function pathToString(parts: ReadonlyArray<string | number>): string {
  let out = '';
  for (const p of parts) out += typeof p === 'number' ? `[${p}]` : out ? `.${p}` : p;
  return out;
}

type Fmt = (p: Params) => string;
const s = (v: unknown) => (typeof v === 'string' ? JSON.stringify(v) : String(v));
const list = (v: unknown) => (Array.isArray(v) ? v.map(s).join(', ') : s(v));

const FORMATS: Record<string, { en: string; pt: string }> = {
  key: {
    en: 'must be a lowercase kebab-case key (a-z, 0-9, hyphens), up to 60 characters',
    pt: 'deve ser uma chave kebab-case minuscula (a-z, 0-9, hifens), ate 60 caracteres',
  },
  prefixed_slug: {
    en: 'must be a slug with a package prefix, like "bk_my-adventure"',
    pt: 'deve ser um slug com prefixo de pacote, como "bk_minha-aventura"',
  },
  compendium_slug: {
    en: 'must be a compendium slug exactly as stored (lowercase, hyphens or underscores)',
    pt: 'deve ser um slug do compendio exatamente como no banco (minusculo, hifens ou underscores)',
  },
  one_line: {
    en: 'must be one line of text with no leading or trailing space and no control characters',
    pt: 'deve ser texto de uma linha, sem espaco nas pontas e sem caractere de controle',
  },
  source: { en: 'must be 1 to 16 letters or digits', pt: 'deve ter de 1 a 16 letras ou digitos' },
  semver: { en: 'must be a version like "1.0.0"', pt: 'deve ser uma versao como "1.0.0"' },
  color: { en: 'must be a color like "#b91c1c"', pt: 'deve ser uma cor como "#b91c1c"' },
  asset_path: {
    en: 'must be a lowercase path under images/ ending in .png, .jpg, .jpeg or .webp',
    pt: 'deve ser um caminho minusculo sob images/ terminando em .png, .jpg, .jpeg ou .webp',
  },
  prefix: {
    en: 'must be "" (SRD) or a prefix like "bk_"',
    pt: 'deve ser "" (SRD) ou um prefixo como "bk_"',
  },
  converter_version: {
    en: 'must use only letters, digits and . _ + -',
    pt: 'deve usar so letras, digitos e . _ + -',
  },
};

const CUSTOM: Record<string, { en: string; pt: string }> = {
  size_required: {
    en: '"size" is required when the token has no "monster_slug"',
    pt: '"size" e obrigatorio quando o token nao tem "monster_slug"',
  },
  custom_no_slug: {
    en: 'a "custom" token cannot have "monster_slug"; use kind "npc" or "monster", or drop the slug',
    pt: 'token "custom" nao pode ter "monster_slug"; use kind "npc" ou "monster", ou tire o slug',
  },
  door_two_points: { en: 'a door is one segment: exactly 2 points', pt: 'uma porta e um segmento so: exatamente 2 pontos' },
  door_only: { en: 'only a wall of kind "door" can have this field', pt: 'so uma parede de kind "door" pode ter este campo' },
  repeated_point: { en: 'repeats the previous point', pt: 'repete o ponto anterior' },
  light_no_range: { en: '"bright_ft" and "dim_ft" cannot both be 0', pt: '"bright_ft" e "dim_ft" nao podem ser os dois 0' },
  darkness_no_dim: {
    en: 'magical darkness has only "bright_ft" (its radius); leave "dim_ft" out',
    pt: 'escuridao magica so tem "bright_ft" (o raio); tire "dim_ft"',
  },
  not_unique: { en: 'items must be unique', pt: 'os itens devem ser unicos' },
  handout_content: {
    en: 'a handout needs "md", "asset" or both',
    pt: 'um handout precisa de "md", "asset" ou os dois',
  },
  grid_square_only: {
    en: '"type" must be "square" (hexagonal grids are not supported)',
    pt: '"type" deve ser "square" (grade hexagonal nao e suportada)',
  },
};

const FORBIDDEN_STAT_FIELDS = new Set([
  'hp',
  'hit_points',
  'max_hp',
  'hp_max',
  'ac',
  'armor_class',
  'initiative',
]);
export const isForbiddenStatField = (k: string) => FORBIDDEN_STAT_FIELDS.has(k);

const T: Record<string, { en: Fmt; pt: Fmt }> = {
  // files and zip
  file_missing: {
    en: (p) => `${p.name} is missing from the package`,
    pt: (p) => `${p.name} nao existe no pacote`,
  },
  json_invalid: {
    en: (p) => `not valid JSON: ${p.error}`,
    pt: (p) => `JSON invalido: ${p.error}`,
  },
  bom: {
    en: () => 'file starts with a BOM; save it as UTF-8 without BOM',
    pt: () => 'o arquivo comeca com BOM; salve em UTF-8 sem BOM',
  },
  file_too_large: {
    en: (p) => `${p.name} is ${p.size} bytes, over the limit of ${p.limit} bytes`,
    pt: (p) => `${p.name} tem ${p.size} bytes, acima do limite de ${p.limit} bytes`,
  },
  package_too_large: {
    en: (p) => `package is over ${p.limit} bytes uncompressed`,
    pt: (p) => `pacote passa de ${p.limit} bytes descompactado`,
  },
  zip_entry_unsafe: {
    en: (p) => `unsafe file name in zip: ${s(p.name)}`,
    pt: (p) => `nome de arquivo inseguro no zip: ${s(p.name)}`,
  },
  unexpected_file: {
    en: (p) =>
      `unexpected file ${s(p.name)}; only adventure.json, book.json and images/ are allowed (no .DS_Store, Thumbs.db or __MACOSX)`,
    pt: (p) =>
      `arquivo inesperado ${s(p.name)}; so adventure.json, book.json e images/ sao aceitos (sem .DS_Store, Thumbs.db ou __MACOSX)`,
  },
  bad_file_name: {
    en: (p) => `image file name ${s(p.name)} must be lowercase, only a-z 0-9 - _ / and .png/.jpg/.jpeg/.webp`,
    pt: (p) => `nome de imagem ${s(p.name)} deve ser minusculo, so a-z 0-9 - _ / e .png/.jpg/.jpeg/.webp`,
  },
  image_undeclared: {
    en: (p) => `file ${s(p.path)} is in the package but not declared in "assets"`,
    pt: (p) => `o arquivo ${s(p.path)} esta no pacote mas nao foi declarado em "assets"`,
  },
  asset_file_missing: {
    en: (p) => `asset file ${s(p.path)} is not in the package`,
    pt: (p) => `o arquivo do asset ${s(p.path)} nao esta no pacote`,
  },
  image_unreadable: {
    en: (p) => `${s(p.path)} is not a readable PNG, JPEG or WebP image`,
    pt: (p) => `${s(p.path)} nao e uma imagem PNG, JPEG ou WebP legivel`,
  },
  image_type_mismatch: {
    en: (p) => `declared media_type ${p.declared} but the file is ${p.actual}`,
    pt: (p) => `media_type declarado ${p.declared} mas o arquivo e ${p.actual}`,
  },
  ext_media_mismatch: {
    en: (p) => `file extension of ${s(p.path)} does not match media_type ${p.declared}`,
    pt: (p) => `a extensao de ${s(p.path)} nao combina com o media_type ${p.declared}`,
  },
  image_size_mismatch: {
    en: (p) => `declared size ${p.declared} px but the image is ${p.actual} px`,
    pt: (p) => `tamanho declarado ${p.declared} px mas a imagem tem ${p.actual} px`,
  },
  images_not_checked: {
    en: () => 'no images/ folder found: image files, types and sizes were not checked',
    pt: () => 'sem pasta images/: arquivos, tipos e tamanhos das imagens nao foram conferidos',
  },
  // zod
  z_invalid_type: {
    en: (p) =>
      p.received === 'undefined' ? `required field is missing` : `expected ${p.expected}, got ${p.received}`,
    pt: (p) =>
      p.received === 'undefined' ? `campo obrigatorio ausente` : `esperado ${p.expected}, recebido ${p.received}`,
  },
  z_invalid_literal: {
    en: (p) => `must be exactly ${s(p.expected)}`,
    pt: (p) => `deve ser exatamente ${s(p.expected)}`,
  },
  z_invalid_enum: {
    en: (p) => `${s(p.received)} is not one of ${list(p.options)} (lowercase, exact)`,
    pt: (p) => `${s(p.received)} nao esta entre ${list(p.options)} (minusculo, exato)`,
  },
  z_union_discriminator: {
    en: (p) => `unknown block type; expected one of ${list(p.options)}`,
    pt: (p) => `tipo de bloco desconhecido; esperado um de ${list(p.options)}`,
  },
  z_unrecognized_keys: {
    en: (p) => `unknown field ${list(p.keys)} (the format is strict, no extra fields)`,
    pt: (p) => `campo desconhecido ${list(p.keys)} (o formato e estrito, sem campos extras)`,
  },
  forbidden_stat_field: {
    en: (p) => `${list(p.keys)} is not allowed: monster HP, AC and initiative come from the compendium, never from the file`,
    pt: (p) => `${list(p.keys)} nao e permitido: PV, CA e iniciativa vem do compendio, nunca do arquivo`,
  },
  z_too_small: {
    en: (p) =>
      p.type === 'string'
        ? `text is too short (minimum ${p.min} characters)`
        : p.type === 'array'
          ? `needs at least ${p.min} item(s)`
          : `must be at least ${p.min}`,
    pt: (p) =>
      p.type === 'string'
        ? `texto curto demais (minimo ${p.min} caracteres)`
        : p.type === 'array'
          ? `precisa de pelo menos ${p.min} item(ns)`
          : `deve ser no minimo ${p.min}`,
  },
  z_too_big: {
    en: (p) =>
      p.type === 'string'
        ? `text is too long (maximum ${p.max} characters)`
        : p.type === 'array'
          ? `too many items (maximum ${p.max})`
          : `must be at most ${p.max}`,
    pt: (p) =>
      p.type === 'string'
        ? `texto longo demais (maximo ${p.max} caracteres)`
        : p.type === 'array'
          ? `itens demais (maximo ${p.max})`
          : `deve ser no maximo ${p.max}`,
  },
  z_other: { en: (p) => String(p.message), pt: (p) => String(p.message) },
  // cross checks
  duplicate_key: {
    en: (p) => `duplicate ${p.kind} ${s(p.key)} (first used at ${p.first})`,
    pt: (p) => `${p.kind} duplicado ${s(p.key)} (primeiro uso em ${p.first})`,
  },
  ref_missing: {
    en: (p) => `${p.kind} ${s(p.key)} does not exist`,
    pt: (p) => `${p.kind} ${s(p.key)} nao existe`,
  },
  ref_wrong_use: {
    en: (p) => `asset ${s(p.key)} has use ${s(p.use)} but ${list(p.expected)} is required here`,
    pt: (p) => `o asset ${s(p.key)} tem use ${s(p.use)} mas aqui precisa ser ${list(p.expected)}`,
  },
  ref_without_book: {
    en: (p) => `${p.kind} ${s(p.key)} points to the Book, but the package has no book.json`,
    pt: (p) => `${p.kind} ${s(p.key)} aponta para o Book, mas o pacote nao tem book.json`,
  },
  levels_order: {
    en: () => '"min" must not be greater than "max"',
    pt: () => '"min" nao pode ser maior que "max"',
  },
  grid_offset: {
    en: (p) => `offset (${p.value}) must be smaller than cell_size_px (${p.cell}); normalize with offset mod cell size`,
    pt: (p) => `offset (${p.value}) deve ser menor que cell_size_px (${p.cell}); normalize com offset mod tamanho da celula`,
  },
  grid_cols: {
    en: (p) => `expected ${p.expected} columns for a ${p.width} px map (offset ${p.offset}, cell ${p.cell}), found ${p.found}`,
    pt: (p) => `esperado ${p.expected} colunas para mapa de ${p.width} px (offset ${p.offset}, celula ${p.cell}), encontrado ${p.found}`,
  },
  grid_rows: {
    en: (p) => `expected ${p.expected} rows for a ${p.height} px map (offset ${p.offset}, cell ${p.cell}), found ${p.found}`,
    pt: (p) => `esperado ${p.expected} linhas para mapa de ${p.height} px (offset ${p.offset}, celula ${p.cell}), encontrado ${p.found}`,
  },
  out_of_grid: {
    en: (p) => `cell [${p.col}, ${p.row}] is outside the ${p.cols}x${p.rows} grid`,
    pt: (p) => `a celula [${p.col}, ${p.row}] esta fora da grade ${p.cols}x${p.rows}`,
  },
  point_out_of_grid: {
    en: (p) => `point [${p.x}, ${p.y}] is outside the map: x goes from 0 to ${p.cols} and y from 0 to ${p.rows}`,
    pt: (p) => `o ponto [${p.x}, ${p.y}] esta fora do mapa: x vai de 0 a ${p.cols} e y de 0 a ${p.rows}`,
  },
  door_over_wall: {
    en: (p) => `this ${p.kind} lies over the wall ${p.wall}, which still blocks it; split the wall so it leaves the opening free`,
    pt: (p) => `esta ${p.kind} esta sobre a parede ${p.wall}, que continua bloqueando; divida a parede para deixar o vao livre`,
  },
  door_detached: {
    en: (p) => `this ${p.kind} has a loose end at [${p.x}, ${p.y}]: no wall touches it, so sight and movement go around it`,
    pt: (p) => `esta ${p.kind} tem uma ponta solta em [${p.x}, ${p.y}]: nenhuma parede encosta nela, entao da para contornar`,
  },
  unreachable: {
    en: (p) => `cell [${p.col}, ${p.row}] is walled off from the cells revealed at the start: no door or opening leads to it`,
    pt: (p) => `a celula [${p.col}, ${p.row}] esta murada em relacao as celulas reveladas no inicio: nenhuma porta ou vao leva ate ela`,
  },
  sound_theme_unknown: {
    en: (p) => `${s(p.theme)} is not a sound theme of the table, so nothing will play (list in app/src/lib/soundThemes.ts)`,
    pt: (p) => `${s(p.theme)} nao e um tema sonoro da mesa, entao nada vai tocar (lista em app/src/lib/soundThemes.ts)`,
  },
  dark_without_light: {
    en: () => 'the scene is dark and has no light: characters without darkvision or a torch see nothing',
    pt: () => 'a cena e escura e nao tem luz: personagem sem visao no escuro nem tocha nao ve nada',
  },
  token_out_of_grid: {
    en: (p) =>
      `${p.size} footprint (${p.footprint}x${p.footprint}) at [${p.col}, ${p.row}] does not fit the ${p.cols}x${p.rows} grid`,
    pt: (p) =>
      `a pegada ${p.size} (${p.footprint}x${p.footprint}) em [${p.col}, ${p.row}] nao cabe na grade ${p.cols}x${p.rows}`,
  },
  fog_rect_order: {
    en: () => 'rect must satisfy col0 <= col1 and row0 <= row1',
    pt: () => 'o retangulo deve ter col0 <= col1 e row0 <= row1',
  },
  tokens_overlap: {
    en: (p) => `cell [${p.col}, ${p.row}] is also used by ${p.other}`,
    pt: (p) => `a celula [${p.col}, ${p.row}] tambem e usada por ${p.other}`,
  },
  limit_exceeded: {
    en: (p) => `${p.what}: ${p.count} is over the limit of ${p.max}`,
    pt: (p) => `${p.what}: ${p.count} passa do limite de ${p.max}`,
  },
  encounter_token_scene: {
    en: (p) => `token ${s(p.key)} is not in scene ${s(p.scene)}`,
    pt: (p) => `o token ${s(p.key)} nao esta na cena ${s(p.scene)}`,
  },
  prefix_not_listed: {
    en: (p) => `slug ${s(p.slug)} uses prefix ${s(p.prefix)}, not listed in adventure.compendium_prefixes (${list(p.allowed)})`,
    pt: (p) => `o slug ${s(p.slug)} usa o prefixo ${s(p.prefix)}, que nao esta em adventure.compendium_prefixes (${list(p.allowed)})`,
  },
  book_adventure_mismatch: {
    en: (p) => `book.adventure ${s(p.found)} must equal adventure.slug ${s(p.expected)}`,
    pt: (p) => `book.adventure ${s(p.found)} deve ser igual a adventure.slug ${s(p.expected)}`,
  },
  section_first_level: {
    en: () => 'the first section must be level 1',
    pt: () => 'a primeira secao deve ser nivel 1',
  },
  section_level_jump: {
    en: (p) => `level jumps from ${p.prev} to ${p.level}; levels can rise only one at a time`,
    pt: (p) => `o nivel pula de ${p.prev} para ${p.level}; o nivel so pode subir de um em um`,
  },
  link_kind_unknown: {
    en: (p) => `link kind ${s(p.kind)} is not valid (compendium kinds, scene, encounter or section)`,
    pt: (p) => `o tipo de link ${s(p.kind)} nao e valido (tipos do compendio, scene, encounter ou section)`,
  },
  link_bad_target: {
    en: (p) => `link target ${s(p.target)} is not a valid ${p.expected}`,
    pt: (p) => `o alvo do link ${s(p.target)} nao e ${p.expected} valido`,
  },
  external_url: {
    en: (p) => `external URL ${s(p.url)} is not allowed; images go by asset id, links by [[kind:slug|Name]]`,
    pt: (p) => `URL externa ${s(p.url)} nao e permitida; imagens vao por id de asset, links por [[tipo:slug|Nome]]`,
  },
  unsafe_markup: {
    en: (p) => `${p.what} is not supported and will show as plain text`,
    pt: (p) => `${p.what} nao e suportado e aparece como texto simples`,
  },
  version_note: {
    en: (p) => String(p.message),
    pt: (p) => String(p.message),
  },
};

export function formatFormat(id: string, lang: Lang): string | undefined {
  return FORMATS[id]?.[lang] ?? CUSTOM[id]?.[lang];
}

export function describe(i: Issue, lang: Lang = 'en'): string {
  if (i.code === 'z_format') {
    return formatFormat(String(i.params.format), lang) ?? String(i.params.format);
  }
  if (i.code === 'z_custom') {
    return formatFormat(String(i.params.message), lang) ?? String(i.params.message);
  }
  const t = T[i.code];
  return t ? t[lang](i.params) : `${i.code} ${JSON.stringify(i.params)}`;
}

export function formatIssue(i: Issue, lang: Lang = 'en'): string {
  const where = i.path ? `${i.file} ${i.path}` : i.file;
  const tag = i.severity === 'error' ? 'ERROR' : 'WARN ';
  return `${tag} ${where}: ${describe(i, lang)} (code ${i.code})`;
}
