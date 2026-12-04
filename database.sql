-- Task Manager Extended - demonstration schema
-- Kateryna Kalyna, Vistula student ID 72354
--
-- Run this whole file once in the Supabase SQL Editor of the demonstration
-- project named in config.json. It creates two NEW tables and leaves the
-- original public.tasks table of the basic Task Manager untouched.
--
-- WARNING: this is a demonstration setup. Every anonymous visitor may read and
-- change every row. Use test data only - never real personal data.

begin;

-- ---------------------------------------------------------------------------
-- Parent table: one row per category ("one" side of the relationship)
-- ---------------------------------------------------------------------------
create table if not exists public.extended_categories (
  id   bigint generated always as identity primary key,
  name text not null unique check (char_length(btrim(name)) between 1 and 80)
);

-- "work" and "Work" must not both exist
create unique index if not exists extended_categories_normalized_name_idx
  on public.extended_categories (lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- Child table: many tasks per category ("many" side of the relationship)
-- category_id is NOT NULL, so every task must belong to a category, and the
-- foreign key makes PostgREST expose the embedded resource used by api.js:
--   select=*,categories:extended_categories(name)
-- ---------------------------------------------------------------------------
create table if not exists public.extended_tasks (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(btrim(title)) between 1 and 160),
  description text check (char_length(description) <= 2000),
  completed   boolean not null default false,
  category_id bigint not null
                references public.extended_categories (id)
                on update cascade
                on delete restrict
);

create index if not exists extended_tasks_category_idx
  on public.extended_tasks (category_id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- RLS is enabled on both tables, then narrow policies are added for the
-- anonymous role used by the publishable key. Categories can be read and
-- created but never edited or deleted, so no task can lose its parent row.
-- ---------------------------------------------------------------------------
alter table public.extended_categories enable row level security;
alter table public.extended_tasks      enable row level security;

revoke all on public.extended_categories, public.extended_tasks from anon, authenticated;

grant usage on schema public to anon;
grant select on public.extended_categories, public.extended_tasks to anon;
grant insert (name) on public.extended_categories to anon;
grant insert (title, description, completed, category_id) on public.extended_tasks to anon;
grant update (title, description, completed, category_id) on public.extended_tasks to anon;
grant delete on public.extended_tasks to anon;
grant usage on sequence public.extended_categories_id_seq to anon;
grant usage on sequence public.extended_tasks_id_seq to anon;

drop policy if exists extended_categories_read on public.extended_categories;
create policy extended_categories_read
  on public.extended_categories for select to anon using (true);

drop policy if exists extended_categories_add on public.extended_categories;
create policy extended_categories_add
  on public.extended_categories for insert to anon with check (true);

drop policy if exists extended_tasks_read on public.extended_tasks;
create policy extended_tasks_read
  on public.extended_tasks for select to anon using (true);

drop policy if exists extended_tasks_add on public.extended_tasks;
create policy extended_tasks_add
  on public.extended_tasks for insert to anon with check (true);

drop policy if exists extended_tasks_edit on public.extended_tasks;
create policy extended_tasks_edit
  on public.extended_tasks for update to anon using (true) with check (true);

drop policy if exists extended_tasks_remove on public.extended_tasks;
create policy extended_tasks_remove
  on public.extended_tasks for delete to anon using (true);

-- ---------------------------------------------------------------------------
-- Demonstration data. "Reading" is left without tasks on purpose, so the
-- statistics page can show a category whose task count is zero.
-- ---------------------------------------------------------------------------
insert into public.extended_categories (name)
values ('University'), ('Work'), ('Personal'), ('Reading')
on conflict do nothing;

insert into public.extended_tasks (title, description, completed, category_id)
select v.title, v.description, v.completed, c.id
from (values
  ('Submit the Team Project assignment', 'Publish the extended task manager and send the URL.', false, 'University'),
  ('Prepare the statistics page',         'Totals, completion rate and tasks per category.',      true,  'University'),
  ('Answer the client brief',             'Reply with the quote for the landing page.',           false, 'Work'),
  ('Book the dentist',                    null,                                                   true,  'Personal')
) as v(title, description, completed, category)
join public.extended_categories c on c.name = v.category
where not exists (select 1 from public.extended_tasks);

-- Make PostgREST pick up the new tables and the foreign key right away.
notify pgrst, 'reload schema';

commit;
