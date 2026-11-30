-- Give every meeting and its child records a single authenticated owner.
-- The default lets PostgREST inserts use the current Supabase Auth user.
begin;

alter table public.meetings
  add column user_id uuid not null default auth.uid()
  references auth.users(id) on delete cascade;

alter table public.meetings
  add constraint meetings_id_user_id_key unique (id, user_id);

alter table public.decisions
  add column user_id uuid not null default auth.uid()
  references auth.users(id) on delete cascade;
alter table public.decisions drop constraint decisions_meeting_id_fkey;
alter table public.decisions
  add constraint decisions_meeting_owner_fkey
  foreign key (meeting_id, user_id)
  references public.meetings(id, user_id) on delete cascade;

alter table public.tasks
  add column user_id uuid not null default auth.uid()
  references auth.users(id) on delete cascade;
alter table public.tasks drop constraint tasks_meeting_id_fkey;
alter table public.tasks
  add constraint tasks_meeting_owner_fkey
  foreign key (meeting_id, user_id)
  references public.meetings(id, user_id) on delete cascade;

create index meetings_user_id_idx on public.meetings(user_id);
create index decisions_user_id_idx on public.decisions(user_id);
create index tasks_user_id_idx on public.tasks(user_id);

revoke all on table public.meetings, public.decisions, public.tasks from anon, authenticated;
grant select, insert, update, delete on table public.meetings, public.decisions, public.tasks to authenticated;

create policy "Users can view their own meetings"
  on public.meetings for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own meetings"
  on public.meetings for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own meetings"
  on public.meetings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own meetings"
  on public.meetings for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can view their own decisions"
  on public.decisions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own decisions"
  on public.decisions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own decisions"
  on public.decisions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own decisions"
  on public.decisions for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can view their own tasks"
  on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own tasks"
  on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own tasks"
  on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own tasks"
  on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
