-- pgTAP tests: adventures A2 (private storage, hidden maps, additive installer).
-- Run with: npx supabase test db
-- The two JSON documents below are copies of docs/adventure-templates/adventure.json and
-- book.json (the synthetic example). src/lib/adventures/pgtapFixture.test.ts fails when they
-- drift: refresh by pasting the files between the dollar-quote markers.
-- Mutation notes (each was applied by hand to install_adventure() and caught by this file):
--   removing the Book slug ownership check                    -> tests "a Book slug owned by another install is refused";
--   comparing versions as text instead of integer arrays       -> test "a downgrade leaves the install metadata alone";
--   dropping the campaign filter on the map existence check    -> test "a scene target in another campaign is treated as gone".
-- Earlier phase-A2 mutations (a reinstall moving, re-hiding or recreating what the GM changed)
-- are covered by section 4.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(141);

-- Fixtures ------------------------------------------------------------------
-- d1 = GM of c1 and c3   p1 = player of c1   d2 = GM of c2   p2 = player of c2 only
-- pack "bk_" is linked to c3 only: d1 can read it, c1 is not linked.
insert into public.site_invites (email) values ('d1@example.test'), ('p1@example.test'), ('d2@example.test'), ('p2@example.test');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test', '{"provider":"google"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test', '{"provider":"google"}');
insert into public.campaigns (id, name, dm_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'Campaign one', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Campaign two', '00000000-0000-0000-0000-0000000000d2'),
  ('00000000-0000-0000-0000-0000000000c3', 'Campaign three', '00000000-0000-0000-0000-0000000000d1');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a2', 'player');

insert into public.compendium_packs (id, slug, name, license, visibility, slug_prefix) values
  ('5d2a0000-0000-4000-8000-0000000000b1', 'bk-pack', 'Book pack', 'personal-copy', 'campaigns', 'bk_');
insert into public.compendium_pack_campaigns (pack_id, campaign_id) values
  ('5d2a0000-0000-4000-8000-0000000000b1', '00000000-0000-0000-0000-0000000000c3');
insert into public.compendium_monsters (slug, name, size, armor_class, hit_points, pack_id) values
  ('skeleton', 'Skeleton', 'medium', 14, 13, '5d2a0000-0000-4000-8000-000000000001'),
  ('ghoul', 'Ghoul', 'medium', 12, 22, '5d2a0000-0000-4000-8000-000000000001'),
  ('giant-rat', 'Giant Rat', 'small', 12, 7, '5d2a0000-0000-4000-8000-000000000001'),
  ('zombie', 'Zombie', 'medium', 8, 22, '5d2a0000-0000-4000-8000-000000000001'),
  ('priest-acolyte', 'Priest Acolyte', 'medium', 13, 27, '5d2a0000-0000-4000-8000-000000000001'),
  ('bk_ghoul', 'Book Ghoul', 'large', 12, 22, '5d2a0000-0000-4000-8000-0000000000b1');

select set_config('fx.adv', $adv${
 "$schema": "./adventure.schema.json",
 "format": "dnd-vtt-adventure",
 "schema_version": 1,
 "adventure": {
  "slug": "homebrew_cripta-do-sino",
  "title": "A Cripta do Sino Rachado",
  "edition": "2024",
  "source": "HB",
  "license": "own",
  "attribution": "Aventura homebrew de exemplo escrita do zero para o formato de pacote. Monstros por slug do SRD 5.2.1 (CC-BY-4.0).",
  "version": "1.0.0",
  "summary": "Uma capela abandonada esconde uma cripta onde um carnical guarda o sino rachado que tirou o sono da vila.",
  "levels": {
   "min": 1,
   "max": 2
  },
  "starting_scene": "capela",
  "compendium_prefixes": [
   ""
  ],
  "converter": {
   "name": "gerador-exemplo",
   "version": "0.1.0"
  }
 },
 "assets": [
  {
   "id": "map-capela",
   "path": "images/maps/capela.webp",
   "media_type": "image/webp",
   "width": 1400,
   "height": 1000,
   "use": "map"
  },
  {
   "id": "map-cripta",
   "path": "images/maps/cripta.webp",
   "media_type": "image/webp",
   "width": 1050,
   "height": 840,
   "use": "map"
  },
  {
   "id": "token-tobias",
   "path": "images/tokens/irmao-tobias.png",
   "media_type": "image/png",
   "width": 280,
   "height": 280,
   "use": "token"
  },
  {
   "id": "ilustracao-sino",
   "path": "images/book/sino-rachado.jpg",
   "media_type": "image/jpeg",
   "width": 900,
   "height": 600,
   "use": "book-image"
  },
  {
   "id": "handout-carta-abade",
   "path": "images/handouts/carta-do-abade.jpg",
   "media_type": "image/jpeg",
   "width": 800,
   "height": 1100,
   "use": "handout"
  }
 ],
 "scenes": [
  {
   "key": "capela",
   "name": "Capela do Sino",
   "map": {
    "asset": "map-capela"
   },
   "grid": {
    "type": "square",
    "cell_size_px": 70,
    "offset_x_px": 0,
    "offset_y_px": 0,
    "cols": 20,
    "rows": 15
   },
   "fog": {
    "enabled": true,
    "revealed_rects": [
     [
      0,
      10,
      5,
      14
     ]
    ]
   },
   "lighting": {
    "ambient": "dim"
   },
   "notes": {
    "intro_md": "Os personagens entram pela porta lateral, no canto inferior esquerdo. O **Irmao Tobias** espera por eles com uma lanterna.",
    "purpose_md": "Apresentar o problema (o sino toca sozinho a noite) e levar o grupo ate o alcapao da sacristia.",
    "outcomes_md": "- O grupo acha o alcapao: va para [[scene:cripta|A Cripta]].\n- O grupo acorda os esqueletos da nave: combate curto, sem encontro preparado."
   },
   "book_section": "cap-2-capela",
   "pins": [
    {
     "key": "altar",
     "name": "Altar partido",
     "cell": [
      10,
      2
     ],
     "note_md": "Teste de Sabedoria (Religiao) CD 12 revela o simbolo do abade."
    },
    {
     "key": "alcapao",
     "name": "Alcapao da sacristia",
     "cell": [
      16,
      12
     ],
     "note_md": "Escondido sob um tapete. Investigacao CD 13.",
     "book_section": "cap-2-alcapao"
    }
   ],
   "tokens": [
    {
     "key": "irmao-tobias",
     "kind": "npc",
     "monster_slug": "priest-acolyte",
     "label": "Irmao Tobias",
     "color": "#3b82f6",
     "positions": [
      [
       3,
       11
      ]
     ],
     "visible_to_players": true,
     "gm_note": "Sabe do alcapao mas tem medo de descer. Pede ajuda sem contar tudo.",
     "image": "token-tobias"
    },
    {
     "key": "esqueletos-nave",
     "kind": "monster",
     "monster_slug": "skeleton",
     "label": "Esqueleto",
     "positions": [
      [
       10,
       4
      ],
      [
       12,
       4
      ]
     ],
     "gm_note": "Levantam se alguem tocar no altar."
    }
   ]
  },
  {
   "key": "cripta",
   "name": "A Cripta",
   "map": {
    "asset": "map-cripta"
   },
   "grid": {
    "type": "square",
    "cell_size_px": 70,
    "offset_x_px": 35,
    "offset_y_px": 0,
    "cols": 15,
    "rows": 12
   },
   "fog": {
    "enabled": true,
    "revealed_cells": [
     [
      0,
      5
     ],
     [
      0,
      6
     ]
    ]
   },
   "lighting": {
    "ambient": "dark"
   },
   "notes": {
    "intro_md": "A escada da sacristia desce ate a borda oeste da cripta. Escuridao total.",
    "purpose_md": "Combate principal e a revelacao do sino rachado.",
    "outcomes_md": "Com o carnical derrotado, o sino para de tocar. Leia [[section:cap-3-desfecho|Desfecho]]."
   },
   "book_section": "cap-3-cripta",
   "pins": [
    {
     "key": "sino",
     "name": "Sino rachado",
     "cell": [
      12,
      9
     ]
    }
   ],
   "tokens": [
    {
     "key": "carnical",
     "kind": "monster",
     "monster_slug": "ghoul",
     "label": "Carnical",
     "positions": [
      [
       7,
       5
      ]
     ],
     "gm_note": "Ataca quem segurar luz primeiro."
    },
    {
     "key": "ratos",
     "kind": "monster",
     "monster_slug": "giant-rat",
     "label": "Rato gigante",
     "positions": [
      [
       2,
       2
      ],
      [
       3,
       2
      ],
      [
       2,
       3
      ]
     ]
    },
    {
     "key": "sino-rachado",
     "kind": "custom",
     "label": "Sino rachado",
     "size": "medium",
     "color": "#a3a3a3",
     "positions": [
      [
       12,
       9
      ]
     ],
     "gm_note": "Objeto. Tocar o sino causa a condicao Frightened ate o fim do proximo turno (salvaguarda de Sabedoria CD 11)."
    }
   ]
  }
 ],
 "encounters": [
  {
   "key": "emboscada-na-cripta",
   "name": "Emboscada na cripta",
   "scene": "cripta",
   "difficulty": "Moderada para 4 personagens de nivel 1 (estimativa do autor)",
   "tokens": [
    "carnical",
    "ratos"
   ],
   "reinforcements": [
    {
     "monster_slug": "zombie",
     "label": "Zumbi",
     "positions": [
      [
       13,
       1
      ]
     ]
    }
   ],
   "notes_md": "O zumbi so entra na segunda rodada, saindo do nicho nordeste.",
   "book_section": "cap-3-cripta"
  }
 ]
}$adv$, true);
select set_config('fx.book', $bk${
 "$schema": "./book.schema.json",
 "format": "dnd-vtt-book",
 "schema_version": 1,
 "book": {
  "slug": "homebrew_cripta-do-sino-livro",
  "adventure": "homebrew_cripta-do-sino",
  "title": "A Cripta do Sino Rachado - Livro do Mestre",
  "edition": "2024",
  "source": "HB",
  "license": "own",
  "attribution": "Texto homebrew de exemplo escrito do zero. Monstros, magias e itens citados pelo slug do SRD 5.2.1 (CC-BY-4.0).",
  "version": "1.0.0"
 },
 "sections": [
  {
   "id": "cap-1-introducao",
   "title": "Capítulo 1: Introdução",
   "level": 1,
   "blocks": [
    {
     "type": "markdown",
     "md": "Há três noites o sino da capela abandonada de Vila Cinza toca sozinho à meia-noite. Quem escuta acorda com um gosto de terra na boca.\n\nEsta aventura é para **4 personagens de nível 1**. Ela tem duas cenas: [[scene:capela|Capela do Sino]] e [[scene:cripta|A Cripta]].\n\n### O que o mestre precisa saber\n\n- Um [[monster:ghoul|Ghoul]] se instalou na cripta e usa o sino para atrair vítimas.\n- O Irmão Tobias usa a magia [[spell:light|Light]] para iluminar a nave, mas tem medo de descer.\n- Uma [[item:srd_lantern-hooded|Hooded Lantern]] fica pendurada na entrada da sacristia."
    },
    {
     "type": "markdown",
     "md": "| Noite | O que acontece |\n|---|---|\n| 1 | O sino toca uma vez. |\n| 2 | O sino toca três vezes e um cão some. |\n| 3 | O sino toca sem parar até o amanhecer. |"
    },
    {
     "type": "read_aloud",
     "md": "A neblina cobre a estrada até a capela. Lá em cima, sem vento nenhum, o sino balança devagar.",
     "shareable": true
    }
   ]
  },
  {
   "id": "cap-1-ganchos",
   "title": "Ganchos",
   "level": 2,
   "blocks": [
    {
     "type": "markdown",
     "md": "1. O prefeito oferece 50 PO para calar o sino.\n2. Um dos personagens sonhou com a cripta.\n3. O Irmão Tobias pede ajuda na taverna."
    }
   ]
  },
  {
   "id": "cap-2-capela",
   "title": "Capítulo 2: A Capela",
   "level": 1,
   "scene": "capela",
   "blocks": [
    {
     "type": "read_aloud",
     "md": "Bancos quebrados apontam para um altar partido ao meio. O cheiro de vela velha se mistura ao de terra molhada.",
     "shareable": true
    },
    {
     "type": "markdown",
     "md": "Dois [[monster:skeleton|Skeletons]] estão deitados entre os bancos da nave. Eles se levantam se alguém tocar no altar.\n\n_Dica de mesa:_ revele a nave inteira só quando o grupo passar da coluna central."
    },
    {
     "type": "image",
     "asset": "ilustracao-sino",
     "caption": "O sino rachado visto da escada da torre.",
     "shareable": true
    }
   ]
  },
  {
   "id": "cap-2-alcapao",
   "title": "O alçapão da sacristia",
   "level": 2,
   "scene": "capela",
   "blocks": [
    {
     "type": "markdown",
     "md": "O alçapão fica sob um tapete puído. Um teste de Inteligência (Investigação) CD 13 o encontra. Um [[item:srd_crowbar|Crowbar]] dá vantagem para abrir a tampa emperrada."
    },
    {
     "type": "handout",
     "key": "carta-do-abade",
     "title": "Carta do abade",
     "md": "_A quem achar esta carta:_ não toquem o sino. O que dorme embaixo dele acorda com o som.",
     "asset": "handout-carta-abade",
     "shareable": true
    }
   ]
  },
  {
   "id": "cap-3-cripta",
   "title": "Capítulo 3: A Cripta",
   "level": 1,
   "scene": "cripta",
   "blocks": [
    {
     "type": "read_aloud",
     "md": "A escada termina num corredor de nichos. No fundo, algo raspa a pedra num ritmo lento.",
     "shareable": true
    },
    {
     "type": "markdown",
     "md": "Use o encontro [[encounter:emboscada-na-cripta|Emboscada na cripta]]. O [[monster:ghoul|Ghoul]] ataca primeiro quem carrega luz. Os [[monster:giant-rat|Giant Rats]] cercam o último da fila.\n\nQuem tocar o sino faz uma salvaguarda de Sabedoria CD 11 ou fica com a condição [[condition:frightened|Frightened]] até o fim do próximo turno."
    }
   ]
  },
  {
   "id": "cap-3-desfecho",
   "title": "Desfecho",
   "level": 2,
   "scene": "cripta",
   "blocks": [
    {
     "type": "markdown",
     "md": "Com o carnical derrotado, o sino para. No nicho do abade há uma [[item:potion-of-healing|Potion of Healing]] e 30 PO.\n\nSe o grupo fugiu, volte a [[section:cap-1-introducao|Introdução]] e avance uma noite na tabela."
    }
   ]
  }
 ]
}$bk$, true);

create function public.t_adv() returns jsonb language sql as $$ select current_setting('fx.adv')::jsonb $$;
create function public.t_book() returns jsonb language sql as $$ select current_setting('fx.book')::jsonb $$;
-- The upload result the browser would send: one entry per declared asset, hash = fake hex.
create function public.t_assets(p_campaign uuid, p_adv jsonb) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object(
    'id', a ->> 'id',
    'storage_path', p_campaign || '/' || (p_adv #>> '{adventure,slug}') || '/'
      || case when a ->> 'use' in ('map', 'token') then 'table' else 'gm' end || '/'
      || md5(a ->> 'id') || md5('x' || (a ->> 'id')) || '.' || (case a ->> 'media_type'
           when 'image/png' then 'png' when 'image/webp' then 'webp' else 'jpg' end),
    'area', case when a ->> 'use' in ('map', 'token') then 'table' else 'gm' end,
    'media_type', a ->> 'media_type', 'width', a -> 'width', 'height', a -> 'height'))
  from jsonb_array_elements(p_adv -> 'assets') a
$$;
create function public.t_install(p_campaign uuid, p_adv jsonb, p_book jsonb) returns jsonb language sql as $$
  select public.install_adventure(p_campaign, p_adv, p_book, public.t_assets(p_campaign, p_adv))
$$;
create function public.t_set(p_doc jsonb, p_path text[], p_val jsonb) returns jsonb language sql as $$
  select jsonb_set(p_doc, p_path, p_val)
$$;

-- 1. Structure (postgres) --------------------------------------------------------
select is((select public from storage.buckets where id = 'adventure-assets'), false, 'bucket adventure-assets is private');
select is((select file_size_limit from storage.buckets where id = 'adventure-assets'), 20971520::bigint, 'bucket limit is 20 MB');
select is((select allowed_mime_types from storage.buckets where id = 'adventure-assets'),
  array['image/png', 'image/jpeg', 'image/webp'], 'bucket accepts png, jpeg and webp only');
select is((select public from storage.buckets where id = 'maps'), true, 'bucket maps is still public');
select is((select prosecdef from pg_proc where oid = 'public.install_adventure(uuid,jsonb,jsonb,jsonb)'::regprocedure),
  false, 'install_adventure is SECURITY INVOKER');
select is((select array_agg(proname::text order by proname) from pg_proc
            where pronamespace = 'public'::regnamespace and prosecdef
              and (proname like 'adventure%' or proname like 'install%' or proname like 'book%')),
  array['adventure_asset_readable']::text[], 'adventure_asset_readable is the only new SECURITY DEFINER function');
select ok((select 'search_path=public' = any (proconfig) from pg_proc
  where oid = 'public.adventure_asset_readable(text)'::regprocedure), 'adventure_asset_readable pins search_path');
select ok(not has_function_privilege('anon', 'public.install_adventure(uuid,jsonb,jsonb,jsonb)', 'execute'), 'anon cannot execute install_adventure');
select ok(not has_function_privilege('anon', 'public.adventure_asset_readable(text)', 'execute'), 'anon cannot execute adventure_asset_readable');
select ok(has_function_privilege('authenticated', 'public.install_adventure(uuid,jsonb,jsonb,jsonb)', 'execute'), 'authenticated can execute install_adventure');
select ok(not has_table_privilege('anon', 'public.book_sections', 'select'), 'anon has no access to book_sections');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'maps' and policyname = 'members can see campaign maps'),
  0, 'old maps read policy is gone');
