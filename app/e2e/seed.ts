import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/database.types';
import { fetchExisting, writePlan } from '../src/lib/compendium/importIo';
import { extractRecords, planImport, slugsToLookup, type PackInfo } from '../src/lib/compendium/importPlan';
import type { CompendiumKind } from '../src/lib/compendium/kinds';
import { BRIGHT_MAP, CAMPAIGN, DARK_MAP, DM, OTHER_CAMPAIGN, PASSWORD, PLAYER, ROGUE, WIZARD } from './ids';
import { localStack } from './local';
import { floorPng } from './png';

/**
 * Fills a LOCAL Supabase with the test campaign: two users, two maps, two characters and the SRD
 * compendium. Running it again resets the test campaign. `npx tsx e2e/seed.ts`
 */
const SRD_PACK = '5d2a0000-0000-4000-8000-000000000001';
const FILES: [string, CompendiumKind][] = [
  ['class', 'class'], ['subclass', 'subclass'], ['species', 'species'], ['background', 'background'],
  ['feat', 'feat'], ['items', 'item'], ['spells', 'spell'], ['monsters', 'monster'],
];

/** The books folder too (`--books`): a private pack of the test campaign, for the edition and book filters. */
const BOOKS_PACK = '5d2a0000-0000-4000-8000-0000000000b0';
const BOOK_FILES: [string, CompendiumKind][] = [['classes', 'class'], ['species', 'species'], ['backgrounds', 'background'], ['spells', 'spell']];

