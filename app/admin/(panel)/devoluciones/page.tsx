import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaDevoluciones } from "@/components/admin/ListaDevoluciones";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarDevoluciones } from "@/services/admin-pedidos";

export const metadata: Metadata = { title: "Devoluciones" };
type Props = { searchParams: Promise<{ pagina?: string; estado?: string }> };

export default async function PaginaDevoluciones({ searchParams }: Props) {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const filtros = await searchParams;
  const estado = filtros.estado === "hechas" ? "DONE" : "PENDING";
  const paginaSolicitada = Number(filtros.pagina ?? "1");
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0 ? paginaSolicitada : 1;
  const resultado = await cargarDevoluciones(estado, pagina);
  if (!resultado.ok) return <AvisoAdmin tipo="error">{resultado.codigo === "sin_permiso" ? "No tenés permiso para ver esta página." : MENSAJE_ERROR_GENERICO}</AvisoAdmin>;
  return <ListaDevoluciones key={estado + pagina} estado={estado} {...resultado.data} puedeGestionar={contexto.permisos.has("ORDERS:REFUND")} />;
}
