import type { Metadata } from "next";
import { siteUrlSeo } from "@/lib/seo/site-url";
import { Montserrat, Open_Sans } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

const openSans = Open_Sans({
  subsets: ["latin"],
  variable: "--font-open-sans",
  display: "swap",
});

export function generateMetadata(): Metadata {
  const entorno = { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL };
  const base = siteUrlSeo(entorno);
  const index = entorno.vercelEnv === "production" && base !== null;
  return {
    title: { default: "Librería Blanco", template: "%s | Librería Blanco" },
    description: "Librería Blanco: librería, papelería y artículos escolares.",
    ...(base ? { metadataBase: base } : {}),
    robots: { index, follow: index },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${montserrat.variable} ${openSans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