select is((select array_agg(policyname::text order by policyname) from pg_policies where schemaname = 'storage' and tablename = 'objects'
            and policyname like 'adventure assets%'),
  array['adventure assets dm delete', 'adventure assets dm insert', 'adventure assets dm update', 'adventure assets read']::text[],
  'four adventure storage policies');
select is((select count(*)::int from pg_indexes where indexname in ('maps_adventure_image_idx', 'tokens_adventure_image_idx')),
  2, 'partial indexes for the storage policy lookups exist');
select is((select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname like 'adventure_chk_%' and prosecdef),
  0, 'the validation helpers are SECURITY INVOKER');

-- 2. The DM installs the example --------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);

create temp table rep1 as select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(), public.t_book()) r;
select is((select r -> 'created' from rep1), '{"scenes":2,"tokens":8,"encounters":1,"sections":6}'::jsonb, 'first install creates 2 scenes, 8 tokens, 1 encounter, 6 sections');
select is((select r -> 'warnings' from rep1), '[]'::jsonb, 'no warnings when every monster is readable');
select is((select count(*)::int from public.maps where campaign_id = '00000000-0000-0000-0000-0000000000c1'), 2, 'two maps');
select is((select array[grid_cols, grid_rows, grid_cell_size_px, grid_offset_x_px, grid_offset_y_px] from public.maps where name = 'Capela do Sino'),
  array[20, 15, 70, 0, 0], 'capela grid');
