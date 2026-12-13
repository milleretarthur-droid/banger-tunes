-- Lot 65 : mix mis à la une sur l'accueil (choisi par l'administrateur).
-- À exécuter UNE SEULE FOIS. Un seul élément à la une : un live OU un mix (le serveur efface l'autre).
alter table public.site_settings add column if not exists featured_mix_id uuid references public.mixes(id) on delete set null;
