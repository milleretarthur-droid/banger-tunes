-- Lot 82 : favoris jouables (playlist) : identifiant de la fiche Discogs et vidéo trouvée, pour réécouter un disque ajouté depuis le Digger.
alter table public.favorites add column if not exists release_id bigint;
alter table public.favorites add column if not exists video_id text check (video_id is null or char_length(video_id) <= 20);
