"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import Link from "next/link";

/** Consentement aux lecteurs externes (YouTube, Mixcloud, SoundCloud), qui peuvent déposer des cookies. Redemandé après 6 mois. */
type Choice = "yes" | "no" | "unknown";
type Ctx = { consent: Choice; ready: boolean; accept: () => void; refuse: () => void; reopen: () => void };

const KEY = "bt_consent_media";
const SIX_MONTHS = 180 * 24 * 3600 * 1000;
const ConsentContext = createContext<Ctx>({ consent: "unknown", ready: false, accept() {}, refuse() {}, reopen() {} });

export const useConsent = () => useContext(ConsentContext);

function read(): Choice {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return "unknown";
    const v = JSON.parse(raw) as { v?: string; at?: number };
    if ((v.v !== "yes" && v.v !== "no") || typeof v.at !== "number" || Date.now() - v.at > SIX_MONTHS) return "unknown";
    return v.v;
  } catch {
    return "unknown";
  }
}

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<Choice>("unknown");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setConsent(read());
    setReady(true);
  }, []);
  const save = useCallback((v: "yes" | "no") => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ v, at: Date.now() }));
    } catch {
      /* stockage indisponible : le choix vaut pour cette page seulement */
    }
    setConsent(v);
  }, []);
  const reopen = useCallback(() => {
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* rien à faire */
    }
    setConsent("unknown");
  }, []);
  return (
    <ConsentContext.Provider value={{ consent, ready, accept: () => save("yes"), refuse: () => save("no"), reopen }}>
      {children}
      <ConsentBanner />
    </ConsentContext.Provider>
  );
}

/** Bannière : même poids pour « Accepter » et « Refuser ». Rien n'est chargé depuis YouTube, Mixcloud ou SoundCloud avant un « Accepter ». */
function ConsentBanner() {
  const t = useT();
  const { consent, ready, accept, refuse } = useConsent();
  if (!ready || consent !== "unknown") return null;
  return (
    <div className="consent-banner" role="dialog" aria-live="polite" aria-label={t("Lecteurs externes et cookies", "External players and cookies")}>
      <p>
        {t(
          "Les lecteurs YouTube, Mixcloud et SoundCloud qui diffusent les lives et les mixes peuvent déposer des cookies et recevoir ton adresse IP. Ils ne se chargent qu'avec ton accord. Le site n'utilise sinon que le stockage nécessaire (langue, connexion).",
          "The YouTube, Mixcloud and SoundCloud players that stream lives and mixes may set cookies and receive your IP address. They only load with your consent. Otherwise the site only uses what is strictly necessary (language, login).",
        )}{" "}
        <Link href="/confidentialite#cookies">{t("En savoir plus", "Learn more")}</Link>
      </p>
      <div className="consent-actions">
        <button type="button" className="btn-ghost" onClick={refuse}>{t("Refuser", "Refuse")}</button>
        <button type="button" className="btn-ghost" onClick={accept}>{t("Accepter", "Accept")}</button>
      </div>
    </div>
  );
}

/** Affiche le lecteur seulement après consentement ; sinon, une carte qui explique et propose d'autoriser. */
export function ConsentGate({ service, children }: { service: string; children: ReactNode }) {
  const t = useT();
  const { consent, ready, accept } = useConsent();
  if (consent === "yes") return <>{children}</>;
  return (
    <div className="consent-gate">
      <p>
        {ready && consent === "no"
          ? t(`Tu as refusé les lecteurs externes. Pour lire ce contenu, autorise ${service} (cookies possibles).`, `You declined external players. To play this content, allow ${service} (cookies possible).`)
          : t(`Pour lire ce contenu, autorise le lecteur ${service} (cookies possibles, ton adresse IP lui est transmise).`, `To play this content, allow the ${service} player (cookies possible, your IP address is sent to it).`)}
      </p>
      <button type="button" className="btn" onClick={accept} disabled={!ready}>{t("Autoriser les lecteurs externes", "Allow external players")}</button>
    </div>
  );
}

/** Lien du pied de page : rouvre le choix. */
export function ConsentReopen() {
  const t = useT();
  const { reopen } = useConsent();
  return <button type="button" className="footer-link-btn" onClick={reopen}>{t("Gérer les cookies", "Cookie settings")}</button>;
}
