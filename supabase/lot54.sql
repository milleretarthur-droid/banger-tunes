-- Lot 54 : pochettes trouvées automatiquement (MusicBrainz / Cover Art Archive), une par disque (artiste + titre).
-- cover_url null = déjà cherché, rien trouvé (on ne recherche pas en boucle).
create table if not exists public.record_covers (
  key text primary key,
  artist text not null,
  title text not null,
  cover_url text,
  source text,
  checked_at timestamptz not null default now()
);

alter table public.record_covers enable row level security;

-- Lecture publique (les pochettes s'affichent pour tout le monde) ; écriture réservée au serveur (clé service_role).
drop policy if exists "record_covers lecture publique" on public.record_covers;
create policy "record_covers lecture publique" on public.record_covers for select using (true);
