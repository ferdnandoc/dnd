-- Combat: the GM makes a secret attack public (after the fact or when confirming it).
-- combat_attack_publish(p_attack_id) flips the card from 'gm' to 'public' and does the same for the
-- dice-roll chat messages that belong to it: the attack roll (combat_attacks.attack_message_id) and
-- one message per damage part (damage[].message_id). Only messages that are still 'gm' are touched.
-- The GM-only saving throw message of a spell is not linked to the card and stays private.
-- Only the campaign's GM may call it; anyone else gets a generic error and nothing changes.
-- Idempotent: a second call finds nothing left to flip.
-- SECURITY DEFINER because chat_messages has no update policy or grant (messages are immutable for
-- clients); the function checks is_campaign_dm itself and only ever sets visibility to 'public'
-- on rows of the card's own campaign.
--
-- ROLLBACK (run as postgres):
--   drop function public.combat_attack_publish(uuid);

create or replace function public.combat_attack_publish(p_attack_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_card public.combat_attacks;
  v_ids  uuid[];
begin
  select * into v_card from public.combat_attacks where id = p_attack_id for update;
  if v_card.id is null or not public.is_campaign_dm(v_card.campaign_id) then
    raise exception 'not the campaign dm';
  end if;

  select coalesce(array_agg(distinct s.m), '{}'::uuid[]) into v_ids
    from (
      select v_card.attack_message_id as m
      union all
      select (p.value->>'message_id')::uuid
        from jsonb_array_elements(case when jsonb_typeof(v_card.damage) = 'array' then v_card.damage else '[]'::jsonb end) p
       where p.value->>'message_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ) s
   where s.m is not null;

  update public.chat_messages
     set visibility = 'public'
   where id = any (v_ids)
     and campaign_id = v_card.campaign_id
     and visibility = 'gm';

  update public.combat_attacks
     set visibility = 'public'
   where id = v_card.id
     and visibility = 'gm';
end;
$$;

revoke all on function public.combat_attack_publish(uuid) from public, anon;
grant execute on function public.combat_attack_publish(uuid) to authenticated;
