"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import { useT } from "@/lib/i18n";
import CityPicker, { type CityValue } from "@/components/CityPicker";
import { REC_COLS, distanceKm, recKey, type SwapProfile, type SwapRecord } from "@/lib/swap";

type Member = SwapProfile & { swaps: SwapRecord[]; match: number; km: number | null };

/** Swapper : choisir un profil (nom, ville, modes de remise) puis explorer les bibliothèques des autres membres. */
export default function EchangerPage() {
  const t = useT();
  const { session, ready } = useSession();
  const uid = session?.user.id ?? null;
  const [profile, setProfile] = useState<SwapProfile | null | undefined>(undefined);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [mode, setMode] = useState<"near" | "ship">("near");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !uid) return;
    void (async () => {
      const { data: me } = await sb.from("swap_profiles").select("*").eq("user_id", uid).maybeSingle();
      setProfile((me as SwapProfile | null) ?? null);
      if (!me) return;
      const [{ data: profs }, { data: recs }, { data: mine }] = await Promise.all([
        sb.from("swap_profiles").select("*").neq("user_id", uid).limit(500),
        sb.from("swap_records").select(REC_COLS).in("status", ["swap", "want"]).neq("user_id", uid).limit(5000),
        sb.from("swap_records").select(REC_COLS).eq("user_id", uid).in("status", ["swap", "want"]).limit(500),
      ]);
      const myWant = new Set(((mine ?? []) as SwapRecord[]).filter((r) => r.status === "want").map(recKey));
      const mySwap = new Set(((mine ?? []) as SwapRecord[]).filter((r) => r.status === "swap").map(recKey));
      const byUser = new Map<string, SwapRecord[]>();
      for (const r of (recs ?? []) as SwapRecord[]) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]);
      const list: Member[] = ((profs ?? []) as SwapProfile[]).map((p) => {
        const rs = byUser.get(p.user_id) ?? [];
        const swaps = rs.filter((r) => r.status === "swap");
        const match = swaps.filter((r) => myWant.has(recKey(r))).length + rs.filter((r) => r.status === "want" && mySwap.has(recKey(r))).length;
        return { ...p, swaps, match, km: distanceKm(me as SwapProfile, p) };
      }).filter((m) => m.swaps.length > 0);
      setMembers(list);
    })();
  }, [uid]);

  const shown = useMemo(() => {
    if (!members || !profile) return [];
    const list = members.filter((m) => (mode === "near" ? m.meet_local && m.km !== null && m.km <= 60 : m.ship_europe && profile.ship_europe));
    return list.sort((a, b) => b.match - a.match || (a.km ?? 1e9) - (b.km ?? 1e9));
  }, [members, mode, profile]);

  if (!ready) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (!session) {
    return (
      <div className="fav-page swap-visitor">
        <p className="mono-label" style={{ color: "var(--red)" }}>Swapper</p>
        <h1 className="display">{t("Échange, ne rachète pas.", "Swap, don't rebuy.")}</h1>
        <p className="muted swap-lead">{t("Ajoute ta bibliothèque, écoute celles des autres membres et propose un swap : en main propre dans ta ville, ou par envoi en Europe avec frais partagés.", "Add your library, listen to other members' records and propose a swap: in person in your city, or shipped within Europe with shared costs.")}</p>
        <div className="control-meta swap-cta">
          <Link href="/connexion?mode=inscription&next=/echanger" className="btn">{t("Créer un compte", "Create an account")}</Link>
          <Link href="/connexion?next=/echanger" className="btn-ghost">{t("Se connecter", "Log in")}</Link>
        </div>
        <ol className="swap-steps">
          <li><span className="mono-label">01</span><strong>{t("Ajoute tes disques", "Add your records")}</strong><span className="muted">{t("Ceux que tu veux swapper, ceux que tu cherches.", "The ones you want to swap, the ones you're after.")}</span></li>
          <li><span className="mono-label">02</span><strong>{t("Écoute les autres bacs", "Listen to other crates")}</strong><span className="muted">{t("Des extraits pour choisir à l'oreille.", "Previews to choose by ear.")}</span></li>
          <li><span className="mono-label">03</span><strong>{t("Propose un swap", "Propose a swap")}</strong><span className="muted">{t("Main propre ou envoi en Europe, frais partagés.", "In person or shipped in Europe, shared costs.")}</span></li>
        </ol>
      </div>
    );
  }
  if (profile === undefined) return <div className="fav-page muted">{t("Chargement…", "Loading…")}</div>;
  if (profile === null) return <ProfileForm uid={uid!} onDone={setProfile} />;

  return (
    <div className="fav-page">
      <h1 className="display">{t("Swapper", "Swap")}</h1>
      <div className="control-meta" style={{ margin: "8px 0 14px" }}>
        <Link className="btn" href="/echanger/bibliotheque">{t("Ma bibliothèque", "My library")}</Link>
        <Link className="btn-ghost" href="/echanger/propositions">{t("Mes swaps", "My swaps")}</Link>
        <button type="button" className="chip" onClick={() => setProfile(null)}>{t("Mon profil", "My profile")} · {profile.city ?? "—"}</button>
      </div>
      <div className="swap-modes">
        <button type="button" className={`chip${mode === "near" ? " is-selected" : ""}`} onClick={() => setMode("near")}>{t("Près de moi (en main propre)", "Near me (in person)")}</button>
        <button type="button" className={`chip${mode === "ship" ? " is-selected" : ""}`} onClick={() => setMode("ship")}>{t("Envoi en Europe", "Shipping in Europe")}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {members === null ? (
        <p className="muted">{t("Chargement…", "Loading…")}</p>
      ) : shown.length === 0 ? (
        <p className="muted" style={{ marginTop: 14 }}>{mode === "near" ? t("Personne à moins de 60 km pour l'instant. Essaie l'envoi en Europe, ou invite des collectionneurs de ta ville.", "Nobody within 60 km yet. Try shipping within Europe, or invite collectors from your city.") : t("Aucun membre n'a encore de disque à swapper.", "No member has records to swap yet.")}</p>
      ) : (
        <div className="swap-list">
          {shown.map((m) => (
            <Link key={m.user_id} className="swap-card" href={`/echanger/membre/${m.user_id}`}>
              <div className="swap-card-top">
                <strong>{m.display_name}{m.city ? ` · ${m.city}` : ""}</strong>
                {m.match > 0 ? <span className="swap-tag swap-tag-on">{t("Match", "Match")} · {m.match}</span> : m.km !== null && <span className="swap-tag">{m.km} km</span>}
              </div>
              <div className="muted">{m.swaps.length} {t("disque(s) à swapper", "record(s) to swap")}</div>
              <div className="swap-peek">{m.swaps.slice(0, 3).map((r) => <span key={r.id} className="chip">{[r.artist, r.title].filter(Boolean).join(" – ")}</span>)}{m.swaps.length > 3 && <span className="chip">+{m.swaps.length - 3}</span>}</div>
            </Link>
          ))}
        </div>
      )}
      <p className="hint" style={{ marginTop: 22 }}>{t("Banger Tunes met en relation les membres ; les swaps (remise, envoi, état des disques) se règlent entre eux. Ne donne jamais ton adresse avant d'avoir confiance.", "Banger Tunes connects members; swaps (handover, shipping, condition) are settled between them. Never share your address before you trust the other person.")}</p>
    </div>
  );

}

