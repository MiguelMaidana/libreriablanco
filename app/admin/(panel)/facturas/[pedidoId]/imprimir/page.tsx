import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ComprobanteImprimible } from "@/components/admin/ComprobanteImprimible";
import { exigirPermiso } from "@/lib/auth/sesion";
import { generarQrComprobante } from "@/lib/arca/qr-comprobante";
import { leerEmisor } from "@/services/legales-datos";
import { obtenerFacturaPrivada } from "@/services/admin-facturas-datos";

export const metadata: Metadata = { title: "Comprobante fiscal" };

export default async function ImprimirFacturaPage({ params }: { params: Promise<{ pedidoId: string }> }) {
  const contexto = await exigirPermiso("INVOICES", "VIEW");
  if (!contexto) return <AvisoAdmin tipo="error">No tenés permiso para ver este comprobante.</AvisoAdmin>;
  const { pedidoId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pedidoId)) return <AvisoAdmin tipo="error">No encontramos el comprobante.</AvisoAdmin>;
  const ficha = await obtenerFacturaPrivada(pedidoId);
  if (!ficha || ficha.factura.estado !== "autorizado" || !ficha.factura.cae || !ficha.factura.caeVencimiento) return <AvisoAdmin tipo="error">No se puede mostrar una representación fiscal sin una autorización completa de ARCA.</AvisoAdmin>;
  let qr;
  try { qr = await generarQrComprobante(ficha.factura); } catch { return <AvisoAdmin tipo="error">No pudimos validar el QR de esta factura. No se generó el documento imprimible.</AvisoAdmin>; }
  const emisor = ficha.emisor ?? await leerEmisor(contexto);
  if (!emisor) return <AvisoAdmin tipo="error">No se pudieron consultar los datos del emisor.</AvisoAdmin>;
  const payload = ficha.factura.payload;
  if (!payload || typeof payload.date !== "string" || typeof payload.issuerCuit !== "string" || typeof payload.issuerCondition !== "string") return <AvisoAdmin tipo="error">Faltan datos fiscales guardados. No se generó el documento imprimible.</AvisoAdmin>;
  return <ComprobanteImprimible emisor={emisor} orderNumber={ficha.orderNumber}
    factura={{ tipo: ficha.factura.tipo, puntoVenta: ficha.factura.puntoVenta, numero: ficha.factura.numero, cae: ficha.factura.cae, caeVencimiento: ficha.factura.caeVencimiento, totalCentavos: ficha.factura.totalCentavos, detalles: ficha.factura.detalles }}
    receptor={ficha.receptor} cuitEmisor={ficha.emisor?.issuerCuit ?? payload.issuerCuit} condicionEmisor={ficha.emisor?.issuerCondition ?? payload.issuerCondition} fechaEmision={payload.date} qr={qr} />;
}
