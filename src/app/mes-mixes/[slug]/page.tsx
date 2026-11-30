"use client";

import MixcloudAuto from "@/components/MixcloudAuto";
import ImageUpload from "@/components/ImageUpload";
import MixTimeline, { laneOf } from "@/components/MixTimeline";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { formatPrice } from "@/lib/format";
import { cleanStyle, formatTimestamp, MIX_STYLES, mixTypeLabel, parseMixUrl, parseTimestamp, PLATFORM_LABEL } from "@/lib/mixes";
import { parseSellerUsername } from "@/lib/discogs-url";
import type { BacRecord } from "./ImportBac";
import { getSupabase } from "@/lib/supabase";
import { removeOldImage } from "@/lib/images";
import { useBac } from "@/lib/useBac";
import { soldCandidates } from "@/lib/sold-sync";
import { safeHttpsUrl } from "@/lib/urls";
import { useSession } from "@/lib/useSession";
import { useLang, useT } from "@/lib/i18n";
import type { Dj, Mix, MixTrack } from "@/lib/types";

/** Édition d'un mix : lien, disques (avec heure de passage), mode de vente, ordre. */
export default function MixEditorPage() {
  const { slug } = useParams<{ slug: string }>();
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { session, ready } = useSession();
  const userId = session?.user.id ?? null;
  const [dj, setDj] = useState<Dj | null>(null);
  const [mix, setMix] = useState<Mix | null>(null);
  const [tracks, setTracks] = useState<MixTrack[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [newMode, setNewMode] = useState<MixTrack["sale_mode"]>("online");

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId) return;
    const { data: d } = await sb.from("djs").select("*").eq("user_id", userId).maybeSingle();
    if (!d) return setState("missing");
    setDj(d as Dj);
    const { data: m } = await sb.from("mixes").select("*").eq("slug", slug).eq("dj_id", (d as Dj).id).maybeSingle();
    if (!m) return setState("missing");
    setMix(m as Mix);
    const { data: tr } = await sb.from("mix_tracks").select("*").eq("mix_id", (m as Mix).id).order("position");
    setTracks((tr as MixTrack[] | null) ?? []);
    setState("ok");
  }, [userId, slug]);

  useEffect(() => {
    void load();
  }, [load]);

  // Bac Discogs en direct : chargé à l'ouverture depuis le lien enregistré dans le profil du DJ.
  const bac = useBac();
  const [seller, setSeller] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState<{ title: string; style: string; duration: string } | null>(null);
  const tracksRef = useRef<MixTrack[]>([]);
  tracksRef.current = tracks;
  const profileSeller = dj ? parseSellerUsername(dj.discogs_url ?? "") : null;

  useEffect(() => {
    setCover(mix?.cover_url ?? null);
  }, [mix?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dès que le bac du profil est lu en entier : les disques importés qui n'y sont plus passent en « Vendu ».
  const syncedAt = useRef(0);
  useEffect(() => {
    const sbc = getSupabase();
    const l = bac.loaded;
    if (!sbc || !l || !l.complete || !profileSeller || l.seller !== profileSeller || l.at === syncedAt.current || state !== "ok") return;
    syncedAt.current = l.at;
    const live = new Set(bac.items.map((r) => /\/sell\/item\/(\d+)/.exec(r.url)?.[1]).filter((v): v is string => Boolean(v)));
    const ids = soldCandidates(tracksRef.current, live);
    if (ids.length === 0) return;
    void sbc
      .from("mix_tracks")
      .update({ sold: true })
      .in("id", ids)
      .then(({ error: err }) => {
        if (err) return;
        setTracks((list) => list.map((x) => (ids.includes(x.id) ? { ...x, sold: true } : x)));
        setInfo(`${ids.length} ${t("disque(s) passé(s) en « Vendu » : ils ne sont plus dans ton bac Discogs.", "record(s) marked “Sold”: they are no longer in your Discogs crate.")}`);
      });
  }, [bac.loaded, bac.items, profileSeller, state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Un bac chargé avec succès est gardé en mémoire dans le profil (s'il n'en a pas encore) : plus besoin de le retaper.
  const autoSaved = useRef(false);
  useEffect(() => {
    const l = bac.loaded;
    if (autoSaved.current || state !== "ok" || !dj || dj.discogs_url || !l || !l.seller || bac.items.length === 0) return;
    autoSaved.current = true;
    void saveCrateInProfile(l.seller);
  }, [bac.loaded, bac.items, profileSeller, state, dj]); // eslint-disable-line react-hooks/exhaustive-deps

  // Premier chargement automatique du bac du profil.
  const autoLoaded = useRef(false);
  useEffect(() => {
    if (state !== "ok" || autoLoaded.current || !profileSeller) return;
    autoLoaded.current = true;
    setSeller(profileSeller);
    void bac.load(profileSeller);
  }, [state, profileSeller]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="regie muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) {
    return (
      <div className="regie">
        <Link href={`/connexion?next=/mes-mixes/${slug}`} className="btn">{t("Se connecter", "Log in")}</Link>
      </div>
    );
  }
  if (state === "loading") return <div className="regie muted">{t("Chargement…", "Loading…")}</div>;
  if (state === "missing" || !mix || !dj) {
    return (
      <div className="regie">
        <p className="muted">{t("Mix introuvable.", "Mix not found.")}</p>
        <Link href="/regie" className="link">← {t("Mon espace", "My space")}</Link>
      </div>
    );
  }

  const sb = getSupabase();
  const fail = (what: string, msg: string) => setError(`${what} : ${msg}`);

  async function saveMix(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sb || !mix) return;
    setError(null);
    setInfo(null);
    const form = new FormData(e.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const parsed = parseMixUrl(String(form.get("url") ?? ""));
    if (!title) return setError(t("Le titre est obligatoire.", "The title is required."));
    if (!parsed) return setError(t("Lien non reconnu : colle l'adresse d'un mix Mixcloud, SoundCloud ou YouTube.", "Link not recognised: paste the address of a Mixcloud, SoundCloud or YouTube mix."));
    const kind = String(form.get("kind") ?? "mix") === "auto" ? "auto" : "mix";
    const style = cleanStyle(String(form.get("style") ?? ""));
    const durRaw = String(form.get("duration") ?? "").trim();
    const duration = durRaw ? Math.round(Number(durRaw)) : null;
    if (duration !== null && (!Number.isFinite(duration) || duration < 1 || duration > 1440)) {
      return setError(t("Durée invalide : écris un nombre de minutes entre 1 et 1440.", "Invalid duration: enter a number of minutes between 1 and 1440."));
    }
    const { data, error: err } = await sb.from("mixes").update({ title, url: parsed.url, platform: parsed.platform, kind, style, duration_minutes: duration, cover_url: cover }).eq("id", mix.id).select().single();
    if (err) return fail(t("Enregistrement impossible", "Could not save"), `${err.message} (${t("le SQL du lot 22 a-t-il été lancé dans Supabase ?", "has the lot 22 SQL been run in Supabase?")})`);
    if (cover !== mix.cover_url) void removeOldImage(sb, mix.cover_url);
    setMix(data as Mix);
    setDraft(null);
    setEditOpen(false);
    setInfo(t("Enregistré.", "Saved."));
  }

  async function deleteMix() {
    if (!sb || !mix) return;
    if (!window.confirm(t("Supprimer ce mix et sa liste de disques ?", "Delete this mix and its list of records?"))) return;
    const { error: err } = await sb.from("mixes").delete().eq("id", mix.id);
    if (err) return fail(t("Suppression impossible", "Could not delete"), err.message);
    router.push("/regie");
  }

  async function addTrack(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sb || !mix) return;
    setError(null);
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const start = parseTimestamp(String(form.get("start") ?? ""));
    if (start === undefined) return setError(t("Heure invalide : écris par exemple 12:30 ou 1:02:10.", "Invalid time: write for example 12:30 or 1:02:10."));
    const discogsRaw = newMode === "online" ? String(form.get("discogs_url") ?? "").trim() : "";
    if (discogsRaw && !safeHttpsUrl(discogsRaw)) return setError(t("Le lien doit être une adresse web en https://…", "The link must be a web address starting with https://…"));
    const priceRaw = newMode === "unreleased" ? "" : String(form.get("price") ?? "").trim();
    const position = tracks.reduce((max, x) => Math.max(max, x.position), 0) + 1;
    const { data, error: err } = await sb
      .from("mix_tracks")
      .insert({
        mix_id: mix.id,
        position,
        title: String(form.get("title") ?? "").trim(),
        artist: String(form.get("artist") ?? "").trim(),
        discogs_url: discogsRaw || null,
        price: priceRaw ? Number(priceRaw) : null,
        sale_mode: newMode,
        start_seconds: start,
      })
      .select()
      .single();
    if (err) return fail(t("Ajout impossible", "Could not add"), err.message);
    formEl.reset();
    setNewMode("online");
    setTracks((list) => [...list, data as MixTrack]);
  }

  async function removeTrack(id: string) {
    if (!sb) return;
    setError(null);
    const { error: err } = await sb.from("mix_tracks").delete().eq("id", id);
    if (err) return fail(t("Suppression impossible", "Could not delete"), err.message);
    setTracks((list) => list.filter((x) => x.id !== id));
  }

  async function patchTrack(tk: MixTrack, patch: Partial<MixTrack>) {
    if (!sb) return;
    setError(null);
    const { error: err } = await sb.from("mix_tracks").update(patch).eq("id", tk.id);
    if (err) return fail(t("Mise à jour impossible", "Could not update"), "lane" in patch || "end_seconds" in patch ? `${err.message} (${t("les SQL des lots 24 et 27 ont-ils été lancés dans Supabase ?", "have the lot 24 and 27 SQL been run in Supabase?")})` : err.message);
    setTracks((list) => list.map((x) => (x.id === tk.id ? { ...x, ...patch } : x)));
  }

  async function changeMode(tk: MixTrack, mode: MixTrack["sale_mode"]) {
    if (mode === tk.sale_mode) return;
    await patchTrack(tk, mode === "unreleased" ? { sale_mode: mode, discogs_url: null, price: null } : { sale_mode: mode });
  }

  async function changeStart(tk: MixTrack) {
    const raw = window.prompt(t("Heure de passage (ex. 12:30 ou 1:02:10). Vide = aucune.", "Start time (e.g. 12:30 or 1:02:10). Empty = none."), formatTimestamp(tk.start_seconds));
    if (raw === null) return;
    const v = parseTimestamp(raw);
    if (v === undefined) return setError(t("Heure invalide : écris par exemple 12:30 ou 1:02:10.", "Invalid time: write for example 12:30 or 1:02:10."));
    const end = v !== null && tk.end_seconds != null && tk.end_seconds <= v ? null : tk.end_seconds;
    await patchTrack(tk, v === null ? { start_seconds: null, lane: null, end_seconds: null } : { start_seconds: v, end_seconds: end ?? null });
  }

  /** Dépose un disque du bac directement sur une piste : il est créé dans le mix, à l'heure choisie. */
  async function addFromCrate(r: BacRecord, spot: { lane: number; start: number }) {
    if (!sb || !mix) return;
    setError(null);
    const position = tracks.reduce((max, x) => Math.max(max, x.position), 0) + 1;
    const { data, error: err } = await sb
      .from("mix_tracks")
      .insert({
        mix_id: mix.id,
        position,
        title: r.title.slice(0, 160),
        artist: r.artist.slice(0, 160),
        discogs_url: safeHttpsUrl(r.url),
        price: r.currency === "EUR" && r.price != null && r.price >= 0 ? r.price : null,
        sale_mode: "online" as const,
        start_seconds: spot.start,
        lane: spot.lane,
        imported_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (err) return fail(t("Ajout impossible", "Could not add"), `${err.message} (${t("les SQL des lots 22 et 24 ont-ils été lancés dans Supabase ?", "have the lot 22 and 24 SQL been run in Supabase?")})`);
    setTracks((list) => [...list, data as MixTrack]);
  }

  /** Enregistre le bac saisi dans le profil du DJ (il se charge ensuite tout seul à chaque ouverture). */
  async function saveCrateInProfile(name?: string) {
    const username = parseSellerUsername(name ?? seller);
    if (!sb || !dj || !username) return;
    const { data, error: err } = await sb.from("djs").update({ discogs_url: `https://www.discogs.com/seller/${username}/profile` }).eq("id", dj.id).select().single();
    if (err) return fail(t("Enregistrement du bac impossible", "Could not save the crate"), err.message);
    setDj(data as Dj);
    setInfo(t("Bac enregistré dans ton profil.", "Crate saved in your profile."));
  }

  /** Déplace un disque (piste et début) en gardant sa durée, ou le retire de la timeline. */
  async function placeTrack(tk: MixTrack, spot: { lane: number; start: number } | null) {
    if (!spot) return patchTrack(tk, { lane: null, start_seconds: null, end_seconds: null });
    const keep = tk.end_seconds != null && tk.start_seconds != null ? tk.end_seconds - tk.start_seconds : null;
    await patchTrack(tk, { lane: spot.lane, start_seconds: spot.start, end_seconds: keep != null ? spot.start + keep : null });
  }

  /** Début et fin réglés avec les poignées de la timeline. */
  async function resizeTrack(tk: MixTrack, range: { start: number; end: number }) {
    await patchTrack(tk, { start_seconds: range.start, end_seconds: range.end });
  }

  async function changeEnd(tk: MixTrack) {
    if (tk.start_seconds == null) return setError(t("Place d'abord le disque (heure de passage), puis règle sa fin.", "First place the record (start time), then set its end."));
    const raw = window.prompt(t("Fin du disque (ex. 16:30 ou 1:08:00). Vide = durée par défaut (4 min).", "Record end (e.g. 16:30 or 1:08:00). Empty = default length (4 min)."), formatTimestamp(tk.end_seconds ?? null));
    if (raw === null) return;
    const v = parseTimestamp(raw);
    if (v === undefined) return setError(t("Heure invalide : écris par exemple 16:30 ou 1:08:00.", "Invalid time: write for example 16:30 or 1:08:00."));
    if (v !== null && v <= tk.start_seconds) return setError(t("La fin doit être après le début.", "The end must be after the start."));
    await patchTrack(tk, { end_seconds: v });
  }

  /** Remet la liste dans l'ordre de la timeline : disques placés par heure de passage, puis ceux qui ne le sont pas. */
  async function sortByTimeline() {
    if (!sb || !mix) return;
    const placed = tracks.filter((x) => laneOf(x) != null).sort((a, b) => (a.start_seconds ?? 0) - (b.start_seconds ?? 0) || (laneOf(a) ?? 1) - (laneOf(b) ?? 1));
    const rest = tracks.filter((x) => laneOf(x) == null);
    const ordered = [...placed, ...rest];
    const before = tracks;
    setTracks(ordered.map((x, i) => ({ ...x, position: i + 1 })));
    const { error: err } = await sb.rpc("reorder_mix_tracks", { p_mix_id: mix.id, p_ids: ordered.map((x) => x.id) });
    if (err) {
      setTracks(before);
      fail(t("Changement d'ordre impossible", "Could not change the order"), err.message);
    }
  }

  async function move(index: number, delta: -1 | 1) {
    if (!sb || !mix) return;
    const target = index + delta;
    if (target < 0 || target >= tracks.length) return;
    const ordered = [...tracks];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    const before = tracks;
    setTracks(ordered.map((x, i) => ({ ...x, position: i + 1 })));
    const { error: err } = await sb.rpc("reorder_mix_tracks", { p_mix_id: mix.id, p_ids: ordered.map((x) => x.id) });
    if (err) {
      setTracks(before);
      fail(t("Changement d'ordre impossible", "Could not change the order"), err.message);
    }
  }

  return (
    <div className="regie">
      <Link href="/regie" className="link">← {t("Mon espace", "My space")}</Link>
      <h1 className="display" style={{ marginTop: 10 }}>{mix.title}</h1>
      <p className="muted">
        {mixTypeLabel(mix)} · {PLATFORM_LABEL[mix.platform]} ·{" "}
        <Link href={`/mix/${mix.slug}`} className="link">{t("Voir la page publique", "View the public page")} →</Link>
      </p>

      <h2 className="display">{t("Le mix", "The mix")}</h2>
      <form
        className="panel"
        onSubmit={saveMix}
        onInput={(e) => {
          const f = e.currentTarget;
          const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement | null)?.value ?? "";
          setDraft({ title: v("title"), style: v("style"), duration: v("duration") });
        }}
      >
        <div className="mix-preview">
          {cover ? <img className="mix-preview-art" src={cover} alt="" /> : <div className="mix-preview-art mix-preview-none" aria-hidden="true">♪</div>}
          <div className="mix-preview-body">
            <p className="mix-preview-title">{draft?.title || mix.title}</p>
            <p className="muted">
              {[mixTypeLabel(mix), (draft ? draft.style : mix.style) || null, (draft ? draft.duration : mix.duration_minutes) ? `${draft ? draft.duration : mix.duration_minutes} min` : null, PLATFORM_LABEL[mix.platform]].filter(Boolean).join(" · ")}
            </p>
            {info && <p className="info">{info}</p>}
          </div>
          <div className="control-meta mix-preview-actions">
            <button className="btn" type="submit">{t("Enregistrer", "Save")}</button>
            <button className="btn-ghost" type="button" aria-expanded={editOpen} onClick={() => setEditOpen((o) => !o)}>{editOpen ? t("Replier", "Fold") : t("Modifier", "Edit")}</button>
          </div>
        </div>
        <div className="form-grid" style={{ display: editOpen ? undefined : "none", marginTop: 18 }}>
        <div className="field">
          <label htmlFor="m-title">{t("Titre", "Title")}</label>
          <input id="m-title" name="title" required maxLength={120} defaultValue={mix.title} />
        </div>
        <div className="field">
          <label htmlFor="m-url">{t("Lien du mix", "Mix link")}</label>
          <input id="m-url" name="url" type="url" required defaultValue={mix.url} />
        </div>
        <MixcloudAuto ids={{ url: "m-url", title: "m-title", style: "m-style", duration: "m-duration" }} cover={{ value: cover, set: setCover }} onFilled={(text) => { setInfo(`${text} ${t("Vérifie, puis enregistre.", "Check, then save.")}`); setEditOpen(false); }} />
        <div className="field">
          <label htmlFor="m-kind">{t("Type", "Type")}</label>
          <select id="m-kind" name="kind" defaultValue={mix.kind === "auto" ? "auto" : "mix"}>
            <option value="mix">{t("Mix (enregistré par un DJ)", "Mix (recorded by a DJ)")}</option>
            <option value="auto">{t("Auto mix (mix automatique composé à partir d'une sélection de disques)", "Auto mix (automatic mix built from a selection of records)")}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="m-style">{t("Style", "Style")}</label>
          <input id="m-style" name="style" list="mix-styles" maxLength={40} defaultValue={mix.style ?? ""} placeholder={t("Techno, house, disco…", "Techno, house, disco…")} />
          <datalist id="mix-styles">{MIX_STYLES.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
        <div className="field">
          <label htmlFor="m-duration">{t("Durée (minutes)", "Duration (minutes)")}</label>
          <input id="m-duration" name="duration" type="number" min="1" max="1440" step="1" inputMode="numeric" defaultValue={mix.duration_minutes ?? ""} placeholder="60" />
          <span className="hint">{t("Style et durée servent aux filtres d'écoute (par exemple : replay d'1 h de techno).", "Style and duration drive the listening filters (for example: a 1 h techno replay).")}</span>
        </div>
        {userId && (
          <ImageUpload userId={userId} kind="cover" label={t("Image du mix (reprise de Mixcloud, modifiable)", "Mix image (taken from Mixcloud, editable)")} value={cover} onChange={setCover} />
        )}
        <div className="control-meta">
          <button className="btn" type="submit">{t("Enregistrer", "Save")}</button>
          <button className="btn-ghost" type="button" onClick={deleteMix}>{t("Supprimer le mix", "Delete the mix")}</button>
        </div>
        </div>
      </form>

      <h2 className="display">{t("Les disques du mix", "Records in the mix")}</h2>
      <div className="panel">
        <MixTimeline
          mix={mix}
          tracks={tracks}
          onPlace={placeTrack}
          onResize={resizeTrack}
          onDropCrate={addFromCrate}
          onSort={sortByTimeline}
          crate={{ seller, setSeller, onLoad: () => void bac.load(seller), loading: bac.loading, progress: bac.progress, error: bac.error, items: bac.items, profileSeller, onSaveProfile: () => void saveCrateInProfile() }}
        />
        {tracks.length === 0 ? (
          <p className="muted">{t("Ajoute les disques dans l'ordre où ils passent. L'heure de passage est facultative, mais elle permet à l'auditeur de sauter directement au disque.", "Add the records in the order they play. The start time is optional, but lets listeners jump straight to the record.")}</p>
        ) : (
          tracks.map((tk, i) => (
            <div key={tk.id} className="edit-row">
              <span className="track-pos">{i + 1}</span>
              <div>
                <div>{tk.title}</div>
                <div className="track-artist">
                  {tk.artist}
                  {tk.price != null ? ` · ${formatPrice(tk.price, lang)}` : ""}
                </div>
              </div>
              <div className="row-actions">
                <button className="chip" onClick={() => void changeStart(tk)} title={t("Modifier l'heure de passage", "Edit the start time")}>
                  ⏱ {tk.start_seconds != null ? formatTimestamp(tk.start_seconds) : t("heure", "time")}
                </button>
                {tk.start_seconds != null && (
                  <button className="chip" onClick={() => void changeEnd(tk)} title={t("Modifier la fin du disque", "Edit the record end")}>
                    → {tk.end_seconds != null ? formatTimestamp(tk.end_seconds) : t("fin", "end")}
                  </button>
                )}
                <select className="mode-select" value={tk.sale_mode} onChange={(e) => void changeMode(tk, e.target.value as MixTrack["sale_mode"])} aria-label={t("Mode de vente", "Sale mode")}>
                  <option value="online">{t("En ligne", "Online")}</option>
                  {(dj.kind === "store" || tk.sale_mode === "store") && <option value="store">{t("En magasin", "In store")}</option>}
                  <option value="unreleased">Unreleased</option>
                </select>
                <button className={`chip${tk.sold ? " is-selected" : ""}`} onClick={() => void patchTrack(tk, { sold: !tk.sold })} aria-pressed={tk.sold}>
                  {tk.sold ? t("Vendu", "Sold") : t("Disponible", "Available")}
                </button>
                <button className="btn-ghost btn-icon" onClick={() => void move(i, -1)} disabled={i === 0} aria-label={`${t("Monter", "Move up")} ${tk.title}`}>▲</button>
                <button className="btn-ghost btn-icon" onClick={() => void move(i, 1)} disabled={i === tracks.length - 1} aria-label={`${t("Descendre", "Move down")} ${tk.title}`}>▼</button>
                <button className="btn-ghost" onClick={() => void removeTrack(tk.id)}>{t("Supprimer", "Delete")}</button>
              </div>
            </div>
          ))
        )}

        <details className="add-manual" open={addOpen} onToggle={(e) => setAddOpen(e.currentTarget.open)} style={{ marginTop: 22 }}>
        <summary className="link">{t("Ajouter un disque à la main (option)", "Add a record by hand (optional)")}</summary>
        <form className="form-grid" onSubmit={addTrack} style={{ marginTop: 14 }}>
          <div className="field">
            <label htmlFor="mt-title">{t("Titre", "Title")}</label>
            <input id="mt-title" name="title" required maxLength={160} />
          </div>
          <div className="field">
            <label htmlFor="mt-artist">{t("Artiste", "Artist")}</label>
            <input id="mt-artist" name="artist" required maxLength={160} />
          </div>
          <div className="field">
            <label htmlFor="mt-start">{t("Heure de passage (facultatif)", "Start time (optional)")}</label>
            <input id="mt-start" name="start" placeholder="12:30" inputMode="numeric" maxLength={8} />
          </div>
          <div className="field">
            <label htmlFor="mt-mode">{t("Mode de vente", "Sale mode")}</label>
            <select id="mt-mode" value={newMode} onChange={(e) => setNewMode(e.target.value as MixTrack["sale_mode"])}>
              <option value="online">{t("En ligne (lien d'achat)", "Online (purchase link)")}</option>
              {dj.kind === "store" && <option value="store">{t("En magasin uniquement", "In store only")}</option>}
              <option value="unreleased">{t("Unreleased (inédit, ni lien ni achat)", "Unreleased (no link, not for sale)")}</option>
            </select>
          </div>
          {newMode === "online" && (
            <div className="field">
              <label htmlFor="mt-link">{t("Lien d'achat", "Purchase link")}</label>
              <input id="mt-link" name="discogs_url" type="url" placeholder={t("https://… (annonce du disque)", "https://… (record listing)")} />
            </div>
          )}
          {newMode !== "unreleased" && (
            <div className="field">
              <label htmlFor="mt-price">{t("Prix (€)", "Price (€)")}</label>
              <input id="mt-price" name="price" type="number" min="0" step="0.01" />
            </div>
          )}
          <button className="btn" type="submit">{t("Ajouter le disque", "Add the record")}</button>
        </form>
        </details>
        {error && <p className="error">{error}</p>}
        {info && <p className="info">{info}</p>}

      </div>
    </div>
  );
}
