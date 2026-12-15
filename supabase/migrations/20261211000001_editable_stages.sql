-- Stages are no longer fixed. Every new project still starts with the usual 6, but the
-- office can rename them, add more and remove ones a project doesn't need.
-- Field users keep what they had: status, % and notes on their projects' stages.

-- Any number of stages, numbered from 1.
alter table public.stages drop constraint stages_position_check;
alter table public.stages add constraint stages_position_check check (position >= 1);
alter table public.stages add constraint stages_name_check check (length(trim(name)) > 0);

comment on table public.stages is
  'A project''s stages. Created as the usual 6 with the project; the office can rename, add and remove them.';

-- The office may rename and renumber. Field users may not, nor move dates.
-- A stage never moves to another project.
create or replace function private.guard_stage_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.project_id is distinct from old.project_id then
    raise exception 'A stage can''t move to another project' using errcode = '42501';
  end if;

  if (select auth.uid()) is null or private.is_staff() then
    return new;
  end if;

  if new.position is distinct from old.position or new.name is distinct from old.name then
    raise exception 'Only the office can rename stages' using errcode = '42501';
  end if;
  if new.start_date is distinct from old.start_date
     or new.finish_date is distinct from old.finish_date then
    raise exception 'Only the office can change stage dates' using errcode = '42501';
  end if;
  return new;
end;
$$;

create policy "Staff add stages" on public.stages for insert to authenticated
  with check ((select private.is_staff()));
create policy "Staff remove stages" on public.stages for delete to authenticated
  using ((select private.is_staff()));
