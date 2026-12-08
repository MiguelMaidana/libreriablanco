import { PanelAdmin } from "@/components/admin/PanelAdmin";
import { exigirAdmin } from "@/lib/auth/sesion";

export const dynamic = "force-dynamic";

/**
 * Armazón del panel. Los layouts no se re-renderizan al navegar entre páginas hermanas, por eso NO es la guarda de
 * seguridad: cada página y cada acción vuelven a verificar el acceso.
 */
export default async function LayoutPanel({ children }: Readonly<{ children: React.ReactNode }>) {
  const contexto = await exigirAdmin();
  return <PanelAdmin contexto={contexto}>{children}</PanelAdmin>;
}
