-- Save the meeting and all reviewed decisions/tasks atomically as the caller.
create or replace function public.save_meeting_analysis(
  p_title text,
  p_summary text,
  p_source_content text,
  p_decisions jsonb,
  p_tasks jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_meeting_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.meetings (title, summary, source_content)
  values (
    btrim(p_title),
    nullif(btrim(p_summary), ''),
    nullif(btrim(p_source_content), '')
  )
  returning id into created_meeting_id;

  insert into public.decisions (meeting_id, content)
  select created_meeting_id, btrim(item.value ->> 'content')
  from pg_catalog.jsonb_array_elements(coalesce(p_decisions, '[]'::jsonb)) as item(value);

  insert into public.tasks (meeting_id, title, assignee, due_date)
  select
    created_meeting_id,
    btrim(item.value ->> 'title'),
    nullif(btrim(item.value ->> 'assignee'), ''),
    nullif(item.value ->> 'due_date', '')::date
  from pg_catalog.jsonb_array_elements(coalesce(p_tasks, '[]'::jsonb)) as item(value);

  return created_meeting_id;
end;
$$;

revoke all on function public.save_meeting_analysis(text, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_meeting_analysis(text, text, text, jsonb, jsonb) to authenticated;
