-- When a corrected version is published, the version it replaces is marked superseded (kept for history).
create or replace function public.supersede_previous_prediction() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and new.supersedes_id is not null then
    update public.predictions set status = 'superseded' where id = new.supersedes_id and status = 'published';
  end if;
  return new;
end $$;
create trigger predictions_supersede after insert or update of status on public.predictions
  for each row execute function public.supersede_previous_prediction();
