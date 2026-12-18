-- Lot 92 : swap de vinyles entre membres (bibliothèques saisies par les membres, aucune donnée Discogs conservée).

create table if not exists public.swap_profiles (
  user_id      uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  city         text check (city is null or char_length(city) <= 120),
  lat          double precision check (lat between -90 and 90),
  lng          double precision check (lng between -180 and 180),
  meet_local   boolean not null default true,
  ship_europe  boolean not null default true,
  created_at   timestamptz not null default now()
);
alter table public.swap_profiles enable row level security;
drop policy if exists swap_profiles_read on public.swap_profiles;
create policy swap_profiles_read on public.swap_profiles for select to authenticated using (true);
drop policy if exists swap_profiles_write on public.swap_profiles;
create policy swap_profiles_write on public.swap_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.swap_records (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  artist     text not null check (char_length(artist) between 1 and 120),
  title      text not null check (char_length(title) between 1 and 160),
  label      text check (label is null or char_length(label) <= 120),
  condition  text check (condition is null or char_length(condition) <= 40),
  value_eur  numeric(8,2) check (value_eur is null or (value_eur >= 0 and value_eur <= 100000)),
  release_id bigint,
  video_id   text check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{6,20}$'),
  status     text not null default 'swap' check (status in ('swap','keep','want','done')),
  created_at timestamptz not null default now()
);
create index if not exists swap_records_user_idx on public.swap_records (user_id, status);
alter table public.swap_records enable row level security;

create or replace function public.swap_limit_records() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.swap_records where user_id = new.user_id and status <> 'done') >= 400 then
    raise exception 'Limite de 400 disques atteinte';
  end if;
  return new;
end $$;
drop trigger if exists swap_records_limit on public.swap_records;
create trigger swap_records_limit before insert on public.swap_records for each row execute function public.swap_limit_records();

create table if not exists public.swap_proposals (
  id         uuid primary key default gen_random_uuid(),
  from_user  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  handover   text not null default 'hand' check (handover in ('hand','ship')),
  status     text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists swap_proposals_from_idx on public.swap_proposals (from_user);
create index if not exists swap_proposals_to_idx on public.swap_proposals (to_user);
alter table public.swap_proposals enable row level security;

create or replace function public.swap_is_participant(pid uuid) returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.swap_proposals p where p.id = pid and auth.uid() in (p.from_user, p.to_user));
$$;

drop policy if exists swap_proposals_read on public.swap_proposals;
create policy swap_proposals_read on public.swap_proposals for select to authenticated using (auth.uid() in (from_user, to_user));
drop policy if exists swap_proposals_insert on public.swap_proposals;
create policy swap_proposals_insert on public.swap_proposals for insert to authenticated with check (from_user = auth.uid() and status = 'pending');
drop policy if exists swap_proposals_update on public.swap_proposals;
create policy swap_proposals_update on public.swap_proposals for update to authenticated using (auth.uid() in (from_user, to_user)) with check (auth.uid() in (from_user, to_user));

create or replace function public.swap_check_proposal() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.swap_proposals where from_user = new.from_user and status = 'pending') >= 20 then
      raise exception 'Limite de 20 propositions en attente atteinte';
    end if;
    return new;
  end if;
  if new.from_user <> old.from_user or new.to_user <> old.to_user then raise exception 'Modification interdite'; end if;
  if new.status <> old.status then
    if not (
      (old.status = 'pending'  and new.status in ('accepted','declined') and auth.uid() = old.to_user) or
      (old.status = 'pending'  and new.status = 'cancelled' and auth.uid() = old.from_user) or
      (old.status = 'accepted' and new.status in ('done','cancelled'))
    ) then raise exception 'Changement de statut non autorisé'; end if;
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists swap_proposals_check on public.swap_proposals;
create trigger swap_proposals_check before insert or update on public.swap_proposals for each row execute function public.swap_check_proposal();

create table if not exists public.swap_proposal_items (
  proposal_id uuid not null references public.swap_proposals(id) on delete cascade,
  record_id   uuid not null references public.swap_records(id) on delete cascade,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  primary key (proposal_id, record_id)
);
alter table public.swap_proposal_items enable row level security;
create or replace function public.swap_record_in_my_proposal(rid uuid) returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.swap_proposal_items i join public.swap_proposals p on p.id = i.proposal_id where i.record_id = rid and auth.uid() in (p.from_user, p.to_user));
$$;
drop policy if exists swap_items_read on public.swap_proposal_items;
create policy swap_items_read on public.swap_proposal_items for select to authenticated using (public.swap_is_participant(proposal_id));
drop policy if exists swap_items_insert on public.swap_proposal_items;
create policy swap_items_insert on public.swap_proposal_items for insert to authenticated with check (
  exists (select 1 from public.swap_proposals p where p.id = proposal_id and p.from_user = auth.uid() and p.status = 'pending' and owner_id in (p.from_user, p.to_user))
  and exists (select 1 from public.swap_records r where r.id = record_id and r.user_id = owner_id)
);

drop policy if exists swap_records_owner on public.swap_records;
create policy swap_records_owner on public.swap_records for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists swap_records_members_read on public.swap_records;
create policy swap_records_members_read on public.swap_records for select to authenticated
  using ((status in ('swap','want') and exists (select 1 from public.swap_profiles sp where sp.user_id = swap_records.user_id)) or public.swap_record_in_my_proposal(id));

create table if not exists public.swap_messages (
  id          uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.swap_proposals(id) on delete cascade,
  sender      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists swap_messages_prop_idx on public.swap_messages (proposal_id, created_at);
alter table public.swap_messages enable row level security;
drop policy if exists swap_messages_read on public.swap_messages;
create policy swap_messages_read on public.swap_messages for select to authenticated using (public.swap_is_participant(proposal_id));
drop policy if exists swap_messages_insert on public.swap_messages;
create policy swap_messages_insert on public.swap_messages for insert to authenticated with check (sender = auth.uid() and public.swap_is_participant(proposal_id));

create table if not exists public.swap_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  target_user uuid not null references auth.users(id) on delete cascade,
  proposal_id uuid references public.swap_proposals(id) on delete set null,
  reason      text not null check (char_length(reason) between 3 and 1000),
  created_at  timestamptz not null default now()
);
alter table public.swap_reports enable row level security;
drop policy if exists swap_reports_insert on public.swap_reports;
create policy swap_reports_insert on public.swap_reports for insert to authenticated with check (reporter = auth.uid());
