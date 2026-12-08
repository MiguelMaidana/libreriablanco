import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaPedidos } from "@/components/admin/ListaPedidos";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarListaPedidos } from "@/services/admin-pedidos";

export const metadata: Metadata = { title: "Pedidos" };

type Parametros = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<Parametros> };

function valorUnico(valor: string | string[] | undefined): string {
  return Array.isArray(valor) ? valor[0] ?? "" : valor ?? "";
}

export default async function PaginaPedidos({ searchParams }: Props) {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const parametros = await searchParams;
  const filtros = {
    consulta: valorUnico(parametros.consulta),
    estado: valorUnico(parametros.estado) || "NEW",
    desde: valorUnico(parametros.desde) || null,
    hasta: valorUnico(parametros.hasta) || null,
    pagina: valorUnico(parametros.pagina) || "1",
  };
  const resultado = await cargarListaPedidos(filtros);
  const mensaje = valorUnico(parametros.aviso);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">Pedidos</h1>
      </div>
      {mensaje === "actualizado" ? <AvisoAdmin tipo="exito">El pedido quedó actualizado.</AvisoAdmin> : null}
      {resultado.ok ? (
        <ListaPedidos
          pedidos={resultado.data.items}
          total={resultado.data.total}
          consulta={filtros.consulta}
          estado={filtros.estado}
          desde={filtros.desde ?? ""}
          hasta={filtros.hasta ?? ""}
          pagina={Number(filtros.pagina) || 1}
          puedeVerClientes={contexto.permisos.has("CUSTOMERS:VIEW")}
        />
      ) : resultado.codigo === "campos" ? (
        <AvisoAdmin tipo="error">Revisá los filtros de pedidos.</AvisoAdmin>
      ) : (
        <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>
      )}
    </div>
  );
}
