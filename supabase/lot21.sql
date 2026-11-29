-- Lot 21 : tableau de bord « Pilotage » (admin) — réponses aux décisions, informations à fournir, validation des livrables.
-- Accessible uniquement par le serveur (clé service_role) : RLS activée, aucune policy.
create table if not exists public.pilotage (
  key text primary key check (key ~ '^[a-z0-9_.-]{1,60}$'),
  answer text check (char_length(answer) <= 2000),
  note text check (char_length(note) <= 2000),
  updated_at timestamptz not null default now()
);
alter table public.pilotage enable row level security;
