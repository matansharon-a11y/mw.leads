-- Matan, 8 Dec 2026: people added straight in Supabase (shared_monday) stay on the team when the
-- Deploy workflow re-sends the TEAM secret, and people who left (team_removed) are never added back by it.
create table if not exists public.team_removed (
  email text primary key check (email = lower(email)),
  removed_at timestamptz not null default now(),
  note text not null default ''
);
alter table public.team_removed enable row level security;
insert into public.team_removed (email, note) values ('eliranamir247@gmail.com', 'No longer with MWP (Matan, 8 Dec 2026)')
on conflict (email) do nothing;

create or replace function public.set_team(people jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.team
   where email not in (select lower(x ->> 'email') from jsonb_array_elements(people) x)
     and not shared_monday;
  insert into public.team (email, name)
    select lower(x ->> 'email'), x ->> 'name' from jsonb_array_elements(people) x
     where lower(x ->> 'email') not in (select email from public.team_removed)
  on conflict (email) do update set name = excluded.name;
  delete from public.team where email in (select email from public.team_removed);
end $$;
revoke all on function public.set_team(jsonb) from public, anon, authenticated;
