-- Lot 30 : pilotage fusionné avec le tableau de bord des agents.
-- 1) Les clés « lot_A », « lot_B »… (majuscules) étaient refusées par la contrainte : « Marquer déployé » échouait en silence.
alter table public.pilotage drop constraint if exists pilotage_key_check;
alter table public.pilotage add constraint pilotage_key_check check (key ~ '^[A-Za-z0-9_.-]{1,60}$');
-- 2) Décisions posées par les agents (réponses d'Arthur dans l'admin) et protocole lu par les agents planifiés.
create table if not exists public.agent_decisions (
  id uuid primary key default gen_random_uuid(),
  day date not null default ((now() at time zone 'Europe/Paris')::date),
  agent text not null check (char_length(agent) between 2 and 40),
  question text not null check (char_length(question) between 5 and 400),
  why text check (char_length(why) <= 800),
  options jsonb not null default '[]'::jsonb,
  reco text check (char_length(reco) <= 20),
  answer text check (char_length(answer) <= 2000),
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists agent_decisions_open_idx on public.agent_decisions (answered_at, day desc);
alter table public.agent_decisions enable row level security;
create table if not exists public.agent_protocol (
  key text primary key check (key ~ '^[a-z0-9_-]{1,40}$'),
  body text not null check (char_length(body) <= 30000),
  updated_at timestamptz not null default now()
);
alter table public.agent_protocol enable row level security;
