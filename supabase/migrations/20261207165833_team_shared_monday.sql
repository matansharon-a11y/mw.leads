-- Team members without their own monday token who save with the shared sync token (Matan, 8 Dec 2026).
-- Their name still signs every note and goes into MWP Leads' history and monday's "Last change in MWP Leads" column.
alter table public.team add column if not exists shared_monday boolean not null default false;
comment on column public.team.shared_monday is 'Saves go to monday with the shared sync token (Jeinna) when this person has no own monday token; notes and history still carry their name. Matan, 8 Dec 2026.';
