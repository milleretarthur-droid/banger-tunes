-- =====================================================================
-- Banger Tunes — lot 26 (lot B) : emails de bienvenue
-- À exécuter UNE SEULE FOIS.
-- =====================================================================

-- La table des emails accepte les deux nouveaux emails de bienvenue.
alter table public.email_templates drop constraint if exists email_templates_key_check;
alter table public.email_templates
  add constraint email_templates_key_check check (key in ('subscribe_confirm', 'live_alert', 'welcome_dj', 'welcome_store'));

-- Pour n'envoyer l'email de bienvenue qu'une seule fois par profil.
alter table public.djs add column if not exists welcome_sent_at timestamptz;
-- Les profils déjà existants ne reçoivent pas d'email de bienvenue rétroactif.
update public.djs set welcome_sent_at = now() where welcome_sent_at is null;
