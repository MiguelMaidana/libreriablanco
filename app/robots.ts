import type { MetadataRoute } from "next";
import type { EntornoSeo } from "@/lib/seo/site-url";
import { siteUrlSeo } from "@/lib/seo/site-url";

export const dynamic = "force-dynamic";

export function crearRobots(entorno: EntornoSeo): MetadataRoute.Robots {
  if (entorno.vercelEnv !== "production" || !siteUrlSeo(entorno)) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/carrito", "/checkout", "/compra-exitosa"] },
    sitemap: new URL("/sitemap.xml", siteUrlSeo(entorno)!).toString(),
  };
}

export default function robots(): MetadataRoute.Robots {
  return crearRobots({ vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL });
}
