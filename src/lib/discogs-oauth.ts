import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { siteUrl } from "@/lib/email";

/**
 * Connexion OAuth 1.0a à Discogs (lecture seule), signature PLAINTEXT (autorisée par Discogs, en HTTPS uniquement).
 * Le couple clé/secret de l'application est celui déjà utilisé pour le Digger (DISCOGS_KEY / DISCOGS_SECRET).
 * Les jetons des utilisateurs sont chiffrés (AES-256-GCM) avec une clé dérivée de DISCOGS_SECRET.
 */
const BASE = process.env.DISCOGS_API_BASE || "https://api.discogs.com";
const WEB = process.env.DISCOGS_WEB_BASE || "https://www.discogs.com";
const UA = "BangerTunes/1.0 +https://banger-tunes.com";

const key = () => process.env.DISCOGS_KEY!.trim();
const secret = () => process.env.DISCOGS_SECRET!.trim();
export const oauthConfigured = () => Boolean(process.env.DISCOGS_KEY && process.env.DISCOGS_SECRET);

const aesKey = () => createHash("sha256").update(`bt-discogs-tokens:${secret()}`).digest();
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", aesKey(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}
export function unseal(sealed: string): string | null {
  try {
    const [iv, tag, enc] = sealed.split(".").map((p) => Buffer.from(p, "base64"));
    const d = createDecipheriv("aes-256-gcm", aesKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

const enc = encodeURIComponent;
function header(params: Record<string, string>, tokenSecret = ""): string {
  const all: Record<string, string> = {
    oauth_consumer_key: key(),
    oauth_nonce: randomBytes(12).toString("hex"),
    oauth_signature_method: "PLAINTEXT",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_version: "1.0",
    oauth_signature: `${enc(secret())}&${enc(tokenSecret)}`,
    ...params,
  };
  return "OAuth " + Object.entries(all).map(([k, v]) => `${k}="${k === "oauth_signature" ? v : enc(v)}"`).join(", ");
}

async function post(path: string, auth: string): Promise<URLSearchParams> {
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers: { Authorization: auth, "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`discogs oauth ${path} HTTP ${res.status}`);
  return new URLSearchParams(await res.text());
}

/** Étape 1 : jeton temporaire + adresse d'autorisation sur Discogs. */
export async function requestToken(callbackPath = "/api/discogs/callback"): Promise<{ token: string; secret: string; authorizeUrl: string }> {
  const p = await post("/oauth/request_token", header({ oauth_callback: `${siteUrl()}${callbackPath}` }));
  const token = p.get("oauth_token"), sec = p.get("oauth_token_secret");
  if (!token || !sec) throw new Error("discogs oauth : jeton manquant");
  return { token, secret: sec, authorizeUrl: `${WEB}/oauth/authorize?oauth_token=${enc(token)}` };
}

/** Étape 2 : jeton définitif, après le retour de Discogs. */
export async function accessToken(token: string, tokenSecret: string, verifier: string): Promise<{ token: string; secret: string }> {
  const p = await post("/oauth/access_token", header({ oauth_token: token, oauth_verifier: verifier }, tokenSecret));
  const t = p.get("oauth_token"), s = p.get("oauth_token_secret");
  if (!t || !s) throw new Error("discogs oauth : jeton définitif manquant");
  return { token: t, secret: s };
}

/** Appel signé au nom de l'utilisateur (lecture). */
export async function userGet<T>(path: string, token: string, tokenSecret: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: header({ oauth_token: token }, tokenSecret), "User-Agent": UA, Accept: "application/vnd.discogs.v2.discogs+json" },
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`discogs ${path.split("?")[0]} HTTP ${res.status}`);
  return (await res.json()) as T;
}
