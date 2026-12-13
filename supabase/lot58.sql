-- Lot 58 : favoris et wantlist des auditeurs, mesure d'impact pour les DJ.

-- 1. Favoris : lives, mixes et disques souhaités (wantlist). Chaque ligne appartient à son auteur.
create table if not exists public.favorites (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('live','mix','record')),
  ref         text not null check (char_length(ref) between 1 and 500),
  title       text not null check (char_length(title) between 1 and 200),
  subtitle    text check (char_length(subtitle) <= 200),
  url         text check (char_length(url) <= 500),
  price       numeric check (price >= 0),
  dj_id       uuid references public.djs(id) on delete set null,
  source_kind text check (source_kind in ('live','mix')),
  source_id   uuid,
  bought      boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (user_id, kind, ref)
);
alter table public.favorites enable row level security;
drop policy if exists favorites_owner_all on public.favorites;
create policy favorites_owner_all on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists favorites_source_idx on public.favorites (source_id) where source_id is not null;
create index if not exists favorites_ref_idx on public.favorites (kind, ref);

-- 2. Événements d'impact anonymes (aucun identifiant, aucune IP). Écrits par le serveur uniquement.
create table if not exists public.impact_events (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('live','mix')),
  target_id  uuid not null,
  event      text not null check (event in ('view','buy_click')),
  track      text check (char_length(track) <= 200),
  created_at timestamptz not null default now()
);
alter table public.impact_events enable row level security;
create index if not exists impact_events_target_idx on public.impact_events (kind, target_id, event);

-- 3. Tableau d'impact du DJ connecté : uniquement des compteurs sur ses propres lives et mixes.
create or replace function public.dj_impact()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  d uuid;
  res jsonb;
begin
  select id into d from public.djs where user_id = auth.uid();
  if d is null then
    return jsonb_build_object('items', '[]'::jsonb, 'clicks', '[]'::jsonb, 'wishes', '[]'::jsonb);
  end if;
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select 'live'::text as kind, l.id, l.title, l.slug, l.created_at,
          (select count(*) from public.impact_events e where e.kind = 'live' and e.target_id = l.id and e.event = 'view') as views,
          (select count(*) from public.impact_events e where e.kind = 'live' and e.target_id = l.id and e.event = 'buy_click') as buy_clicks,
          (select count(*) from public.favorites f where f.kind = 'live' and f.ref = l.id::text) as favorites,
          (select count(*) from public.favorites f where f.kind = 'record' and f.source_kind = 'live' and f.source_id = l.id) as wishes
        from public.lives l where l.dj_id = d
        union all
        select 'mix'::text, m.id, m.title, m.slug, m.created_at,
          (select count(*) from public.impact_events e where e.kind = 'mix' and e.target_id = m.id and e.event = 'view'),
          (select count(*) from public.impact_events e where e.kind = 'mix' and e.target_id = m.id and e.event = 'buy_click'),
          (select count(*) from public.favorites f where f.kind = 'mix' and f.ref = m.id::text),
          (select count(*) from public.favorites f where f.kind = 'record' and f.source_kind = 'mix' and f.source_id = m.id)
        from public.mixes m where m.dj_id = d
      ) x), '[]'::jsonb),
    'clicks', coalesce((
      select jsonb_agg(to_jsonb(r)) from (
        select e.kind, e.target_id as id, e.track, count(*) as n
        from public.impact_events e
        where e.event = 'buy_click' and e.track is not null
          and ((e.kind = 'live' and e.target_id in (select id from public.lives where dj_id = d))
            or (e.kind = 'mix' and e.target_id in (select id from public.mixes where dj_id = d)))
        group by e.kind, e.target_id, e.track order by count(*) desc limit 100
      ) r), '[]'::jsonb),
    'wishes', coalesce((
      select jsonb_agg(to_jsonb(w)) from (
        select f.source_kind as kind, f.source_id as id, f.title as track, count(*) as n
        from public.favorites f
        where f.kind = 'record' and f.source_id is not null
          and ((f.source_kind = 'live' and f.source_id in (select id from public.lives where dj_id = d))
            or (f.source_kind = 'mix' and f.source_id in (select id from public.mixes where dj_id = d)))
        group by f.source_kind, f.source_id, f.title order by count(*) desc limit 100
      ) w), '[]'::jsonb)
  ) into res;
  return res;
end;
$$;
revoke all on function public.dj_impact() from public, anon;
grant execute on function public.dj_impact() to authenticated;
