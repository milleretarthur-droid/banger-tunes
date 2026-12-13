import type { Metadata } from "next";
import { getPublishedCrates } from "@/lib/crates";
import BacForm from "./BacForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Digger — écoute le bac d'un vendeur" };

export default async function DiggerIndexPage() {
  return <BacForm crates={await getPublishedCrates()} />;
}
