-- Lot 91 : la table « follows » (suivi de DJ) existait déjà ; les vendeurs Discogs suivis vivent dans « seller_follows ».
drop trigger if exists follows_limit on public.follows;
drop function if exists public.limit_follows();
drop policy if exists follows_owner_all on public.follows;

create table if not exists public.seller_follows (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  seller       text not null check (char_length(seller) between 1 and 100),
  last_seen_at timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  primary key (user_id, seller)
);
alter table public.seller_follows enable row level security;
drop policy if exists seller_follows_owner_all on public.seller_follows;
create policy seller_follows_owner_all on public.seller_follows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.limit_seller_follows() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.seller_follows where user_id = new.user_id) >= 30 then
    raise exception 'Limite de 30 vendeurs suivis atteinte';
  end if;
  return new;
end $$;
drop trigger if exists seller_follows_limit on public.seller_follows;
create trigger seller_follows_limit before insert on public.seller_follows for each row execute function public.limit_seller_follows();
