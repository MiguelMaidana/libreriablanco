import { PanelAdmin } from "@/components/admin/PanelAdmin";
import { ErrorPanelAdmin } from "@/components/admin/ErrorPanelAdmin";
import { exigirAdmin, obtenerContextoAdmin } from "@/lib/auth/sesion";

export const dynamic = "force-dynamic";

/**
 * Armazón del panel. Los layouts no se re-renderizan al navegar entre páginas hermanas, por eso NO es la guarda de
 * seguridad: cada página y cada acción vuelven a verificar el acceso. Si no se pudo verificar el acceso (falla transitoria
 * o sin configuración) muestra el mensaje amigable sin renderizar la página: lanzar el error haría responder HTTP 500.
 */
export default async function LayoutPanel({ children }: Readonly<{ children: React.ReactNode }>) {
  // `obtenerContextoAdmin` está cacheado por request: `exigirAdmin` reutiliza este resultado.
  if ((await obtenerContextoAdmin()).tipo === "error") return <ErrorPanelAdmin />;
  const contexto = await exigirAdmin();
  return <PanelAdmin contexto={contexto}>{children}</PanelAdmin>;
}
