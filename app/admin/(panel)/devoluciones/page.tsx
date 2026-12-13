import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaDevoluciones } from "@/components/admin/ListaDevoluciones";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarDevolucionesPendientes } from "@/services/admin-pedidos";

export const metadata: Metadata = { title: "Devoluciones pendientes" };
type Props = { searchParams: Promise<{ pagina?: string }> };

export default async function PaginaDevoluciones({ searchParams }: Props) {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const paginaSolicitada = Number((await searchParams).pagina ?? "1");
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0 ? paginaSolicitada : 1;
  const resultado = await cargarDevolucionesPendientes(pagina);
  if (!resultado.ok) return <AvisoAdmin tipo="error">{resultado.codigo === "sin_permiso" ? "No tenés permiso para ver esta página." : MENSAJE_ERROR_GENERICO}</AvisoAdmin>;
  return <ListaDevoluciones {...resultado.data} puedeGestionar={contexto.permisos.has("ORDERS:REFUND")} />;
}
