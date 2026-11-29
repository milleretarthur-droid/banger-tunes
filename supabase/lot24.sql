-- =====================================================================
-- Banger Tunes — lot 24 : pistes (1, 2, 3…) de la timeline d'un mix
-- À exécuter UNE SEULE FOIS. Les disques existants gardent leur heure de passage (piste 1 par défaut).
-- =====================================================================
alter table public.mix_tracks add column if not exists lane smallint;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mix_tracks_lane_check') then
    alter table public.mix_tracks add constraint mix_tracks_lane_check check (lane is null or lane between 1 and 8);
  end if;
end $$;
