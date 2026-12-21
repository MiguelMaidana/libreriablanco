import { validarSiteUrl } from "@/lib/site-url";

export type EntornoSeo = { vercelEnv: string | undefined; siteUrl: string | undefined };

export function siteUrlSeo(entorno: EntornoSeo): URL | null {
  const url = validarSiteUrl(entorno.siteUrl);
  return url && url.pathname === "/" ? url : null;
}

export function esProduccionSeo(entorno: EntornoSeo): boolean {
  return entorno.vercelEnv === "production" && siteUrlSeo(entorno) !== null;
}

export function urlAbsolutaSeo(entorno: EntornoSeo, ruta: string): string | null {
  const base = siteUrlSeo(entorno);
  return base ? new URL(ruta, base).toString() : null;
}

/** Canonical raíz sin slash final, como resuelve Next.js para `canonical: '/'`. */
export function urlCanonicaSeo(entorno: EntornoSeo, ruta: string): string | null {
  const absoluta = urlAbsolutaSeo(entorno, ruta);
  if (!absoluta || ruta !== "/") return absoluta;
  return new URL(absoluta).origin;
}
