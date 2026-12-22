"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Fonctions du site visibles ou non (ex. la Radio reste cachée tant qu'il y a trop peu de vendeurs). */
const Ctx = createContext<{ radio: boolean }>({ radio: true });
export function SiteFlagsProvider({ radio, children }: { radio: boolean; children: ReactNode }) {
  return <Ctx.Provider value={{ radio }}>{children}</Ctx.Provider>;
}
export const useSiteFlags = () => useContext(Ctx);
