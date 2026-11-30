-- Lot 31 : mesure d'usage minimale (écoute complète, saut, clic achat) pour les indicateurs 6 et 7.
-- Aucune donnée personnelle : ni identifiant, ni adresse IP, ni cookie. On garde seulement le type d'événement,
-- le vendeur dont le bac est écouté et le jour. Les événements ne sont envoyés qu'avec le consentement (bannière).
-- Accessible uniquement par le serveur (service_role) : RLS activée, aucune policy.
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  event text not null check (event in ('listen_complete','skip','buy_click')),
  seller text not null check (seller ~ '^[A-Za-z0-9._-]{1,40}$'),
  day date not null default ((now() at time zone 'Europe/Paris')::date),
  created_at timestamptz not null default now()
);
create index if not exists usage_events_day_idx on public.usage_events (day desc, event);
alter table public.usage_events enable row level security;
