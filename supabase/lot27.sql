-- =====================================================================
-- Banger Tunes — lot 27 : fin d'un disque sur la timeline d'un mix (début et fin réglables)
-- À exécuter UNE SEULE FOIS. Les disques existants gardent leur durée par défaut (4 minutes).
-- =====================================================================
alter table public.mix_tracks add column if not exists end_seconds integer;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mix_tracks_end_check') then
    alter table public.mix_tracks add constraint mix_tracks_end_check
      check (end_seconds is null or (end_seconds > 0 and (start_seconds is null or end_seconds > start_seconds)));
  end if;
end $$;