async function main() {
  const local = localStack();
  const sql = (text: string) =>
    execFileSync('psql', [local.dbUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-1', '-f', '-'], { input: text, stdio: ['pipe', 'inherit', 'inherit'] });
  const db = createClient<Database>(local.url, local.serviceKey, { auth: { persistSession: false } });

  // Sign-up only accepts Google accounts, so the two users are written straight into auth.users.
  const users = [DM, PLAYER]
    .map(
      (u) => `
    insert into public.site_invites (email) values ('${u.email}') on conflict do nothing;
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}',
        extensions.crypt('${PASSWORD}', extensions.gen_salt('bf')), now(), '{"provider":"google","providers":["google"]}', '{}', now(), now(), '', '', '', '')
      on conflict (id) do nothing;
    update public.profiles set display_name = '${u.name}', username_set = true where id = '${u.id}';`,
    )
    .join('\n');
  sql(`${users}
    update public.profiles set is_site_admin = true where id = '${DM.id}';
    delete from public.campaigns where dm_user_id = '${DM.id}';
    delete from public.library_characters where owner_user_id in ('${DM.id}', '${PLAYER.id}');`);

  const load = async (path: string, kind: CompendiumKind, pack: PackInfo) => {
    const text = readFileSync(join(__dirname, `../supabase/seed-data/${path}.json`), 'utf8');
    const { records, fatal } = extractRecords(text, Buffer.byteLength(text), kind);
    if (fatal) throw new Error(`${path}: ${fatal}`);
    const existing = await fetchExisting(db, slugsToLookup(records, pack));
    const plan = planImport({ records, pack, existing, allowMove: false, userId: DM.id, now: new Date().toISOString() });
    const res = await writePlan(db, plan, () => {});
    if (res.error) throw new Error(`${path}: ${res.error.message}`);
    if (plan.counts.invalid || plan.counts.conflict) console.warn(`${path}: ${plan.counts.invalid} invalid, ${plan.counts.conflict} conflicts`);
  };
  for (const [file, kind] of FILES) await load(file, kind, { id: SRD_PACK, slug: 'srd-5-2-1', slug_prefix: '', edition: '2024' });
  const books = process.argv.includes('--books');
  if (books) {
    sql(`insert into public.compendium_packs (id, slug, name, license, visibility, slug_prefix)
      values ('${BOOKS_PACK}', 'books', 'Books', 'personal-copy', 'campaigns', 'bk_') on conflict do nothing;`);
    for (const [file, kind] of BOOK_FILES) await load(`books/${file}`, kind, { id: BOOKS_PACK, slug: 'books', slug_prefix: 'bk_', edition: '2024' });
  }

  for (const [name, a, b] of [
    ['bright', [196, 178, 142], [184, 165, 128]],
    ['dark', [104, 108, 120], [92, 96, 108]],
  ] as [string, number[], number[]][]) {
    const { error } = await db.storage.from('maps').upload(`${CAMPAIGN}/${name}.png`, floorPng(20, 14, 64, a, b), { contentType: 'image/png', upsert: true });
    if (error) throw error;
  }

  const slots = (id: string, max: number[]) => max.map((n, i) => `('${id}', ${i + 1}, ${n}, 0)`).join(', ');
  const spells = ['fire-bolt', 'magic-missile', 'scorching-ray', 'fireball', 'cure-wounds', 'false-life', 'hold-person', 'acid-arrow', 'web'];
  sql(`
    insert into public.campaigns (id, name, dm_user_id) values
      ('${CAMPAIGN}', 'Mesa de teste', '${DM.id}'), ('${OTHER_CAMPAIGN}', 'Outra mesa', '${DM.id}');
    insert into public.campaign_members (campaign_id, user_id, role) values
      ('${CAMPAIGN}', '${PLAYER.id}', 'player'), ('${OTHER_CAMPAIGN}', '${PLAYER.id}', 'player');
    insert into public.maps (id, campaign_id, name, image_path, grid_cols, grid_rows, grid_cell_size_px, fog_enabled, ambient_light, require_move_approval, created_by, created_at) values
      ('${BRIGHT_MAP}', '${CAMPAIGN}', 'Patio claro', '${CAMPAIGN}/bright.png', 20, 14, 64, false, 'bright', false, '${DM.id}', now()),
      ('${DARK_MAP}', '${CAMPAIGN}', 'Cripta escura', '${CAMPAIGN}/dark.png', 20, 14, 64, false, 'dark', false, '${DM.id}', now() + interval '1 second');
    insert into public.characters (id, campaign_id, owner_user_id, created_by, name, race, class, level, background, str_score, dex_score, con_score, int_score, wis_score, cha_score,
        hit_points_max, hit_points_current, hit_dice, spellcasting_ability, saving_throw_proficiencies, skill_proficiencies, senses, attacks) values
      ('${WIZARD}', '${CAMPAIGN}', '${PLAYER.id}', '${PLAYER.id}', 'Miralda', 'Elf', 'Wizard', 5, 'Sage', 8, 14, 14, 18, 12, 10, 32, 32, '5d6', 'int',
        '["int","wis"]', '{"arcana":"proficient","history":"proficient"}', '{"darkvision":60}', '[]'),
      ('${ROGUE}', '${CAMPAIGN}', '${PLAYER.id}', '${PLAYER.id}', 'Tobin', 'Halfling', 'Rogue', 5, 'Criminal', 14, 18, 12, 10, 12, 12, 33, 33, '5d8', null,
        '["dex","int"]', '{"stealth":"proficient"}', '{}', '[]');
    insert into public.character_items (character_id, item_slug, quantity, equipped) values
      ('${WIZARD}', 'srd_quarterstaff', 1, true), ('${ROGUE}', 'srd_dagger', 2, true), ('${ROGUE}', 'srd_shortsword', 1, true), ('${ROGUE}', 'srd_leather-armor', 1, true);
    insert into public.character_spells (character_id, spell_slug) values ${spells.map((s) => `('${WIZARD}', '${s}')`).join(', ')};
    insert into public.character_spell_slots (character_id, level, max, used) values ${slots(WIZARD, [4, 3, 2])};
    insert into public.tokens (map_id, campaign_id, kind, label, monster_slug, character_id, owner_user_id, creature_size, grid_col, grid_row, created_by, created_at)
      select m.id, '${CAMPAIGN}', t.kind, t.label, t.slug, t.char_id::uuid, t.owner::uuid, t.size, t.col, t.row, '${DM.id}', now() + t.n * interval '1 second'
      from (values ('${BRIGHT_MAP}'::uuid), ('${DARK_MAP}'::uuid)) m(id)
      cross join (values
        (1, 'player', 'Miralda', null, '${WIZARD}', '${PLAYER.id}', 'medium', 4, 6),
        (2, 'player', 'Tobin', null, '${ROGUE}', '${PLAYER.id}', 'small', 4, 8),
        (3, 'monster', 'Goblin A', 'goblin-warrior', null, null, 'small', 9, 6),
        (4, 'monster', 'Goblin B', 'goblin-warrior', null, null, 'small', 10, 7),
        (5, 'monster', 'Goblin C', 'goblin-warrior', null, null, 'small', 9, 8)
      ) t(n, kind, label, slug, char_id, owner, size, col, row);`);
  if (books) sql(`insert into public.compendium_pack_campaigns (pack_id, campaign_id) values ('${BOOKS_PACK}', '${CAMPAIGN}');`);
  console.log('Seeded the local test campaign.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
