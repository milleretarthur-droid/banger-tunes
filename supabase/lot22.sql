-- =====================================================================
-- Banger Tunes — lot 22 : type de mix (mix / auto mix), style, durée, et import du bac Discogs
-- À exécuter UNE SEULE FOIS. Les mixes existants restent des « mix » classiques.
-- =====================================================================
alter table public.mixes add column if not exists kind text not null default 'mix';
alter table public.mixes add column if not exists style text;
alter table public.mixes add column if not exists duration_minutes integer;
alter table public.mix_tracks add column if not exists imported_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mixes_kind_check') then
    alter table public.mixes add constraint mixes_kind_check check (kind in ('mix', 'auto'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'mixes_style_check') then
    alter table public.mixes add constraint mixes_style_check check (style is null or char_length(style) between 1 and 40);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'mixes_duration_check') then
    alter table public.mixes add constraint mixes_duration_check check (duration_minutes is null or duration_minutes between 1 and 1440);
  end if;
end $$;

create index if not exists mixes_kind_idx on public.mixes (kind);