select is((select array[grid_cols, grid_rows, grid_cell_size_px, grid_offset_x_px, grid_offset_y_px] from public.maps where name = 'A Cripta'),
  array[15, 12, 70, 35, 0], 'cripta grid with offset');
select is((select jsonb_array_length(fog_revealed_cells) from public.maps where name = 'Capela do Sino'), 30, 'capela fog: rectangle 6x5 = 30 cells');
select is((select fog_revealed_cells -> 0 from public.maps where name = 'Capela do Sino'), '[0,10]'::jsonb, 'capela fog sorted, first cell');
select is((select fog_revealed_cells from public.maps where name = 'A Cripta'), '[[0,5],[0,6]]'::jsonb, 'cripta fog: two cells');
select is((select count(*)::int from public.maps where fog_enabled), 2, 'fog enabled on both');
select is((select name from public.maps order by created_at desc limit 1), 'Capela do Sino', 'the starting scene is the newest map');
select is((select array_agg(name order by name) from public.maps where visible_to_players), array['Capela do Sino']::text[], 'only the starting scene is visible to players');
select is((select count(*)::int from public.maps where image_bucket = 'adventure-assets'
            and image_path like '00000000-0000-0000-0000-0000000000c1/homebrew_cripta-do-sino/table/%'), 2, 'maps point at the private bucket');
