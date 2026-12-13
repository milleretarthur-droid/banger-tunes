export type ImpactKind = "live" | "mix";

/**
 * Mesure d'impact anonyme (vues, clics « acheter ») affichée au DJ dans sa régie. Aucun identifiant, aucune adresse IP.
 * À n'appeler qu'avec le consentement (consent === "yes"). Échec silencieux.
 */
export function trackImpact(kind: ImpactKind, id: string, event: "view" | "buy_click", track?: string): void {
  try {
    void fetch("/api/impact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id, event, track: track?.slice(0, 200) }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* mesure indisponible : sans effet sur le site */
  }
}
