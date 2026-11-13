create or replace function public.characters_campaign_id_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.campaign_id is distinct from old.campaign_id then
    raise exception 'characters.campaign_id cannot be changed';
  end if;
  return new;
end;
$$;

create trigger characters_campaign_id_immutable
  before update of campaign_id on public.characters
  for each row
  execute function public.characters_campaign_id_immutable();