select is((select count(*)::int from public.tokens where map_id in (select id from public.maps where campaign_id = '00000000-0000-0000-0000-0000000000c1')), 8, 'eight tokens');
select is((select array_agg(label order by label) from public.tokens where visible_to_players), array['Irmao Tobias']::text[], 'only Tobias is visible');
select is((select array_agg(label order by label) from public.tokens where label like 'Rato%'), array['Rato gigante 1', 'Rato gigante 2', 'Rato gigante 3']::text[], 'positions become numbered labels');
select is((select array_agg(creature_size order by label) from public.tokens where label like 'Rato%'), array['small', 'small', 'small']::text[], 'size comes from the compendium');
select is((select image_bucket from public.tokens where label = 'Irmao Tobias'), 'adventure-assets', 'token art lives in the private bucket');
select is((select count(*)::int from public.tokens where monster_slug is not null), 7, 'monster slugs kept (all but the bell)');
select is((select gm_data ->> 'gm_note' from public.adventure_objects where source_key = 'capela/irmao-tobias#1'), 'Sabe do alcapao mas tem medo de descer. Pede ajuda sem contar tudo.', 'gm_note is stored in the DM-only table');
select is((select count(*)::int from public.adventure_objects where object_type = 'token'), 8, 'one object row per token copy');
select is((select (gm_data -> 'pins') -> 0 ->> 'key' from public.adventure_objects where object_type = 'scene' and source_key = 'capela'), 'altar', 'scene pins stored for the DM');
select is((select count(*)::int from public.adventure_encounters), 1, 'one encounter');
select is((select token_keys from public.adventure_encounters), array['carnical', 'ratos']::text[], 'encounter token keys');
select is((select count(*)::int from public.book_sections), 6, 'six book sections');
select ok((select count(*) from public.book_sections where search @@ to_tsquery('simple', 'sino:*')) > 0, 'book search finds the bell');
select is((select starting_map_id from public.adventure_installs), (select id from public.maps where name = 'Capela do Sino'), 'starting_map_id is the capela');
select is((select jsonb_array_length(assets) from public.adventure_installs), 5, 'asset map stored for the Book');

-- 3. Idempotent re-install -----------------------------------------------------------
create temp table cnt0 as select
  (select count(*) from public.maps) m, (select count(*) from public.tokens) t,
  (select count(*) from public.adventure_objects) o, (select count(*) from public.book_sections) s;
