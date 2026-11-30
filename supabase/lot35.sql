-- Lot 35 : une piste par disque ajouté au mix (jusqu'à 30 pistes au lieu de 8).
alter table public.mix_tracks drop constraint if exists mix_tracks_lane_check;
alter table public.mix_tracks add constraint mix_tracks_lane_check check (lane is null or lane between 1 and 30);
