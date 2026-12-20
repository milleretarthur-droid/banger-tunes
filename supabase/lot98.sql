-- Lot 98 : liaison d'un compte Banger Tunes à un compte Discogs (OAuth 1.0a, lecture seule).
-- Les jetons sont chiffrés côté serveur. RLS activée SANS politique : seule la clé service_role peut lire ou écrire.
create table if not exists public.discogs_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discogs_username text,
  access_token text,
  access_secret text,
  pending_token text unique,
  pending_secret text,
  pending_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.discogs_links enable row level security;
revoke all on public.discogs_links from anon, authenticated;