create temp table rep2 as select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(), public.t_book()) r;
select is((select r -> 'created' from rep2), '{"scenes":0,"tokens":0,"encounters":0,"sections":0}'::jsonb, 'second install creates nothing');
select is((select r -> 'skipped' from rep2), '{"scenes":2,"tokens":8,"encounters":1,"deleted_by_dm":0}'::jsonb, 'second install skips everything');
select is((select count(*) from public.maps), (select m from cnt0), 'map count unchanged');
select is((select count(*) from public.tokens), (select t from cnt0), 'token count unchanged');
select is((select count(*) from public.adventure_objects), (select o from cnt0), 'object rows unchanged');
select is((select count(*) from public.book_sections), (select s from cnt0), 'sections unchanged (same version)');
select is((select count(*)::int from public.adventure_installs), 1, 'still one install row');

-- 4. The DM changes things, then re-installs: nothing is undone ------------------------
update public.tokens set grid_col = 15, grid_row = 3, visible_to_players = true where label = 'Esqueleto 1';
delete from public.tokens where label = 'Carnical';
update public.maps set fog_revealed_cells = fog_revealed_cells || '[[9,9]]'::jsonb where name = 'A Cripta';
update public.maps set visible_to_players = true where name = 'A Cripta';
create temp table rep3 as select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(), public.t_book()) r;
select is((select grid_col from public.tokens where label = 'Esqueleto 1'), 15, 're-install does not move a token back');
select is((select visible_to_players from public.tokens where label = 'Esqueleto 1'), true, 're-install does not hide a revealed token');
select is((select count(*)::int from public.tokens where label = 'Carnical'), 0, 're-install does not recreate a deleted token');
select is((select jsonb_array_length(fog_revealed_cells) from public.maps where name = 'A Cripta'), 3, 're-install does not touch the fog');
select is((select visible_to_players from public.maps where name = 'A Cripta'), true, 're-install does not hide a map the DM showed');
select is((select r -> 'skipped' ->> 'deleted_by_dm' from rep3), '1', 'the report counts what the DM deleted');

-- 5. A new version only adds ------------------------------------------------------------
create temp table adv2 as select jsonb_set(
    jsonb_set(public.t_adv(), '{adventure,version}', '"1.1.0"'),
    '{scenes}', (public.t_adv() -> 'scenes') || jsonb_build_array(jsonb_set(jsonb_set(public.t_adv() #> '{scenes,1}', '{key}', '"torre"'), '{name}', '"Torre"'))) d;
create temp table book2 as select jsonb_set(jsonb_set(public.t_book(), '{book,version}', '"1.1.0"'),
    '{sections}', (public.t_book() -> 'sections') || '[{"id":"cap-4-torre","title":"Torre","level":1,"blocks":[{"type":"markdown","md":"Texto da torre"}]}]'::jsonb) d;
create temp table rep4 as select public.t_install('00000000-0000-0000-0000-0000000000c1', (select d from adv2), (select d from book2)) r;
select is((select r -> 'created' from rep4), '{"scenes":1,"tokens":5,"encounters":0,"sections":7}'::jsonb, 'new version adds the new scene with its tokens and replaces the Book');
select is((select count(*)::int from public.maps where campaign_id = '00000000-0000-0000-0000-0000000000c1'), 3, 'three maps');
select is((select visible_to_players from public.maps where name = 'Torre'), false, 'new scenes start hidden');
select is((select count(*)::int from public.tokens where label = 'Carnical'), 1, 'the Torre copy of Carnical exists, the deleted original does not return');
select is((select count(*)::int from public.tokens where label = 'Carnical' and map_id = (select id from public.maps where name = 'A Cripta')), 0, 'the deleted token is still gone from the Cripta');
select is((select version from public.books), '1.1.0', 'book version updated');
select is((select version from public.adventure_installs), '1.1.0', 'install version updated');
select ok((select r -> 'warnings' @> '[{"code":"book_replaced"}]' from rep4), 'book_replaced warning');

-- 5b. A lower version never rewrites the install or the Book (semver, not text order) ---------
create temp table rep5 as select public.t_install('00000000-0000-0000-0000-0000000000c1',
  jsonb_set(public.t_adv(), '{adventure,version}', '"1.10.0"'), jsonb_set(public.t_book(), '{book,version}', '"1.10.0"')) r;
select is((select version from public.books), '1.10.0', 'a higher semver (1.10.0 over 1.1.0) replaces the Book');
create temp table rep6 as select public.t_install('00000000-0000-0000-0000-0000000000c1',
  jsonb_set(public.t_adv(), '{adventure,version}', '"1.9.0"'), jsonb_set(public.t_book(), '{book,version}', '"1.9.0"')) r;
select ok((select r -> 'warnings' @> '[{"code":"version_downgrade","from":"1.10.0","to":"1.9.0"}]' from rep6), 'a lower version warns version_downgrade');
select is((select version from public.adventure_installs), '1.10.0', 'a downgrade leaves the install metadata alone (1.9.0 sorts above 1.10.0 as text)');
select is((select version from public.books), '1.10.0', 'a downgrade leaves the Book alone');
select is((select (r -> 'created' ->> 'sections')::int from rep6), 0, 'a downgrade creates no sections');
select is((select count(*)::int from public.book_sections), 6, 'the Book sections are the 1.10.0 ones');

-- 6. Players never read DM data -------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select array_agg(name order by name) from public.maps), array['A Cripta', 'Capela do Sino']::text[], 'p1 sees the visible maps, not the hidden Torre');
select is((select count(*)::int from public.adventure_installs), 0, 'p1 reads no installs');
select is((select count(*)::int from public.adventure_objects), 0, 'p1 reads no objects (gm notes)');
select is((select count(*)::int from public.adventure_encounters), 0, 'p1 reads no prepared encounters');
select is((select count(*)::int from public.books), 0, 'p1 reads no books');
select is((select count(*)::int from public.book_sections), 0, 'p1 reads no book sections');
select is((select array_agg(label order by label) from public.tokens), array['Irmao Tobias']::text[], 'p1 sees only the visible revealed token (hidden and fogged ones stay out)');
select throws_ok($$insert into public.adventure_installs (campaign_id, adventure_slug, title, edition, source, license, attribution, version, schema_version)
  values ('00000000-0000-0000-0000-0000000000c1', 'bk_x', 'x', '2024', 'HB', 'own', '', '1.0.0', 1)$$,
  '42501', null, 'p1 cannot write installs');
select throws_ok($$select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(), public.t_book())$$,
  'not the campaign dm', 'a player cannot install');
select throws_ok($$select public.adventure_validate('00000000-0000-0000-0000-0000000000c1', public.t_adv(), null, public.t_assets('00000000-0000-0000-0000-0000000000c1', public.t_adv()))$$,
  '42501', 'not the campaign dm', 'a player cannot run adventure_validate');
select throws_ok($$select public.adventure_chk_str('x', '"abc"', 1, 5, '^(a+)+$')$$,
  '42501', 'not callable directly', 'a player cannot use the validation helpers as a CPU endpoint');
reset role;
-- a visible token in a revealed cell of a hidden scene is not readable either
update public.tokens set visible_to_players = true, grid_col = 0, grid_row = 0
  where label = 'Carnical' and map_id = (select id from public.maps where name = 'Torre');
update public.maps set fog_revealed_cells = '[[0,0]]' where name = 'Torre';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.tokens where label = 'Carnical'), 0, 'a visible, revealed token on a hidden map is not readable');
select is(public.token_cell_revealed((select id from public.maps where name = 'Torre'), 0, 0), false, 'token_cell_revealed is false on a hidden map');

