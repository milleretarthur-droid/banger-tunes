-- Lot 64 : nouveaux tarifs.
-- À exécuter UNE SEULE FOIS, après billing.sql et lot2.sql. Sans danger : on remplace deux fonctions et on ajoute des crédits offerts.
--  * 3 lives offerts par compte (au lieu d'1) ;
--  * l'abonnement mensuel devient illimité, comme l'annuel (plus de plafond de 5 lives) ;
--  * les packs de 5 lives achetés à l'unité restent des crédits « purchase » (créés par le webhook Stripe).

create or replace function public.grant_free_live()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.user_id is not distinct from new.user_id then
      return new;
    end if;
  end if;

  insert into public.free_live_grants (user_id) values (new.user_id)
  on conflict do nothing;

  if found then
    insert into public.live_credits (user_id, source)
    select new.user_id, 'free_first_live' from generate_series(1, 3);
  end if;

  return new;
end;
$$;

-- Les comptes qui avaient déjà reçu leur live offert complètent jusqu'à 3 (ceux déjà consommés comptent).
insert into public.live_credits (user_id, source)
select g.user_id, 'free_first_live'
from public.free_live_grants g
cross join lateral generate_series(
  1,
  greatest(0, 3 - (select count(*) from public.live_credits c where c.user_id = g.user_id and c.source = 'free_first_live')::int)
);

create or replace function public.consume_live_allowance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uid       uuid := auth.uid();
  dj_owner  uuid;
  sub       public.subscriptions%rowtype;
  cred      public.live_credits%rowtype;
begin
  if uid is null then
    return new;
  end if;

  select user_id into dj_owner from public.djs where id = new.dj_id;
  if dj_owner is distinct from uid then
    return new; -- les règles RLS refuseront cette écriture
  end if;

  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  -- Abonnement actif (mensuel ou annuel) : lives illimités.
  select * into sub
    from public.subscriptions
   where user_id = uid
     and status in ('active', 'trialing')
     and current_period_end + interval '1 day' > now()
   order by (plan = 'annual') desc, current_period_end desc
   limit 1;

  if found then
    insert into public.live_usage (user_id, live_id, source)
    values (uid, new.id, sub.plan);
    return new;
  end if;

  -- Sinon : d'abord les lives offerts, puis les lives des packs achetés.
  select * into cred
    from public.live_credits
   where user_id = uid and used_at is null
   order by (source = 'free_first_live') desc, created_at
   limit 1
   for update;

  if found then
    update public.live_credits
       set used_at = now(), live_id = new.id
     where id = cred.id;
    insert into public.live_usage (user_id, live_id, source)
    values (uid, new.id, cred.source);
    return new;
  end if;

  raise exception 'NO_ENTITLEMENT: aucun live disponible, choisis une offre'
    using errcode = 'P0001';
end;
$$;
