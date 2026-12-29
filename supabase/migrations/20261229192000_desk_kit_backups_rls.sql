-- The desk_kit_bak_* backup tables were made directly in Supabase without row level security
-- (Supabase advisor: "RLS Disabled in Public"). Turn it on: with no policies, the public key can no
-- longer read or change them. Nothing is deleted; the service role and the dashboard still see them.
do $$
declare t record;
begin
  for t in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and c.relname like 'desk\_kit\_bak%' and not c.relrowsecurity
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    raise notice 'RLS turned on for public.%', t.relname;
  end loop;
end $$;