-- 7. Other campaigns ------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select throws_ok($$select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(), public.t_book())$$,
  'not the campaign dm', 'the GM of another campaign cannot install here');
select is((select count(*)::int from public.adventure_installs), 0, 'the other GM reads no installs');
select is((select count(*)::int from public.maps), 0, 'the other GM reads no maps of c1');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.book_sections) + (select count(*)::int from public.adventure_objects), 0, 'a member of another campaign reads nothing');
reset role;
set local role anon;
select throws_ok($$select public.install_adventure('00000000-0000-0000-0000-0000000000c1', '{}', null, '[]')$$, '42501', null, 'anon cannot call install_adventure');
reset role;

-- 8. Storage policies ------------------------------------------------------------------
-- objects as the storage API would store them (postgres writes the rows here)
insert into storage.objects (bucket_id, name)
select 'adventure-assets', a ->> 'storage_path' from jsonb_array_elements(public.t_assets('00000000-0000-0000-0000-0000000000c1', public.t_adv())) a;
create temp table paths as
  select a ->> 'id' as id, a ->> 'storage_path' as p from jsonb_array_elements(public.t_assets('00000000-0000-0000-0000-0000000000c1', public.t_adv())) a;
grant select on paths to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-assets'), 5, 'the GM reads every object of the campaign');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from storage.objects o join paths p on p.p = o.name where p.id = 'map-capela'), 1, 'a player reads the image of a visible map');
select is((select count(*)::int from storage.objects o join paths p on p.p = o.name where p.id = 'map-cripta'), 1, 'a player reads the image of a map the GM showed (Cripta)');
select is((select count(*)::int from storage.objects o join paths p on p.p = o.name where p.id = 'token-tobias'), 1, 'a player reads art of a visible, revealed token');
select is((select count(*)::int from storage.objects o join paths p on p.p = o.name where p.id in ('ilustracao-sino', 'handout-carta-abade')), 0, 'a player never reads the gm/ area');
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-assets'), 3, 'a player reads exactly 3 objects');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('adventure-assets', '00000000-0000-0000-0000-0000000000c1/homebrew_cripta-do-sino/table/pp.png')$$,
  '42501', null, 'a player cannot upload');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-assets'), 0, 'a member of another campaign reads no object');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d2', 'role', 'authenticated')::text, true);
select is((select count(*)::int from storage.objects where bucket_id = 'adventure-assets'), 0, 'the GM of another campaign reads no object');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('adventure-assets', '00000000-0000-0000-0000-0000000000c1/x/table/aa.png')$$,
  '42501', null, 'the GM of another campaign cannot write into c1');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select lives_ok($$insert into storage.objects (bucket_id, name) values ('adventure-assets', '00000000-0000-0000-0000-0000000000c1/x/table/aa.png')$$, 'the GM uploads into its own campaign');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('adventure-assets', '00000000-0000-0000-0000-0000000000c1/x/secret/aa.png')$$,
  '42501', null, 'unknown area refused');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('adventure-assets', 'not-a-uuid/x/table/aa.png')$$,
  '42501', null, 'a malformed campaign folder is refused without an error from the cast');
reset role;
update public.maps set visible_to_players = false where name = 'Capela do Sino';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is((select count(*)::int from storage.objects o join paths p on p.p = o.name where p.id in ('map-capela', 'token-tobias')), 0, 'hiding a map takes the image (and its tokens) away');
reset role;
update public.maps set visible_to_players = true where name = 'Capela do Sino';

