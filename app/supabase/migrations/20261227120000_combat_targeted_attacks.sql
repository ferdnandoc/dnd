-- Combat: attack that targets another combatant (public card + DM-only resolution).
-- Spec: docs/superpowers/specs/2026-12-03-combate-ataque-alvo-design.md
--
-- Two tables with different audiences:
--   combat_attacks            the card the table sees: who attacked whom, the roll, hit or
--                             miss, critical, the damage ROLLED (before any adjustment) and, only
--                             if the DM chooses, a result line. No secret column exists.
--   combat_attack_resolutions DM only (table; NOT in the realtime publication): what was applied
--                             (full, half, none), the per-part math with resistances, the target
--                             hit points after. The DM client refetches it when the card updates.
-- The target's armor class is read inside combat_declare_attack and never stored.
--
-- Purely additive: nothing existing is altered except the realtime publication.
--
-- ROLLBACK (run as postgres):
--   begin;
--   alter publication supabase_realtime drop table public.combat_attacks;
--   drop function public.combat_attack_show_result(uuid, text, int);
--   drop function public.combat_resolve_attack(uuid, text, int, jsonb, text);
--   drop function public.combat_declare_attack(uuid, uuid, text, text, int, text, text, text[], jsonb, boolean, int);
--   drop table public.combat_attack_resolutions;
--   drop table public.combat_attacks;
--   drop function public.combat_attacks_guard_update();
--   commit;

-- 1. Public card ---------------------------------------------------------------------------

create table public.combat_attacks (
  id                    uuid primary key default gen_random_uuid(),
  campaign_id           uuid not null references public.campaigns(id) on delete cascade,
  encounter_id          uuid not null references public.encounters(id) on delete cascade,
  attacker_combatant_id uuid references public.encounter_combatants(id) on delete set null,
  target_combatant_id   uuid references public.encounter_combatants(id) on delete set null,
  attacker_label        text not null check (char_length(attacker_label) between 1 and 120),
  target_label          text not null check (char_length(target_label) between 1 and 120),
  attacker_character_id uuid references public.characters(id) on delete set null,
  target_character_id   uuid references public.characters(id) on delete set null,
  attacker_user_id      uuid not null references public.profiles(id),
  visibility            text not null default 'public' check (visibility in ('public', 'gm')),
  label                 text not null check (char_length(label) between 1 and 80),
  range_kind            text not null check (range_kind in ('melee', 'ranged')),
  mode                  text not null check (mode in ('normal', 'advantage', 'disadvantage')),
  auto_mode             text not null check (auto_mode in ('normal', 'advantage', 'disadvantage')),
  reasons               text[] not null default '{}' check (cardinality(reasons) <= 8),
  attack_message_id     uuid,
  attack_total          int not null,
  natural_roll          int not null check (natural_roll between 1 and 20),
  hit                   boolean,  -- null: no armor class is known, the DM decides
  crit                  boolean not null default false,
  damage                jsonb not null default '[]'::jsonb,
  damage_total          int not null default 0 check (damage_total between 0 and 100000),
  resolved_at           timestamptz,
  shown_kind            text check (shown_kind is null or shown_kind in ('hit', 'damage')),
  shown_amount          int check (shown_amount is null or shown_amount between 0 and 100000),
  created_at            timestamptz not null default now(),
  unique (id, campaign_id),  -- target of the composite FK from the resolutions
  check ((shown_kind = 'damage') = (shown_amount is not null)),
  check (shown_kind is null or resolved_at is not null)
);

create index combat_attacks_encounter_idx on public.combat_attacks (encounter_id, created_at desc);
create index combat_attacks_campaign_idx on public.combat_attacks (campaign_id, created_at desc);

-- Once resolved, a card stays resolved: resolved_at cannot go back to null nor change.
create or replace function public.combat_attacks_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if old.resolved_at is not null and new.resolved_at is distinct from old.resolved_at then
    raise exception 'already resolved';
  end if;
  return new;
end;
$$;

create trigger combat_attacks_guard_update
  before update on public.combat_attacks
  for each row execute function public.combat_attacks_guard_update();

revoke execute on function public.combat_attacks_guard_update() from public, anon, authenticated;

-- 2. DM-only resolution --------------------------------------------------------------------

create table public.combat_attack_resolutions (
  attack_id      uuid primary key,
  campaign_id    uuid not null references public.campaigns(id) on delete cascade,
  mode           text not null check (mode in ('full', 'half', 'none')),
  amount_applied int not null check (amount_applied between 0 and 100000),
  breakdown      jsonb not null default '[]'::jsonb check (pg_column_size(breakdown) <= 4000),
  hp_after       int,
  hp_max         int,
  hp_temp_after  int,
  resolved_by    uuid not null references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  -- the campaign of the resolution is always the campaign of the card
  foreign key (attack_id, campaign_id) references public.combat_attacks(id, campaign_id) on delete cascade
);

