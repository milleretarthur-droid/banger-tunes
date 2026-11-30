export type UsageEvent = "listen_complete" | "skip" | "buy_click";

/** Envoie un événement d'usage anonyme. À n'appeler qu'avec le consentement (consent === "yes"). Échec silencieux. */
export function trackUsage(event: UsageEvent, seller: string): void {
  try {
    void fetch("/api/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, seller }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* mesure indisponible : sans effet sur le site */
  }
}
