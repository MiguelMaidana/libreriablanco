import type { MetadataRoute } from "next";

const MANIFEST: MetadataRoute.Manifest = {
  name: "Librería Blanco",
  short_name: "Librería Blanco",
  description: "Librería, papelería y artículos escolares.",
  start_url: "/",
  display: "standalone",
  background_color: "#fcfcfc",
  theme_color: "#dc2828",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  ],
};

export function GET() {
  return Response.json(MANIFEST, {
    headers: { "Content-Type": "application/manifest+json" },
  });
}