function ProfileForm({ uid, onDone }: { uid: string; onDone: (p: SwapProfile) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [city, setCity] = useState<CityValue>(null);
  const [typed, setTyped] = useState("");
  const [local, setLocal] = useState(true);
  const [ship, setShip] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const sb = getSupabase();
    if (!sb) return;
    if (name.trim().length < 2) return setErr(t("Choisis un nom d'affichage (2 lettres minimum).", "Choose a display name (at least 2 letters)."));
    if (typed.trim() && !city) return setErr(t("Choisis ta ville dans la liste proposée.", "Pick your city from the list."));
    if (!city && local) return setErr(t("Indique ta ville pour les swaps en main propre, ou décoche cette option.", "Enter your city for in-person swaps, or untick that option."));
    if (!local && !ship) return setErr(t("Choisis au moins un mode de swap.", "Choose at least one swap mode."));
    setBusy(true);
    setErr(null);
    const row = { user_id: uid, display_name: name.trim(), city: city?.city ?? null, lat: city?.lat ?? null, lng: city?.lng ?? null, meet_local: local, ship_europe: ship };
    const { error } = await sb.from("swap_profiles").upsert(row);
    setBusy(false);
    if (error) return setErr(t("Impossible d'enregistrer pour le moment.", "Could not save right now."));
    onDone(row as SwapProfile);
  }
  return (
    <div className="fav-page">
      <h1 className="display">{t("Ton profil Swapper", "Your swap profile")}</h1>
      <p className="hint" style={{ margin: "8px 0 16px" }}>{t("Les autres membres voient ton nom et ta ville, jamais ton adresse ni ton e-mail.", "Other members see your name and city, never your address or e-mail.")}</p>
      <div className="form-stack" style={{ maxWidth: 420 }}>
        <div className="field"><label htmlFor="sw-name">{t("Nom d'affichage", "Display name")}</label><input id="sw-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="sw-city">{t("Ville", "City")}</label><CityPicker id="sw-city" onChange={(v, txt) => { setCity(v); setTyped(txt); }} /></div>
        <label className="hint" style={{ display: "flex", gap: 8 }}><input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} />{t("Je swappe en main propre dans ma ville", "I swap in person in my city")}</label>
        <label className="hint" style={{ display: "flex", gap: 8 }}><input type="checkbox" checked={ship} onChange={(e) => setShip(e.target.checked)} />{t("J'accepte l'envoi en Europe (frais partagés)", "I accept shipping within Europe (shared costs)")}</label>
        {err && <p className="error" role="alert">{err}</p>}
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{t("Enregistrer", "Save")}</button>
      </div>
    </div>
  );
}