-- 3. Row level security --------------------------------------------------------------------

alter table public.combat_attacks enable row level security;
alter table public.combat_attack_resolutions enable row level security;

create policy "members read visible attack cards"
  on public.combat_attacks for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and (visibility = 'public' or attacker_user_id = auth.uid() or public.is_campaign_dm(campaign_id))
  );

-- Cards are created only by combat_declare_attack; the only client write is the DM
-- resolving one (three columns, see the grant below).
create policy "dm resolves attack cards"
  on public.combat_attacks for update
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

-- "Clear log" in the table log also clears the cards (the resolutions go with them).
create policy "dm deletes attack cards"
  on public.combat_attacks for delete
  to authenticated
  using (public.is_campaign_dm(campaign_id));

-- The only policy on the resolutions: players never read or write it.
create policy "dm manages attack resolutions"
  on public.combat_attack_resolutions for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

revoke all on table public.combat_attacks, public.combat_attack_resolutions from anon, authenticated;
grant select on table public.combat_attacks to authenticated;
grant update (resolved_at, shown_kind, shown_amount) on table public.combat_attacks to authenticated;
grant delete on table public.combat_attacks to authenticated;
-- resolved_by and created_at are always the defaults (auth.uid(), now()).
grant select on table public.combat_attack_resolutions to authenticated;
grant insert (attack_id, campaign_id, mode, amount_applied, breakdown, hp_after, hp_max, hp_temp_after)
  on table public.combat_attack_resolutions to authenticated;

-- 4. Declare an attack ---------------------------------------------------------------------
-- SECURITY DEFINER because a player must learn hit or miss against an armor class they cannot
-- read (encounter_combatant_stats is DM only). Everything is checked here, explicitly, and the
-- armor class is used and dropped. Returns only the public card row.
--
-- p_damage: [{"type": "piercing", "terms": [<Term>...]}, ...], at most 6 parts, rolled only if the
-- attack hits (or if hit is unknown). On a critical hit the dice COUNT of every dice term is
-- doubled, not the total. The whole p_damage is validated BEFORE the first roll, already with the
-- doubling in mind, so a later roll_dice can never fail because of the input.
-- p_target_ac: honoured only for the DM and only when the target is a player character (the sheet
-- armor class is computed in the app, not stored).
-- A player gets one generic error ('invalid attack') for every refusal, so the answer does not say
-- what exists or what they may not see.

