-- Lot 31 : espace de travail des agents dans l'admin (pages lisibles + fil de conversation par livrable).
-- Arthur écrit dans l'admin (author = 'Arthur') ; les agents lisent au prochain passage planifié, répondent
-- (author = nom exact de l'agent) et renseignent read_at sur les messages d'Arthur traités.
-- Accessible uniquement par le serveur (service_role) : RLS activée, aucune policy.
create table if not exists public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.agent_journal(id) on delete cascade,
  author text not null check (char_length(author) between 2 and 40),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists agent_messages_journal_idx on public.agent_messages (journal_id, created_at);
create index if not exists agent_messages_unread_idx on public.agent_messages (read_at) where read_at is null;
alter table public.agent_messages enable row level security;
