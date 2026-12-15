-- Lot 87 : vendeurs suivis, playlists partageables, préférence du Weekly Dig.

-- 1. Vendeurs Discogs suivis (aucune donnée Discogs conservée : seulement le nom du vendeur et la dernière visite).
create table if not exists public.follows (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  seller       text not null check (char_length(seller) between 1 and 100),
  last_seen_at timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  primary key (user_id, seller)
);
alter table public.follows enable row level security;
drop policy if exists follows_owner_all on public.follows;
create policy follows_owner_all on public.follows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.limit_follows() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.follows where user_id = new.user_id) >= 30 then
    raise exception 'Limite de 30 vendeurs suivis atteinte';
  end if;
  return new;
end $$;
drop trigger if exists follows_limit on public.follows;
create trigger follows_limit before insert on public.follows for each row execute function public.limit_follows();

-- 2. Playlists : privées par défaut, publiques par lien si leur auteur le décide.
create table if not exists public.playlists (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  is_public  boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.playlists enable row level security;
drop policy if exists playlists_owner_all on public.playlists;
create policy playlists_owner_all on public.playlists for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists playlists_public_read on public.playlists;
create policy playlists_public_read on public.playlists for select to anon, authenticated using (is_public);

create table if not exists public.playlist_items (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  ref         text not null check (char_length(ref) between 1 and 500),
  title       text not null check (char_length(title) between 1 and 200),
  subtitle    text check (char_length(subtitle) <= 200),
  url         text check (char_length(url) <= 500),
  price       numeric check (price >= 0),
  release_id  bigint,
  video_id    text check (video_id is null or char_length(video_id) <= 20),
  seller      text check (seller is null or char_length(seller) <= 100),
  created_at  timestamptz not null default now(),
  primary key (playlist_id, ref)
);
alter table public.playlist_items enable row level security;
drop policy if exists playlist_items_owner_all on public.playlist_items;
create policy playlist_items_owner_all on public.playlist_items for all to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = auth.uid()));
drop policy if exists playlist_items_public_read on public.playlist_items;
create policy playlist_items_public_read on public.playlist_items for select to anon, authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id and p.is_public));

create or replace function public.limit_playlists() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.playlists where user_id = new.user_id) >= 50 then
    raise exception 'Limite de 50 playlists atteinte';
  end if;
  return new;
end $$;
drop trigger if exists playlists_limit on public.playlists;
create trigger playlists_limit before insert on public.playlists for each row execute function public.limit_playlists();

create or replace function public.limit_playlist_items() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.playlist_items where playlist_id = new.playlist_id) >= 500 then
    raise exception 'Limite de 500 disques par playlist atteinte';
  end if;
  return new;
end $$;
drop trigger if exists playlist_items_limit on public.playlist_items;
create trigger playlist_items_limit before insert on public.playlist_items for each row execute function public.limit_playlist_items();

-- 3. Weekly Dig : consentement explicite (désactivé par défaut) et jeton de désinscription en un clic.
create table if not exists public.email_prefs (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  weekly_dig boolean not null default false,
  token      uuid not null default gen_random_uuid() unique,
  updated_at timestamptz not null default now()
);
alter table public.email_prefs enable row level security;
drop policy if exists email_prefs_owner_all on public.email_prefs;
create policy email_prefs_owner_all on public.email_prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
