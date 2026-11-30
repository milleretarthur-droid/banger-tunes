-- Lot 29 : journal quotidien des agents (admin > Agents).
-- Les agents y écrivent leur avancement toute la journée ; Arthur valide le soir dans l'admin.
-- Accessible uniquement par le serveur (service_role) : RLS activée, aucune policy.
create table if not exists public.agent_journal (
  id uuid primary key default gen_random_uuid(),
  day date not null default ((now() at time zone 'Europe/Paris')::date),
  agent text not null check (char_length(agent) between 2 and 40),
  title text not null check (char_length(title) between 3 and 200),
  summary text check (char_length(summary) <= 1500),
  body text check (char_length(body) <= 20000),
  status text not null default 'en_cours' check (status in ('en_cours','a_valider','valide','a_modifier')),
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_journal_day_idx on public.agent_journal (day desc, agent);
alter table public.agent_journal enable row level security;
