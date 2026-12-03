-- Rests and class resources (onda B, ficha).
-- hit_dice_used: how many hit dice are spent. resources: [{name,max,used,recharge:'short'|'long'}],
-- validated by the app (lib/rest.ts parseResources). Both are on the character row, so the
-- existing owner and DM policies already cover them.
alter table public.characters
  add column if not exists hit_dice_used integer not null default 0 check (hit_dice_used >= 0),
  add column if not exists resources jsonb not null default '[]'::jsonb check (jsonb_typeof(resources) = 'array');
