-- Table log: rows written by one call keep the order they were written in.
-- now() is the start of the transaction, so the attack roll and the damage roll of one attack had the
-- same created_at and the log broke the tie by random id: half of the time the damage came first.
-- clock_timestamp() gives each row its own time. The attack card is written after its rolls, so it
-- changes too and still comes under them. Only the defaults change; old rows stay as they are.
--
-- ROLLBACK (run as postgres):
--   alter table public.chat_messages alter column created_at set default now();
--   alter table public.combat_attacks alter column created_at set default now();

alter table public.chat_messages alter column created_at set default clock_timestamp();
alter table public.combat_attacks alter column created_at set default clock_timestamp();