create or replace function public.combat_declare_attack(
  p_attacker    uuid,
  p_target      uuid,
  p_label       text,
  p_range       text,
  p_to_hit      int,
  p_mode        text,
  p_auto_mode   text,
  p_reasons     text[],
  p_damage      jsonb,
  p_secret      boolean default false,
  p_target_ac   int default null
)
returns public.combat_attacks
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user       uuid := auth.uid();
  v_att        public.encounter_combatants;
  v_tgt        public.encounter_combatants;
  v_enc        public.encounters;
  v_dm         boolean;
  v_att_token  public.tokens;
  v_tgt_token  public.tokens;
  v_map_shown  boolean;
  v_att_label  text;
  v_tgt_label  text;
  v_ac         int;
  v_visibility text;
  v_mod        int;
  v_terms      jsonb;
  v_row        public.chat_messages;
  v_total      int;
  v_att_msg    uuid;
  v_natural    int;
  v_hit        boolean;
  v_crit       boolean;
  v_part       jsonb;
  v_pterms     jsonb;
  v_pterm      jsonb;
  v_dmg        jsonb := '[]'::jsonb;
  v_dmg_total  int := 0;
  v_ptotal     int;
  v_type       text;
  v_label      text;
  v_card       public.combat_attacks;
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  if p_attacker is null or p_target is null or p_attacker = p_target then
    raise exception 'invalid attack';
  end if;
  v_label := left(btrim(coalesce(p_label, '')), 80);
  if v_label = '' or p_range is null or p_range not in ('melee', 'ranged')
     or p_mode is null or p_mode not in ('normal', 'advantage', 'disadvantage')
     or p_auto_mode is null or p_auto_mode not in ('normal', 'advantage', 'disadvantage')
     or p_to_hit is null or p_to_hit < -30 or p_to_hit > 60
     or (p_target_ac is not null and (p_target_ac < 0 or p_target_ac > 50)) then
    raise exception 'invalid attack';
  end if;
  if p_reasons is null then
    p_reasons := '{}';
  end if;
  if cardinality(p_reasons) > 8 or exists (select 1 from unnest(p_reasons) r where r is null or char_length(r) > 80) then
    raise exception 'invalid attack';
  end if;

  -- Validate the whole damage input before anything is rolled. Dice counts are limited to 50 so
  -- that doubling them on a critical hit stays within the 100 dice roll_dice accepts.
  if p_damage is null or jsonb_typeof(p_damage) <> 'array' or jsonb_array_length(p_damage) > 6 then
    raise exception 'invalid attack';
  end if;
  for v_part in select value from jsonb_array_elements(p_damage) loop
    if jsonb_typeof(v_part) <> 'object'
       or jsonb_typeof(v_part->'type') is distinct from 'string'
       or jsonb_typeof(v_part->'terms') is distinct from 'array'
       or jsonb_array_length(v_part->'terms') < 1 or jsonb_array_length(v_part->'terms') > 20 then
      raise exception 'invalid attack';
    end if;
    for v_pterm in select value from jsonb_array_elements(v_part->'terms') loop
      if jsonb_typeof(v_pterm) <> 'object'
         or jsonb_typeof(v_pterm->'type') is distinct from 'string'
         or v_pterm->>'type' not in ('dice', 'const')
         or jsonb_typeof(v_pterm->'sign') is distinct from 'number'
         or (v_pterm->>'sign') not in ('1', '-1') then
        raise exception 'invalid attack';
      end if;
      if v_pterm->>'type' = 'const' then
        if jsonb_typeof(v_pterm->'value') is distinct from 'number'
           or (v_pterm->>'value') !~ '^[0-9]{1,5}$'
           or (v_pterm->>'value')::int > 10000 then
          raise exception 'invalid attack';
        end if;
      else
        if jsonb_typeof(v_pterm->'count') is distinct from 'number' or (v_pterm->>'count') !~ '^[0-9]{1,3}$'
           or jsonb_typeof(v_pterm->'sides') is distinct from 'number' or (v_pterm->>'sides') !~ '^[0-9]{1,4}$'
           or (v_pterm->>'count')::int < 1 or (v_pterm->>'count')::int > 50
           or (v_pterm->>'sides')::int < 2 or (v_pterm->>'sides')::int > 1000 then
          raise exception 'invalid attack';
        end if;
        if v_pterm->'keep' is not null and jsonb_typeof(v_pterm->'keep') <> 'null' then
          if jsonb_typeof(v_pterm->'keep') <> 'object'
             or jsonb_typeof(v_pterm->'keep'->'mode') is distinct from 'string'
             or (v_pterm->'keep'->>'mode') not in ('h', 'l')
             or jsonb_typeof(v_pterm->'keep'->'n') is distinct from 'number'
             or (v_pterm->'keep'->>'n') !~ '^[0-9]{1,3}$'
             or (v_pterm->'keep'->>'n')::int < 1
             or (v_pterm->'keep'->>'n')::int > (v_pterm->>'count')::int then
            raise exception 'invalid attack';
          end if;
        end if;
      end if;
    end loop;
  end loop;

  select * into v_att from public.encounter_combatants where id = p_attacker;
  select * into v_tgt from public.encounter_combatants where id = p_target;
  if v_att.id is null or v_tgt.id is null or v_att.encounter_id <> v_tgt.encounter_id then
    raise exception 'invalid attack';
  end if;
  select * into v_enc from public.encounters where id = v_att.encounter_id;
  if v_enc.status <> 'active' or not public.is_campaign_member(v_enc.campaign_id) then
    raise exception 'invalid attack';
  end if;

  v_dm := public.is_campaign_dm(v_enc.campaign_id);
  select * into v_att_token from public.tokens where id = v_att.token_id;
  select * into v_tgt_token from public.tokens where id = v_tgt.token_id;
  select m.visible_to_players into v_map_shown from public.maps m where m.id = v_enc.map_id;
  v_att_label := coalesce(v_att_token.label, 'Attacker');
  v_tgt_label := coalesce(v_tgt_token.label, 'Target');

  if v_dm then
    -- A card about a token the players cannot see (hidden, under the fog, or on a map they
    -- cannot see) is a GM card, whatever was asked: the public card would name it.
    v_visibility := 'public';
    if coalesce(p_secret, false)
       or not coalesce(v_map_shown, false)
       or v_att_token.id is null or v_tgt_token.id is null
       or not v_att_token.visible_to_players or not v_tgt_token.visible_to_players
       or not public.token_cell_revealed(v_att_token.map_id, v_att_token.grid_col, v_att_token.grid_row)
       or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row) then
      v_visibility := 'gm';
    end if;
  else
    -- A player attacks with a character of their own, at a visible monster or NPC. Visibility
    -- first, and one generic error for every refusal.
    if p_to_hit < -10 or p_to_hit > 20 then
      raise exception 'invalid attack';
    end if;
    if v_tgt_token.id is null
       or not coalesce(v_map_shown, false)
       or not v_tgt_token.visible_to_players
       or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row) then
      raise exception 'invalid attack';
    end if;
    if v_att.character_id is null
       or not exists (select 1 from public.characters c where c.id = v_att.character_id and c.owner_user_id = v_user) then
      raise exception 'invalid attack';
    end if;
    if v_tgt.character_id is not null then
      raise exception 'invalid attack';
    end if;
    v_visibility := 'public';
  end if;

  -- The armor class is read here and never stored or returned.
  if v_tgt.character_id is not null then
    v_ac := case when v_dm then p_target_ac end;
  else
    select s.ac into v_ac from public.encounter_combatant_stats s where s.combatant_id = v_tgt.id;
  end if;

  -- Exhaustion: d20 tests are reduced by 2 per level.
  v_mod := p_to_hit - 2 * v_att.exhaustion;
  v_terms := jsonb_build_array(
    case when p_mode = 'normal'
      then jsonb_build_object('type', 'dice', 'sign', 1, 'count', 1, 'sides', 20, 'keep', null)
      else jsonb_build_object('type', 'dice', 'sign', 1, 'count', 2, 'sides', 20,
             'keep', jsonb_build_object('mode', case when p_mode = 'advantage' then 'h' else 'l' end, 'n', 1))
    end);
  if v_mod <> 0 then
    v_terms := v_terms || jsonb_build_array(
      jsonb_build_object('type', 'const', 'sign', case when v_mod < 0 then -1 else 1 end, 'value', abs(v_mod)));
  end if;

  v_row := public.roll_dice(
    v_enc.campaign_id, v_terms,
    left(v_att_label || ' -> ' || v_tgt_label || ': ' || v_label || ' attack', 200),
    v_visibility);
  v_total := (v_row.roll->>'total')::int;
  v_natural := (v_row.roll->'terms'->0->>'subtotal')::int;
  v_att_msg := v_row.id;

  v_hit := case
    when v_natural = 1 then false
    when v_natural = 20 then true
    when v_ac is null then null
    else v_total >= v_ac
  end;
  -- Within 5 feet a hit on a Paralyzed or Unconscious target is a critical hit. With an
  -- unknown armor class only a natural 20 (which always hits) is a critical hit.
  v_crit := coalesce(v_hit, false)
    and (v_natural = 20 or (p_range = 'melee' and v_tgt.conditions && array['paralyzed', 'unconscious']));

  if v_hit is distinct from false then
    for v_part in select value from jsonb_array_elements(p_damage) loop
      v_type := lower(left(btrim(v_part->>'type'), 30));
      v_pterms := '[]'::jsonb;
      for v_pterm in select value from jsonb_array_elements(v_part->'terms') loop
        if v_crit and v_pterm->>'type' = 'dice' then
          v_pterm := jsonb_set(v_pterm, '{count}', to_jsonb(((v_pterm->>'count')::int) * 2));
        end if;
        v_pterms := v_pterms || jsonb_build_array(v_pterm);
      end loop;
      v_row := public.roll_dice(
        v_enc.campaign_id, v_pterms,
        left(v_att_label || ' -> ' || v_tgt_label || ': ' || v_label || ' damage'
             || case when v_type <> '' then ' (' || v_type || ')' else '' end
             || case when v_crit then ', critical' else '' end, 200),
        v_visibility);
      v_ptotal := greatest((v_row.roll->>'total')::int, 0);
      v_dmg_total := least(v_dmg_total + v_ptotal, 100000);
      v_dmg := v_dmg || jsonb_build_array(jsonb_build_object(
        'type', v_type, 'total', v_ptotal, 'expression', v_row.roll->>'expression', 'message_id', v_row.id));
    end loop;
  end if;

  insert into public.combat_attacks (
    campaign_id, encounter_id, attacker_combatant_id, target_combatant_id,
    attacker_label, target_label, attacker_character_id, target_character_id, attacker_user_id,
    visibility, label, range_kind, mode, auto_mode, reasons,
    attack_message_id, attack_total, natural_roll, hit, crit, damage, damage_total)
  values (
    v_enc.campaign_id, v_enc.id, v_att.id, v_tgt.id,
    left(v_att_label, 120), left(v_tgt_label, 120), v_att.character_id, v_tgt.character_id, v_user,
    v_visibility, v_label, p_range, p_mode, p_auto_mode, p_reasons,
    v_att_msg,
    v_total, v_natural, v_hit, v_crit, v_dmg, v_dmg_total)
  returning * into v_card;

  return v_card;
