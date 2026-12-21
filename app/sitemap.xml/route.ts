import { componerSitemap, lectoresSitemap, xmlSitemap } from "@/services/seo-sitemap";
import type { EntornoSeo } from "@/lib/seo/site-url";
import { registrarError } from "@/utils/errores";

export const dynamic = "force-dynamic";

export async function responderSitemap(entorno: EntornoSeo, lectores = lectoresSitemap): Promise<Response> {
  const resultado = await componerSitemap(entorno, lectores);
  if (resultado.status === 404) return new Response(null, { status: 404 });
  if (resultado.status === 500) {
    registrarError("seo.sitemap", resultado.error);
    return new Response(null, { status: 503 });
  }
  return new Response(xmlSitemap(resultado.urls), { status: 200, headers: { "Content-Type": "application/xml; charset=utf-8" } });
}

export function GET(): Promise<Response> {
  return responderSitemap({ vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL });
}
