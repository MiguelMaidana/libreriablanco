import { ControlFiscalPedido } from "@/components/admin/ControlFiscalPedido";
import { detalleFiscal } from "@/services/control-fiscal";
import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { FacturaPedido, type FacturaPanelVista, type ItemFacturaPanel } from "@/components/admin/FacturaPedido";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { generarQrComprobante } from "@/lib/arca/qr-comprobante";
import { exigirPermiso } from "@/lib/auth/sesion";
import { obtenerFacturaPrivada, obtenerPedidoFiscal } from "@/services/admin-facturas-datos";
import { formatearPrecio } from "@/utils/formato";

export const metadata: Metadata = { title: "Consulta fiscal" };

export default async function DetalleFacturaPage({ params }: { params: Promise<{ pedidoId: string }> }) {
  const contexto = await exigirPermiso("INVOICES", "VIEW");
  if (!contexto) return <SinPermiso />;
  const { pedidoId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pedidoId)) return <AvisoAdmin tipo="error">No encontramos el pedido.</AvisoAdmin>;
  const [pedido, ficha, control] = await Promise.all([obtenerPedidoFiscal(pedidoId), obtenerFacturaPrivada(pedidoId), detalleFiscal(pedidoId)]);
  if (!pedido) return <AvisoAdmin tipo="error">No encontramos los datos fiscales del pedido.</AvisoAdmin>;
  let qrDisponible = false;
  if (ficha?.factura.estado === "autorizado") {
    try { await generarQrComprobante(ficha.factura); qrDisponible = true; } catch { qrDisponible = false; }
  }
  const items: ItemFacturaPanel[] = pedido.items.map((item) => ({ id: item.id, nombre: item.nombre, cantidad: item.cantidad, subtotalCentavos: item.subtotalCentavos, alicuotaSnapshot: item.alicuotaSnapshot }));
  const actual: FacturaPanelVista | null = ficha ? {
    motivoRechazo: ficha.factura.motivoRechazo, tipo: ficha.factura.tipo, puntoVenta: ficha.factura.puntoVenta, numero: ficha.factura.numero, cae: ficha.factura.cae,
    caeVencimiento: ficha.factura.caeVencimiento, estado: ficha.factura.estado, totalCentavos: ficha.factura.totalCentavos, detalles: ficha.factura.detalles,
  } : null;
  return <div className="flex w-full min-w-0 flex-col gap-5"><Link href="/admin/facturas" className="self-start font-semibold text-primary underline">← Volver a facturación</Link>
    <header className="min-w-0"><h1 className="font-heading text-2xl font-bold">Pedido {pedido.numero}</h1><p className="mt-1 text-muted-foreground">Consulta fiscal independiente. No incluye contacto ni historial comercial.</p></header>
    {ficha?.factura.estado === "autorizado" && !qrDisponible ? <AvisoAdmin tipo="error">La factura está autorizada, pero no pudimos validar el QR. No se habilitó la representación imprimible; revisá la información fiscal guardada.</AvisoAdmin> : null}
    <p className="text-sm text-muted-foreground">Total del pedido: {formatearPrecio(pedido.totalCentavos / 100)}</p>
    <ControlFiscalPedido pedido={pedidoId} detalle={control} />
    {control && control.estado !== "counter" && control.estado !== "unbilled" && <FacturaPedido pedidoId={pedido.id} pedidoNumero={pedido.numero} total={pedido.totalCentavos / 100} estadoPedido={pedido.estadoPedido} pagoConfirmado={pedido.pagoConfirmado} items={items} puedeEmitir={control.estado !== "review" && contexto.permisos.has("INVOICES:CREATE")} facturaActual={actual} qrDisponible={qrDisponible} />}
    {pedido.items.length === 0 ? <p className="text-sm text-muted-foreground">El pedido no tiene ítems fiscales disponibles.</p> : null}
  </div>;
}