-- 9. Refusals: nothing is written ------------------------------------------------------------
create temp table cnt1 as select (select count(*) from public.maps where campaign_id = '00000000-0000-0000-0000-0000000000c1') m, (select count(*) from public.tokens where campaign_id = '00000000-0000-0000-0000-0000000000c1') t;
grant select on cnt1 to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes,0,tokens,0,hp}', '10'), null)$$, 'invalid adventure: scenes.0.tokens.0: unknown field "hp"%', 'unknown field refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{adventure,slug}', '"cripta"'), null)$$, 'invalid adventure: adventure.slug%', 'slug without prefix refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes,0,grid,cols}', '21'), null)$$, 'invalid adventure: scenes.0.grid.cols: must be 20', 'wrong cols refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes,0,tokens,0,positions}', '[[40,2]]'), null)$$, 'invalid adventure: scenes.0.tokens.0.positions.0: does not fit the grid', 'cell outside the grid refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes,0,fog,revealed_cells}', '[[20,0]]'), null)$$, 'invalid adventure: scenes.0.fog.revealed_cells.0%outside the grid', 'fog cell outside the grid refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes}', (select jsonb_agg(public.t_adv() #> '{scenes,0}') from generate_series(1, 51))), null)$$,
  'invalid adventure: scenes: must have 1 to 50 items', '51 scenes refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes,0,tokens}', (
    select jsonb_agg(jsonb_build_object('key', 'k' || g, 'kind', 'custom', 'label', 'T', 'size', 'medium',
      'positions', (select jsonb_agg('[0,0]'::jsonb) from generate_series(1, case when g = 7 then 1 else 50 end))))
    from generate_series(1, 7) g)), null)$$,
  'invalid adventure: scenes.0.tokens: more than 300 token copies in one scene', '301 token copies in one scene refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes,0,tokens,0,monster_slug}', '"bk_ghoul"'), null)$$, 'invalid adventure: scenes.0.tokens.0.monster_slug: prefix "bk_" is not in compendium_prefixes', 'slug prefix not listed refused');
select throws_like($$select public.install_adventure('00000000-0000-0000-0000-0000000000c1', public.t_adv(), null,
  public.t_assets('00000000-0000-0000-0000-0000000000c2', public.t_adv()))$$,
  'invalid adventure: assets_upload.0.storage_path%', 'a storage path of another campaign is refused');
select throws_like($$select public.install_adventure('00000000-0000-0000-0000-0000000000c1', public.t_adv(), null,
  (public.t_assets('00000000-0000-0000-0000-0000000000c1', public.t_adv()) - 0))$$,
  'invalid adventure: assets_upload: must have one entry per declared asset', 'a missing upload entry is refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(),
  public.t_set(public.t_book(), '{sections,0,blocks,0,html}', '"<b>"'))$$, 'invalid adventure: sections.0.blocks.0: unknown field "html"%', 'unknown book field refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(),
  public.t_set(public.t_book(), '{book,adventure}', '"bk_other"'))$$, 'invalid adventure: book.adventure%', 'book of another adventure refused');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{padding}', to_jsonb(repeat('a', 2100000))), null)$$,
  'invalid adventure: adventure.json: is larger than 2000000 bytes', 'an oversized adventure.json is refused before parsing');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(),
  public.t_set(public.t_book(), '{padding}', to_jsonb(repeat('a', 8100000))))$$,
  'invalid adventure: book.json: is larger than 8000000 bytes', 'an oversized book.json is refused before parsing');
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{scenes,0,fog,revealed_rects}', '[[0,0,19,14],[0,0,19,14]]'), null)$$,
  'invalid adventure: scenes.0.fog.revealed_rects: cover more cells than the grid has', 'fog rectangles larger than the grid in total are refused');
select is((select count(*) from public.maps where campaign_id = '00000000-0000-0000-0000-0000000000c1'), (select m from cnt1), 'refusals left the maps alone');
select is((select count(*) from public.tokens where campaign_id = '00000000-0000-0000-0000-0000000000c1'), (select t from cnt1), 'refusals left the tokens alone');

-- 10. Monsters: pack not linked, unknown slug, other errors roll back ----------------------------
reset role;
create temp table advb as select jsonb_set(jsonb_set(jsonb_set(jsonb_set(public.t_adv(),
  '{adventure,slug}', '"bk_other"'), '{adventure,compendium_prefixes}', '["","bk_"]'),
  '{scenes,1,tokens,0,monster_slug}', '"bk_ghoul"'),
  '{scenes,1,tokens,1,monster_slug}', '"bk_nope"') d;
grant select on advb to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
create temp table repb as select public.t_install('00000000-0000-0000-0000-0000000000c1', (select d from advb), null) r;
select ok((select r -> 'warnings' @> '[{"code":"monster_pack_not_in_campaign","slug":"bk_ghoul"}]' from repb), 'pack not linked: warning');
select is((select monster_slug from public.tokens where label = 'Carnical' and map_id in (
  select target_id from public.adventure_objects where object_type = 'scene' and source_key = 'cripta'
    and install_id = (select id from public.adventure_installs where adventure_slug = 'bk_other'))), null, 'pack not linked: the token is created without the slug');
select ok((select r -> 'warnings' @> '[{"code":"monster_missing","slug":"bk_nope"}]' from repb), 'unknown slug: warning');
select is((select count(*)::int from public.tokens where monster_slug = 'bk_nope'), 3, 'unknown slug: the three rats keep the slug');
-- a second adventure cannot take over the Book slug of the first one
select throws_like($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_adv(), '{adventure,slug}', '"bk_thief"'),
  public.t_set(public.t_book(), '{book,adventure}', '"bk_thief"'))$$,
  'invalid adventure: book.slug: belongs to another installed adventure%', 'a Book slug owned by another install is refused');
select is((select count(*)::int from public.adventure_installs where adventure_slug = 'bk_thief'), 0, 'the refused install left no install row');
select is((select install_id from public.books), (select id from public.adventure_installs where adventure_slug = 'homebrew_cripta-do-sino'), 'the Book still belongs to its own install');
reset role;
create function public.t_boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$;
create trigger t_boom before insert on public.book_sections for each row execute function public.t_boom();
create temp table cnt2 as select (select count(*) from public.maps where campaign_id = '00000000-0000-0000-0000-0000000000c1') m, (select count(*) from public.tokens where campaign_id = '00000000-0000-0000-0000-0000000000c1') t, (select count(*) from public.adventure_installs where campaign_id = '00000000-0000-0000-0000-0000000000c1') i;
grant select on cnt2 to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_ok($$select public.t_install('00000000-0000-0000-0000-0000000000c1',
  public.t_set(public.t_set(public.t_adv(), '{adventure,slug}', '"bk_boom"'), '{adventure,version}', '"1.0.1"'),
  public.t_set(public.t_set(public.t_book(), '{book,adventure}', '"bk_boom"'), '{book,slug}', '"bk_boom-book"'))$$, 'boom', 'an unexpected error aborts the install');
