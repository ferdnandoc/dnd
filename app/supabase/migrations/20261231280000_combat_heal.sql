-- Combat: heal a combatant (R4 of docs/superpowers/plans/2026-12-05-revisao-automacao-ataques-magias.md).
-- One function for healing and temporary hit points that enforces the rules in one statement:
--   * healing never goes past the maximum and never lowers a creature already above it;
--   * temporary hit points do not add up: the pool becomes the larger of the old and the new one;
--   * a dead creature (monster at 0, character with three failed death saves) is not revived unless
--     p_revive is true; a creature that is only down at 0 comes back, and its death saves are cleared.
-- SECURITY INVOKER on purpose, like combat_apply_damage and combat_apply_healing: row level security
-- decides who may write. The GM writes monster hit points (the stats table has only the GM policy);
-- a player writes only their own character sheet. Nothing is loosened. The row is locked with
-- FOR UPDATE so two concurrent calls (GM and player) add up instead of overwriting each other.
-- Returns hp, hp_max, hp_temp, how much was healed, how many temporary hit points were gained and a
-- reason ('dead' when nothing was written). Callers never get hit points they could not already read.
--
-- ROLLBACK (run as postgres):
--   drop function public.combat_heal_combatant(uuid, int, boolean, boolean);

create or replace function public.combat_heal_combatant(
  p_combatant_id uuid,
  p_amount       int,
  p_temp         boolean default false,
  p_revive       boolean default false
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_character uuid;
  v_hp        int;
  v_max       int;
  v_temp      int;
  v_failures  int;
  v_new_hp    int;
  v_new_temp  int;
  v_dead      boolean;
begin
  if p_amount is null or p_amount < 0 or p_amount > 10000 or p_temp is null or p_revive is null then
    raise exception 'invalid amount';
  end if;

  select c.character_id into v_character from public.encounter_combatants c where c.id = p_combatant_id;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  if v_character is not null then
    select ch.hit_points_current, ch.hit_points_max, ch.hit_points_temp, ch.death_save_failures
      into v_hp, v_max, v_temp, v_failures
      from public.characters ch where ch.id = v_character for update;
    v_dead := coalesce(v_failures, 0) >= 3;
  else
    select s.hp, s.hp_max, s.hp_temp into v_hp, v_max, v_temp
      from public.encounter_combatant_stats s where s.combatant_id = p_combatant_id for update;
    v_dead := v_hp = 0;
  end if;
  if v_hp is null then
    raise exception 'not allowed or no hit points';
  end if;

  if v_dead and not p_revive then
    return jsonb_build_object('hp', v_hp, 'hp_max', v_max, 'hp_temp', v_temp,
                              'healed', 0, 'temp_gained', 0, 'reason', 'dead');
  end if;

  v_new_hp := v_hp;
  v_new_temp := v_temp;
  if p_temp then
    v_new_temp := greatest(v_temp, p_amount);
  else
    v_new_hp := greatest(v_hp, least(v_hp + p_amount, v_max));
  end if;

  if v_character is not null then
    update public.characters
       set hit_points_current = v_new_hp,
           hit_points_temp = v_new_temp,
           death_save_successes = case when v_new_hp > 0 then 0 else death_save_successes end,
           death_save_failures = case when v_new_hp > 0 then 0 else death_save_failures end
     where id = v_character;
  else
    update public.encounter_combatant_stats
       set hp = v_new_hp, hp_temp = v_new_temp
     where combatant_id = p_combatant_id;
  end if;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  return jsonb_build_object('hp', v_new_hp, 'hp_max', v_max, 'hp_temp', v_new_temp,
                            'healed', v_new_hp - v_hp, 'temp_gained', v_new_temp - v_temp, 'reason', null);
end;
$$;

revoke all on function public.combat_heal_combatant(uuid, int, boolean, boolean) from public, anon;
grant execute on function public.combat_heal_combatant(uuid, int, boolean, boolean) to authenticated;
