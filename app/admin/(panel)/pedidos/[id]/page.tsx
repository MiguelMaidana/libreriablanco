import { ControlFiscalPedido } from "@/components/admin/ControlFiscalPedido";
import { detalleFiscal } from "@/services/control-fiscal";
import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { DetallePedido } from "@/components/admin/DetallePedido";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarPedido } from "@/services/admin-pedidos";
import { esUuid } from "@/utils/texto";
import { CLASE_ACCION } from "@/components/admin/estilos-acciones";

export const metadata: Metadata = { title: "Detalle del pedido" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ arrepentimiento?: string }> };

export default async function PaginaDetallePedido({ params, searchParams }: Props) {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const { id } = await params;
  const solicitud = (await searchParams).arrepentimiento;
  if (!esUuid(id)) return <AvisoAdmin tipo="error">No encontramos el pedido. Puede que ya no exista.</AvisoAdmin>;
  const resultado = await cargarPedido(id);

  const verFiscal = resultado.ok && contexto.permisos.has("INVOICES:VIEW");
  const control = verFiscal ? await detalleFiscal(id) : null;
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/pedidos" className={`${CLASE_ACCION} self-start`}>Volver a pedidos</Link>
      {verFiscal && <ControlFiscalPedido pedido={id} detalle={control} />}
      {resultado.ok ? (
        <DetallePedido
          pedido={resultado.data}
          solicitudId={solicitud && esUuid(solicitud) ? solicitud : undefined}
          permisos={{
            editar: contexto.permisos.has("ORDERS:EDIT"),
            cancelar: contexto.permisos.has("ORDERS:DELETE") || contexto.permisos.has("ORDERS:REFUND"),
            cancelarPagado: contexto.permisos.has("ORDERS:REFUND"),
            verClientes: contexto.permisos.has("CUSTOMERS:VIEW"),
            verFactura: contexto.permisos.has("INVOICES:VIEW"),
          }}
        />
      ) : resultado.codigo === "no_encontrado" ? (
        <AvisoAdmin tipo="error">No encontramos el pedido. Puede que ya no exista.</AvisoAdmin>
      ) : (
        <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>
      )}
    </div>
  );
}
