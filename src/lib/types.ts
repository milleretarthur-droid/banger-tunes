export type LiveStatus = "a_venir" | "en_cours" | "termine";

export type Dj = {
  id: string;
  user_id: string | null;
  name: string;
  slug: string;
  /** Type de profil : DJ ou magasin de vinyles (mêmes tarifs). */
  kind: "dj" | "store";
  bio: string | null;
  genre: string | null;
  discogs_url: string | null;
  instagram_url: string | null;
  photo_url: string | null;
  access_status: "gratuit" | "payant";
  /** Compte suspendu par l'administration : profil et lives masqués. */
  suspended: boolean;
  /** Adresse postale (magasins). */
  address: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  created_at: string;
};

export type Live = {
  id: string;
  dj_id: string;
  title: string;
  youtube_url: string | null;
  /** Image de présentation du live (https), affichée sur les cartes. */
  cover_url: string | null;
  scheduled_at: string | null;
  /** Adresse lisible de la régie : /regie/<slug>. */
  slug: string;
  /** Heure réelle du démarrage (sert à caler le replay). */
  started_at: string | null;
  /** Décalage en secondes entre le démarrage et le début de la vidéo. */
  replay_offset: number;
  status: LiveStatus;
  /** Position du disque en cours (0 = aucun disque lancé). */
  current_index: number;
  created_at: string;
};

export type LiveWithDj = Live & { dj: Dj | null };

export type Track = {
  id: string;
  live_id: string;
  position: number;
  title: string;
  artist: string;
  discogs_url: string | null;
  price: number | null;
  cover_url: string | null;
  /** Heure à laquelle le DJ a lancé ce disque (null = pas encore passé). */
  played_at: string | null;
  /** Le DJ indique que le disque est vendu. */
  sold: boolean;
  /** online : lien d'achat · store : achat en magasin uniquement · unreleased : inédit, pas à vendre. */
  sale_mode: "online" | "store" | "unreleased";
};

export type MixPlatform = "youtube" | "mixcloud" | "soundcloud";

export type Mix = {
  id: string;
  dj_id: string;
  title: string;
  slug: string;
  url: string;
  platform: MixPlatform;
  cover_url: string | null;
  created_at: string;
  /** « mix » classique ou « auto » (mix automatique composé à partir d'une sélection de disques). Absent avant le lot 22. */
  kind?: "mix" | "auto";
  /** Style musical (techno, house…), pour les filtres d'écoute. */
  style?: string | null;
  /** Durée du mix en minutes, pour les filtres d'écoute. */
  duration_minutes?: number | null;
};

export type MixWithDj = Mix & { dj: Dj | null };

export type MixTrack = {
  id: string;
  mix_id: string;
  position: number;
  title: string;
  artist: string;
  discogs_url: string | null;
  price: number | null;
  cover_url: string | null;
  sold: boolean;
  sale_mode: "online" | "store" | "unreleased";
  /** Moment du mix (en secondes) où le disque démarre ; null = non renseigné. */
  start_seconds: number | null;
  /** Piste (1, 2, 3…) de la timeline de l'éditeur ; null = piste 1 si une heure de passage existe. */
  lane?: number | null;
  /** Moment du mix (en secondes) où le disque s'arrête ; null = durée par défaut (4 minutes). */
  end_seconds?: number | null;
  /** Renseigné quand le disque vient d'un import du bac Discogs (prix et lien relevés à cette date). */
  imported_at?: string | null;
};
