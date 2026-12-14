-- Lot 84 : vendeur Discogs d'un disque en favori, pour regrouper les envois.
alter table public.favorites add column if not exists seller text check (seller is null or char_length(seller) <= 100);
