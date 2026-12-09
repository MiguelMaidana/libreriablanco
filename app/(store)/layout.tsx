import { EstructuraTienda } from "@/components/store/EstructuraTienda";
import type { Metadata } from "next";

export const metadata: Metadata = {
  applicationName: "Librería Blanco",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Librería Blanco", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

// La tienda se renderiza por petición: los datos salen de Supabase y un cambio debe verse de inmediato.
// Así `pnpm build` nunca consulta la base ni intenta prerenderizar (y los servicios no capturan la señal de
// "uso dinámico" de Next al leer cookies).
export const dynamic = "force-dynamic";

/** Layout del portal público: la estructura común vive en `EstructuraTienda` (la comparte el 404 global). */
export default function StoreLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <EstructuraTienda>{children}</EstructuraTienda>;
}
