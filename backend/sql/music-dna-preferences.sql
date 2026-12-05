begin;

alter table public.app_users add column if not exists listener_type text;

create table if not exists public.user_dna_preferences (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  energy_offset integer not null default 0 check (energy_offset between -20 and 20),
  tempo_offset integer not null default 0 check (tempo_offset between -20 and 20),
  vocal_preference integer not null default 50 check (vocal_preference between 0 and 100),
  updated_at timestamptz not null default now()
);

alter table public.user_dna_preferences enable row level security;
grant select, insert, update on public.user_dna_preferences to service_role;

notify pgrst, 'reload schema';
commit;