end;
$$;

-- 5. Resolve (DM only, SECURITY INVOKER: the policies and the existing damage function decide) --
-- A public result line may carry a damage number only for a player character (the sheet shows it
-- to its owner anyway). For a monster only 'hit' can be shown: a number would give away resistance.

create or replace function public.combat_resolve_attack(
  p_attack_id uuid,
  p_mode      text,
  p_amount    int,
  p_breakdown jsonb default '[]'::jsonb,
  p_show      text default 'none'
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_card   public.combat_attacks;
  v_amount int;
  v_hp     jsonb := null;
begin
  select * into v_card from public.combat_attacks where id = p_attack_id for update;
  if v_card.id is null or not public.is_campaign_dm(v_card.campaign_id) then
    raise exception 'not the campaign dm';
  end if;
  if v_card.resolved_at is not null then
    raise exception 'already resolved';
  end if;
  if p_mode is null or p_mode not in ('full', 'half', 'none')
     or p_show is null or p_show not in ('none', 'hit', 'damage')
     or (p_show = 'damage' and v_card.target_character_id is null)
     or p_amount is null or p_amount < 0 or p_amount > 100000
     or p_breakdown is null or jsonb_typeof(p_breakdown) <> 'array' then
    raise exception 'invalid resolution';
  end if;
  v_amount := case when p_mode = 'none' then 0 else p_amount end;

  if v_amount > 0 then
    if v_card.target_combatant_id is null then
      raise exception 'target is no longer in combat';
    end if;
    v_hp := public.combat_apply_damage(v_card.target_combatant_id, v_amount);
  end if;

  insert into public.combat_attack_resolutions (attack_id, campaign_id, mode, amount_applied, breakdown, hp_after, hp_max, hp_temp_after)
  values (v_card.id, v_card.campaign_id, p_mode, v_amount, p_breakdown,
          (v_hp->>'hp')::int, (v_hp->>'hp_max')::int, (v_hp->>'hp_temp')::int);

  update public.combat_attacks
     set resolved_at = now(),
         shown_kind = case when p_show = 'none' then null else p_show end,
         shown_amount = case when p_show = 'damage' then v_amount end
   where id = v_card.id;

  return coalesce(v_hp, '{}'::jsonb);
end;
$$;

-- Lets the DM show (or change) the public result line after resolving.
create or replace function public.combat_attack_show_result(p_attack_id uuid, p_kind text, p_amount int default null)
returns void
language plpgsql
volatile
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_card public.combat_attacks;
begin
  select * into v_card from public.combat_attacks where id = p_attack_id for update;
  if v_card.id is null or not public.is_campaign_dm(v_card.campaign_id) then
    raise exception 'not the campaign dm';
  end if;
  if v_card.resolved_at is null then
    raise exception 'resolve the attack first';
  end if;
  if p_kind is null or p_kind not in ('none', 'hit', 'damage')
     or (p_kind = 'damage' and (p_amount is null or p_amount < 0 or p_amount > 100000 or v_card.target_character_id is null)) then
    raise exception 'invalid result';
  end if;
  update public.combat_attacks
     set shown_kind = case when p_kind = 'none' then null else p_kind end,
         shown_amount = case when p_kind = 'damage' then p_amount end
   where id = v_card.id;
end;
$$;

revoke all on function public.combat_declare_attack(uuid, uuid, text, text, int, text, text, text[], jsonb, boolean, int) from public, anon;
revoke all on function public.combat_resolve_attack(uuid, text, int, jsonb, text) from public, anon;
revoke all on function public.combat_attack_show_result(uuid, text, int) from public, anon;
grant execute on function public.combat_declare_attack(uuid, uuid, text, text, int, text, text, text[], jsonb, boolean, int) to authenticated;
grant execute on function public.combat_resolve_attack(uuid, text, int, jsonb, text) to authenticated;
grant execute on function public.combat_attack_show_result(uuid, text, int) to authenticated;

-- 6. Realtime ------------------------------------------------------------------------------------
-- Only the public card is published (RLS filters what each user receives). The resolutions are not:
-- the DM client refetches the row when the card updates. Replica identity stays the default on both.

alter publication supabase_realtime add table public.combat_attacks;
