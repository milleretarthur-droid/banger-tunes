import type { BacItem, ReleaseMedia } from "@/lib/discogs";

/** Filtres du bac, comme sur Discogs : plusieurs valeurs dans une catégorie = « ou », plusieurs catégories = « et ». */
export type FacetKey = "genre" | "style" | "format" | "desc" | "year" | "price" | "cond" | "rare" | "tag";
export type Filters = Record<FacetKey, string[]>;
export const FACETS: FacetKey[] = ["genre", "style", "format", "desc", "year", "price", "cond", "rare"];
export const emptyFilters = (): Filters => ({ genre: [], style: [], format: [], desc: [], year: [], price: [], cond: [], rare: [], tag: [] });
export const filterCount = (f: Filters) => FACETS.reduce((n, k) => n + f[k].length, 0) + f.tag.length;

export const PRICE_BUCKETS = ["0-5", "5-10", "10-15", "15-20", "20-40", "40+"] as const;
const priceBucket = (v: number): string => (v < 5 ? "0-5" : v < 10 ? "5-10" : v < 15 ? "10-15" : v < 20 ? "15-20" : v < 40 ? "20-40" : "40+");

const clean = (tok: string) => tok.replace(/^\d+\s*[x×]\s*/i, "").trim();

/** « Vinyl, LP, Album, Reissue » → format « Vinyl », description « LP, Album, Reissue ». */
export function itemFacets(it: BacItem): Record<"format" | "desc" | "year" | "price" | "cond", string[]> {
  const toks = (it.format ?? "").split(",").map(clean).filter(Boolean);
  const rest = toks.slice(1).filter((x) => !/rpm$/i.test(x));
  const cond = it.condition?.match(/\(([^)]+)\)/)?.[1] ?? it.condition ?? "";
  return {
    format: toks[0] ? [toks[0]] : [],
    desc: [...new Set(rest)],
    year: it.year ? [String(it.year)] : [],
    price: it.price != null ? [priceBucket(it.price)] : [],
    cond: cond ? [cond] : [],
  };
}

export const RARE_FEW = "few"; // peu de collectionneurs
export const RARE_WANTED = "wanted"; // très recherché
export const RARE_BOTH = "both"; // rare et recherché
const FEW = 100;

/** Rareté d'après « ils l'ont / ils le veulent » de Discogs (indice, pas une preuve). */
export function rareFacets(m: ReleaseMedia): string[] {
  if (m.have == null || m.want == null) return [];
  const few = m.have < FEW;
  const wanted = m.want >= 50 && m.want >= m.have;
  return [...(few ? [RARE_FEW] : []), ...(wanted ? [RARE_WANTED] : []), ...(few && wanted ? [RARE_BOTH] : [])];
}

export function mediaFacets(m: ReleaseMedia): Record<"genre" | "style" | "rare", string[]> {
  return { genre: m.genres ?? [], style: m.styles ?? [], rare: rareFacets(m) };
}

const hasAny = (values: string[], wanted: string[]) => wanted.some((w) => values.some((v) => v.toLowerCase() === w.toLowerCase()));

/** Les critères qui se lisent dans l'inventaire (sans fiche de disque). */
export function matchesItem(it: BacItem, f: Filters, except?: FacetKey): boolean {
  const fa = itemFacets(it);
  for (const k of ["format", "desc", "year", "price", "cond"] as const) {
    if (k !== except && f[k].length > 0 && !hasAny(fa[k], f[k])) return false;
  }
  return true;
}

export const needsMedia = (f: Filters, except?: FacetKey) => (["genre", "style", "rare", "tag"] as FacetKey[]).some((k) => k !== except && f[k].length > 0);

/** Les critères de genre et de style, lus sur la fiche du disque. */
export function matchesMedia(m: ReleaseMedia, f: Filters, except?: FacetKey): boolean {
  const mf = mediaFacets(m);
  if (except !== "genre" && f.genre.length > 0 && !hasAny(mf.genre, f.genre)) return false;
  if (except !== "style" && f.style.length > 0 && !hasAny(mf.style, f.style)) return false;
  if (except !== "rare" && f.rare.length > 0 && !hasAny(mf.rare, f.rare)) return false;
  if (f.tag.length > 0 && !hasAny([...mf.genre, ...mf.style], f.tag)) return false;
  return true;
}

/** « no » : le disque est exclu ; « wait » : on ne sait pas encore (fiche pas chargée) ; « yes » : il correspond. */
export function verdict(it: BacItem, m: ReleaseMedia | "loading" | "error" | undefined, f: Filters, except?: FacetKey): "yes" | "no" | "wait" {
  if (!matchesItem(it, f, except)) return "no";
  if (!needsMedia(f, except)) return "yes";
  if (!m || m === "loading" || m === "error") return m === "error" ? "yes" : "wait";
  return matchesMedia(m, f, except) ? "yes" : "no";
}

/** Nombre de disques par valeur, pour chaque catégorie, en tenant compte des autres filtres choisis. */
export function facetCounts(items: BacItem[], media: Record<number, ReleaseMedia | "loading" | "error">, f: Filters): Record<FacetKey, Map<string, number>> {
  const out = Object.fromEntries([...FACETS, "tag"].map((k) => [k, new Map<string, number>()])) as Record<FacetKey, Map<string, number>>;
  for (const it of items) {
    const m = media[it.releaseId];
    const fa = itemFacets(it);
    for (const k of ["format", "desc", "year", "price", "cond"] as const) {
      if (verdict(it, m, f, k) === "no") continue;
      for (const v of fa[k]) out[k].set(v, (out[k].get(v) ?? 0) + 1);
    }
    if (m && typeof m === "object") {
      const mf = mediaFacets(m);
      for (const k of ["genre", "style", "rare"] as const) {
        if (verdict(it, m, f, k) === "no") continue;
        for (const v of mf[k]) out[k].set(v, (out[k].get(v) ?? 0) + 1);
      }
    }
  }
  return out;
}