select is((select count(*) from public.maps where campaign_id = '00000000-0000-0000-0000-0000000000c1'), (select m from cnt2), 'unexpected error: no map left behind');
select is((select count(*) from public.tokens where campaign_id = '00000000-0000-0000-0000-0000000000c1'), (select t from cnt2), 'unexpected error: no token left behind');
select is((select count(*) from public.adventure_installs where campaign_id = '00000000-0000-0000-0000-0000000000c1'), (select i from cnt2), 'unexpected error: no install row left behind');

-- 11. Same campaign guard --------------------------------------------------------------------
reset role;
insert into public.adventure_installs (id, campaign_id, adventure_slug, title, edition, source, license, attribution, version, schema_version)
values ('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c3', 'bk_c3', 'C3', '2024', 'HB', 'own', '', '1.0.0', 1);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select throws_ok($$insert into public.adventure_objects (install_id, campaign_id, object_type, source_key, target_id)
  values ('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c1', 'scene', 'x', gen_random_uuid())$$,
  'adventure row belongs to another campaign', 'a child cannot point at a parent of another campaign');
select throws_ok($$insert into public.maps (campaign_id, name, image_bucket, image_path, created_by)
  values ('00000000-0000-0000-0000-0000000000c1', 'x', 'adventure-assets', '00000000-0000-0000-0000-0000000000c2/a/table/x.png', '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'a map cannot point at the folder of another campaign');
select throws_ok($$insert into public.maps (campaign_id, name, image_bucket, image_path, created_by)
  values ('00000000-0000-0000-0000-0000000000c1', 'x', 'adventure-assets', null, '00000000-0000-0000-0000-0000000000d1')$$,
  '23502', null, 'a map always needs a path (not null)');
select throws_ok($$insert into public.maps (campaign_id, name, image_bucket, image_path, created_by)
  values ('00000000-0000-0000-0000-0000000000c1', 'x', 'adventure-assets', '00000000-0000-0000-0000-0000000000c1/bk_a/table/short.png', '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'a map path must end in a sha256 file name');
select throws_ok($$insert into public.maps (campaign_id, name, image_bucket, image_path, created_by)
  values ('00000000-0000-0000-0000-0000000000c1', 'x', 'adventure-assets', '00000000-0000-0000-0000-0000000000c1/bk_a/gm/' || repeat('a', 64) || '.png', '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'a map path must be in the table area');
select lives_ok($$insert into public.maps (campaign_id, name, image_bucket, image_path, created_by)
  values ('00000000-0000-0000-0000-0000000000c1', 'ok path', 'adventure-assets', '00000000-0000-0000-0000-0000000000c1/bk_a/table/' || repeat('a', 64) || '.png', '00000000-0000-0000-0000-0000000000d1')$$,
  'a well formed private path is accepted');
select throws_ok($$insert into public.tokens (map_id, campaign_id, kind, label, image_bucket, image_path, grid_col, grid_row, created_by)
  values ((select id from public.maps where name = 'ok path'), '00000000-0000-0000-0000-0000000000c1', 'custom', 'x', 'adventure-assets', null, 0, 0, '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'a token in the private bucket needs a path');
select throws_ok($$insert into public.tokens (map_id, campaign_id, kind, label, image_bucket, image_path, grid_col, grid_row, created_by)
  values ((select id from public.maps where name = 'ok path'), '00000000-0000-0000-0000-0000000000c1', 'custom', 'x', 'adventure-assets', '00000000-0000-0000-0000-0000000000c1/bk_a/table/short.png', 0, 0, '00000000-0000-0000-0000-0000000000d1')$$,
  '23514', null, 'a token path must end in a sha256 file name');
-- campaign_id of an install or a Book is immutable (the GM manages both campaigns here)
select throws_ok($$update public.adventure_installs set campaign_id = '00000000-0000-0000-0000-0000000000c1' where id = 'a0000000-0000-0000-0000-000000000003'$$,
  'campaign_id cannot change', 'an install cannot move to another campaign');
select throws_ok($$update public.books set campaign_id = '00000000-0000-0000-0000-0000000000c3'$$,
  'campaign_id cannot change', 'a Book cannot move to another campaign');
-- existence checks are scoped to the campaign: a recorded target in another campaign counts as deleted
reset role;
insert into public.maps (id, campaign_id, name, created_by, image_path)
values ('a0000000-0000-0000-0000-0000000000ee', '00000000-0000-0000-0000-0000000000c3', 'foreign map', '00000000-0000-0000-0000-0000000000d1', 'x/y.png');
update public.adventure_objects set target_id = 'a0000000-0000-0000-0000-0000000000ee'
 where object_type = 'scene' and source_key = 'capela'
   and install_id = (select id from public.adventure_installs where adventure_slug = 'homebrew_cripta-do-sino');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
create temp table rep7 as select public.t_install('00000000-0000-0000-0000-0000000000c1', public.t_adv(), null) r;
select ok((select r -> 'warnings' @> '[{"code":"scene_deleted_by_dm","key":"capela"}]' from rep7), 'a scene target in another campaign is treated as gone');
select is((select count(*)::int from public.tokens where map_id = 'a0000000-0000-0000-0000-0000000000ee'), 0, 'nothing was installed onto a map of another campaign');

select * from finish();
rollback;
