"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { safeNext, useSession } from "@/lib/useSession";
import CreatorFields from "@/components/CreatorFields";
import type { CityValue } from "@/components/CityPicker";
import { parseCreatorForm } from "@/lib/creator-profile";
import { useT } from "@/lib/i18n";

type Mode = "login" | "signup";
const DISCOGS_ERR: Record<string, (t: (fr: string, en: string) => string) => string> = {
  refuse: (t) => t("Connexion Discogs annulée.", "Discogs sign-in cancelled."),
  expire: (t) => t("La demande a expiré. Réessaie.", "The request expired. Try again."),
  limite: (t) => t("Trop d'essais. Réessaie dans une minute.", "Too many attempts. Try again in a minute."),
  indisponible: (t) => t("Connexion Discogs indisponible pour le moment.", "Discogs sign-in is unavailable right now."),
  erreur: (t) => t("Connexion Discogs impossible. Réessaie.", "Discogs sign-in failed. Try again."),
};

export default function ConnexionPage() {
  const router = useRouter();
  const t = useT();
  const { session, ready } = useSession();
  const [mode, setMode] = useState<Mode>("login");
  const [next, setNext] = useState("");
  const [account, setAccount] = useState<"listener" | "creator">("listener");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cityRef = useRef<{ value: CityValue; typed: string }>({ value: null, typed: "" });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNext(safeNext(params.get("next")) ?? "");
    if (params.get("mode") === "inscription") setMode("signup");
    const d = params.get("discogs");
    if (d) setError(DISCOGS_ERR[d]?.(t) ?? null);
    // Retour de « Se connecter avec Discogs » : jeton à usage unique dans le fragment de l'adresse.
    const m = /[#&]dg=([^&]+)/.exec(window.location.hash);
    const sb = getSupabase();
    if (m && sb) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
      void sb.auth.verifyOtp({ token_hash: decodeURIComponent(m[1]), type: "magiclink" }).then(({ error: err }) => {
        if (err) setError(t("Connexion Discogs impossible. Réessaie.", "Discogs sign-in failed. Try again."));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Connecté : retour à la page d'origine ; sinon « Mon espace » pour un DJ ou un magasin, « Mes favoris » pour un auditeur.
  useEffect(() => {
    if (!ready || !session) return;
    if (next) return void router.replace(next);
    const sb = getSupabase();
    if (!sb) return;
    void sb.from("djs").select("id").eq("user_id", session.user.id).maybeSingle().then(({ data }) => {
      router.replace(data || session.user.user_metadata?.signup_profile ? "/regie" : "/favoris");
    });
  }, [ready, session, next, router]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const sb = getSupabase();
    if (!sb) return;

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    // Inscription : on valide d'abord le profil (DJ ou magasin) avant de créer le compte.
    let profile = null;
    if (mode === "signup" && account === "creator") {
      const parsed = parseCreatorForm(form, cityRef.current, t);
      if ("error" in parsed) return setError(parsed.error);
      profile = parsed.profile;
    }
    setBusy(true);

    if (mode === "login") {
      const { error: err } = await sb.auth.signInWithPassword({ email, password });
      if (err) setError(t("Email ou mot de passe incorrect.", "Incorrect email or password."));
    } else {
      if (password.length < 8) {
        setError(t("Le mot de passe doit contenir au moins 8 caractères.", "The password must be at least 8 characters long."));
        setBusy(false);
        return;
      }
      const { data, error: err } = await sb.auth.signUp({
        email,
        password,
        // Le profil est enregistré dans le compte, puis créé automatiquement à la première connexion.
        options: { emailRedirectTo: `${window.location.origin}${next || (profile ? "/regie" : "/favoris")}`, data: { signup_profile: profile } },
      });
      if (err) {
        setError(t("Inscription impossible. Vérifie ton email et réessaie.", "Sign-up failed. Check your email address and try again."));
      } else if (!data.session) {
        setInfo(t("Un email de confirmation vient de t'être envoyé. Clique sur le lien qu'il contient pour activer ton compte.", "A confirmation email has just been sent to you. Click the link inside to activate your account."));
      }
    }
    setBusy(false);
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="regie">
        <h1 className="display">{t("Connexion", "Log in")}</h1>
        <div className="panel">{t("Supabase n'est pas encore connecté (variables d'environnement manquantes).", "Supabase is not connected yet (missing environment variables).")}</div>
      </div>
    );
  }

  return (
    <div className="regie auth-wrap">
      <aside className="auth-benefits" aria-label={t("Pourquoi un compte", "Why an account")}>
        <p className="mono-label" style={{ color: "var(--red)" }}>Banger Tunes</p>
        <h2 className="display">{t("Garde tout ce que tu écoutes.", "Keep everything you listen to.")}</h2>
        <ul>
          <li><strong>{t("Favoris et playlists", "Favourites and playlists")}</strong><span>{t("Retrouve les lives, mixes et disques qui t'ont plu.", "Find the lives, mixes and records you liked.")}</span></li>
          <li><strong>Wantlist</strong><span>{t("Sois prévenu quand un disque cherché passe en live.", "Get notified when a record you want is played live.")}</span></li>
          <li><strong>Swapper</strong><span>{t("Échange des vinyles avec d'autres collectionneurs.", "Swap vinyl with other collectors.")}</span></li>
        </ul>
      </aside>
      <div className="auth-box">
      <h1 className="display">{mode === "login" ? t("Connexion", "Log in") : t("Créer un compte", "Create an account")}</h1>
      <p className="muted" style={{ marginBottom: 24 }}>
        {t("Écouter les lives reste gratuit, sans compte. Un compte gratuit garde tes favoris et ta wantlist de disques ; les DJ et les magasins l'utilisent aussi pour publier leurs lives.", "Listening to lives is free, no account needed. A free account keeps your favourites and your wantlist of records; DJs and record shops also use it to publish their lives.")}
      </p>

      <div className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={mode === "login"}
          className={mode === "login" ? "tab is-active" : "tab"}
          onClick={() => setMode("login")}
          type="button"
        >
          {t("Se connecter", "Log in")}
        </button>
        <button
          role="tab"
          aria-selected={mode === "signup"}
          className={mode === "signup" ? "tab is-active" : "tab"}
          onClick={() => setMode("signup")}
          type="button"
        >
          {t("Créer un compte", "Create an account")}
        </button>
      </div>

      <form className="panel form-stack" onSubmit={submit}>
        {mode === "signup" && (
          <fieldset className="kind-pick">
            <legend>{t("Je crée un compte pour…", "I am creating an account to…")}</legend>
            <label className="kind-option">
              <input type="radio" name="account" checked={account === "listener"} onChange={() => setAccount("listener")} /> {t("Écouter : favoris et wantlist", "Listen: favourites and wantlist")}
            </label>
            <label className="kind-option">
              <input type="radio" name="account" checked={account === "creator"} onChange={() => setAccount("creator")} /> {t("Publier mes lives et mixes (DJ ou magasin)", "Publish my lives and mixes (DJ or shop)")}
            </label>
          </fieldset>
        )}
        {mode === "signup" && account === "creator" && (
          <CreatorFields idPrefix="s" onCityChange={(value, typed) => { cityRef.current = { value, typed }; }} />
        )}
        <div className="field">
          <label htmlFor="email">{t("Email", "Email")}</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">{t("Mot de passe", "Password")}</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "signup" ? 8 : undefined}
            required
          />
          {mode === "signup" && <span className="hint">{t("8 caractères minimum.", "Minimum 8 characters.")}</span>}
        </div>
        <button className="btn" type="submit" disabled={busy}>
          {mode === "login" ? t("Se connecter", "Log in") : t("Créer mon compte", "Create my account")}
        </button>
        {error && <p className="error">{error}</p>}
        {info && <p className="info">{info}</p>}
      </form>
      <div className="auth-or"><span>{t("ou", "or")}</span></div>
      <a className="btn btn-ghost auth-discogs" href={`/api/discogs/login${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
        {t("Se connecter avec Discogs", "Sign in with Discogs")}
      </a>
      <p className="hint auth-discogs-note">{t("Lecture seule : Banger Tunes ne modifie rien sur ton compte Discogs et ne voit pas ton mot de passe.", "Read-only: Banger Tunes changes nothing on your Discogs account and never sees your password.")}</p>
      </div>
    </div>
  );
}
