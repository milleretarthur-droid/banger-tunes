import { GlobalPlayerProvider } from "@/components/GlobalPlayer";
import { BackgroundDiggerProvider } from "@/components/BackgroundDigger";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import NavFavoris from "@/components/NavFavoris";
import NavExplorer from "@/components/NavExplorer";
import NavMain from "@/components/NavMain";
import { SiteFlagsProvider } from "@/components/SiteFlags";
import { radioVisible } from "@/lib/site-flags";
import { MobileBarProvider } from "@/components/MobileBar";
import NavAuth from "@/components/NavAuth";
import { FavoritesProvider } from "@/components/FavoritesProvider";
import LangSwitch from "@/components/LangSwitch";
import { ConsentProvider, ConsentReopen } from "@/lib/consent";
import { LangProvider } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: { default: "Banger Tunes", template: "%s · Banger Tunes" },
    description:
      lang === "en"
        ? "Watch DJs mix live and spot every record they play, available to buy."
        : "Regarde des DJ mixer en direct et repère chaque vinyle qu'ils passent, disponible à l'achat.",
  };
}

export const viewport: Viewport = {
  themeColor: "#0e0e0c",
};

export default async function RootLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const showRadio = await radioVisible();
  const lang = await getLang();
  return (
    <html lang={lang === "en" ? "en-GB" : "fr"}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:ital,wght@0,400;0,500;0,600;0,800;1,800&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <LangProvider lang={lang}>
        <ConsentProvider>
        <FavoritesProvider>
        <GlobalPlayerProvider>
        <BackgroundDiggerProvider>
        <SiteFlagsProvider radio={showRadio}>
        <MobileBarProvider>
        <nav className="site-nav">
          <Logo />
          <div className="nav-links">
            <span className="nav-explorer-desktop"><NavExplorer /><NavMain /></span>
            <NavFavoris />
            <NavAuth />
            <LangSwitch />
          </div>
        </nav>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="footer-col">
            <nav className="footer-links" aria-label={lang === "en" ? "Help and legal" : "Aide et informations légales"}>
              <Link href="/aide">{lang === "en" ? "Help" : "Aide"}</Link>
              <Link href="/mentions-legales">{lang === "en" ? "Legal notice" : "Mentions légales"}</Link>
              <Link href="/cgu">{lang === "en" ? "Terms" : "CGU"}</Link>
              <Link href="/confidentialite">{lang === "en" ? "Privacy" : "Confidentialité"}</Link>
              <ConsentReopen />
              <a href="mailto:contact@banger-tunes.com">contact@banger-tunes.com</a>
            </nav>
            <p className="footer-credit">
              <a href="https://www.discogs.com" target="_blank" rel="noopener noreferrer">Data provided by Discogs.</a>{" "}
              {lang === "en"
                ? "This application uses Discogs' API but is not affiliated with, sponsored or endorsed by Discogs."
                : "Cette application utilise l'API de Discogs mais n'est ni affiliée à Discogs, ni parrainée ou approuvée par Discogs."}
            </p>
          </div>
        </footer>
        {modal}
        </MobileBarProvider>
        </SiteFlagsProvider>
        </BackgroundDiggerProvider>
        </GlobalPlayerProvider>
        </FavoritesProvider>
        </ConsentProvider>
        </LangProvider>
      </body>
    </html>
  );
}
