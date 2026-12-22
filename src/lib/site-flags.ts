import { getPublishedCrates } from "@/lib/crates";

/** La Radio n'apparaît dans les menus qu'à partir de ce nombre de vendeurs connus. */
export const RADIO_MIN_SELLERS = 30;

export async function radioVisible(): Promise<boolean> {
  try { return (await getPublishedCrates()).length >= RADIO_MIN_SELLERS; } catch { return false; }
}
