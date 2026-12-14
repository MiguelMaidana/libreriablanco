"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { emitirFacturaAction, prepararFacturaAction, reconciliarFacturaAction } from "@/app/admin/(panel)/facturas/[pedidoId]/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import type { AlicuotaIvaArca, ComprobanteArca, TipoComprobanteArca } from "@/types/arca";
import { formatearPrecio } from "@/utils/formato";
import styles from "./FacturaPedido.module.css";

export type ItemFacturaPanel = { id: string; nombre: string; cantidad: number; subtotalCentavos: number; alicuotaSnapshot: AlicuotaIvaArca | null };
export type FacturaPanelVista = { numeroOcupado?: boolean } & Pick<ComprobanteArca, "motivoRechazo" | "tipo" | "puntoVenta" | "numero" | "cae" | "caeVencimiento" | "estado" | "totalCentavos" | "detalles">;

type Props = {
  pedidoId: string;
  pedidoNumero: string;
  total: number;
  estadoPedido: string;
  pagoConfirmado: boolean;
  items: ItemFacturaPanel[];
  puedeEmitir: boolean;
  facturaActual?: FacturaPanelVista | null;
  qrDisponible?: boolean;
};

function textoEstado(estado: ComprobanteArca["estado"], numeroOcupado = false): string {
  const textos: Record<ComprobanteArca["estado"], string> = {
    reservado: "Numeración reservada; falta conciliar con ARCA.",
    incierto: "La respuesta de ARCA fue incierta. Conciliá antes de intentar otra emisión.",
    autorizado: "Factura autorizada por ARCA.",
    rechazado: "ARCA rechazó la emisión. Revisá los datos antes de volver a emitir.",
    requiere_revision: numeroOcupado ? "El número fiscal está ocupado por otro comprobante. Revisá y confirmá antes de reintentar." : "La factura requiere revisión antes de volver a emitir.",
    ausente_confirmado: "ARCA confirmó que el número está ausente. Se requiere confirmar una nueva emisión.",
  };
  return textos[estado];
}

function codigoError(codigo: string): string {
  const mensajes: Record<string, string> = {
    sin_permiso: "No tenés permiso para esta operación.",
    no_encontrado: "No encontramos el pedido o la factura.",
    sin_configuracion: "La facturación electrónica todavía no está configurada: faltan el CUIT y el punto de venta del comercio.",
    invalido: "No pudimos validar los datos fiscales. Revisalos e intentá nuevamente.",
    incierto: "No se pudo confirmar la respuesta de ARCA. Conciliá el estado antes de reintentar.",
    rechazado: "ARCA rechazó la emisión. Revisá la información del pedido.",
    error: "No pudimos completar la operación. Intentá nuevamente.",
    ocupado: "El número fiscal está ocupado. Revisá la conciliación.",
    ticket_arca_ya_vigente: "ARCA tiene un permiso de acceso vigente que el sistema no tiene guardado. Se podrá emitir cuando venza, hasta 12 horas.",
  };
  return mensajes[codigo] ?? "No pudimos completar la operación. Intentá nuevamente.";
}

/** Previsualización por ítem, confirmación explícita y flujo fiscal protegido por acciones servidor. */
export function FacturaPedido({ pedidoId, pedidoNumero, total, estadoPedido, pagoConfirmado, items, puedeEmitir, facturaActual, qrDisponible = false }: Props) {
  const router = useRouter();
  const [alicuotas, setAlicuotas] = useState<Record<string, string>>(() => Object.fromEntries(items.map((item) => [item.id, String(item.alicuotaSnapshot ?? "")] )));
  const [vista, setVista] = useState<{ tipo: TipoComprobanteArca; totalCentavos: number; netoCentavos: number; ivaCentavos: number; exentoCentavos: number; detalles: { orderItemId: string; descripcion: string; cantidad: number; alicuotaAplicada: number; subtotalCentavos: number; ivaCentavos: number; netoCentavos: number; exentoCentavos: number }[] } | null>(null);
  const [factura, setFactura] = useState<FacturaPanelVista | null>(facturaActual ?? null);
  const [confirmacion, setConfirmacion] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [pendiente, transicionar] = useTransition();
  const entrada = { orderId: pedidoId, alicuotas: Object.entries(alicuotas).filter(([, value]) => value !== "").map(([orderItemId, value]) => ({ orderItemId, alicuota: Number(value) })) };
  const requiereReintento = factura?.estado === "ausente_confirmado" || factura?.estado === "requiere_revision";
  const admiteNuevaEmision = !factura || factura.estado === "ausente_confirmado" || (factura.estado === "requiere_revision" && factura.numeroOcupado) || factura.estado === "rechazado";
  const admiteConciliar = factura?.estado === "reservado" || factura?.estado === "incierto";
  const puedePrevisualizar = pagoConfirmado && (estadoPedido === "CONFIRMED" || estadoPedido === "COMPLETED");

  function previsualizar() {
    setMensaje(null);
    transicionar(async () => {
      const result = await prepararFacturaAction(entrada);
      if (!result.ok) { setMensaje({ tipo: "error", texto: codigoError(result.codigo) }); return; }
      setVista(result.data);
      setConfirmacion(false);
    });
  }

  function emitir() {
    if (!puedeEmitir || !admiteNuevaEmision || !puedePrevisualizar || !confirmacion || !vista) return;
    setMensaje(null);
    transicionar(async () => {
      const result = await emitirFacturaAction(entrada, requiereReintento);
      if (!result.ok) {
        if (result.codigo === "rechazado") {
          setConfirmacion(false);
          setVista(null);
          setFactura(null);
        }
        setMensaje({ tipo: "error", texto: result.motivo ?? codigoError(result.codigo) });
        return;
      }
      setVista(null);
      setConfirmacion(false);
      if ("requiereNuevaConfirmacion" in result.data) {
        const estado = "estado" in result.data ? result.data.estado : null;
        if (estado) setFactura((actual) => actual ? { ...actual, estado, numeroOcupado: estado === "requiere_revision" } : actual);
        setMensaje({ tipo: "error", texto: estado === "ausente_confirmado" ? "ARCA confirmó la ausencia. Revisá y confirmá un nuevo intento por separado." : "El número está ocupado por otro comprobante. Revisá la situación y confirmá un nuevo intento por separado." });
        return;
      }
      setFactura(result.data as FacturaPanelVista);
      setMensaje({ tipo: "exito", texto: "La factura quedó autorizada por ARCA." });
      router.refresh();
    });
  }

  function reconciliar() {
    setMensaje(null);
    transicionar(async () => {
      const result = await reconciliarFacturaAction(pedidoId);
      if (!result.ok) { setMensaje({ tipo: "error", texto: codigoError(result.codigo) }); return; }
      setVista(null);
      setConfirmacion(false);
      if ("requiereNuevaConfirmacion" in result.data) {
        const estado = "estado" in result.data ? result.data.estado : null;
        if (estado) setFactura((actual) => actual ? { ...actual, estado, numeroOcupado: estado === "requiere_revision" } : actual);
        setMensaje({ tipo: "exito", texto: estado === "ausente_confirmado" ? "ARCA confirmó la ausencia del comprobante. Para emitir de nuevo, revisá y confirmá la nueva numeración." : "La consulta fiscal encontró un número que requiere revisión antes de un nuevo intento." });
        return;
      }
      setFactura(result.data as FacturaPanelVista);
      setMensaje({ tipo: "exito", texto: result.data.estado === "autorizado" ? "La factura está autorizada." : "Se actualizó el estado fiscal." });
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="titulo-factura" className={`${styles.soloPantalla} rounded-lg border border-border bg-card p-5`}>
      <h2 id="titulo-factura" className="font-heading text-xl font-bold">Facturación</h2>
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      <p className="mt-2 text-sm text-muted-foreground">Pedido {pedidoNumero}. La emisión requiere pago confirmado y estado confirmado o finalizado.</p>
      {factura ? <div className="mt-4 rounded-md border border-border p-4"><p className="font-semibold">{factura.motivoRechazo ?? textoEstado(factura.estado, factura.numeroOcupado)}</p>
        {factura.numero ? <p className="mt-1">Comprobante {factura.tipo} {String(factura.puntoVenta).padStart(5, "0")}-{String(factura.numero).padStart(8, "0")}</p> : null}
        {factura.cae ? <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2"><div><dt className="inline font-semibold">CAE: </dt><dd className="inline">{factura.cae}</dd></div><div><dt className="inline font-semibold">Vence: </dt><dd className="inline">{factura.caeVencimiento}</dd></div></dl> : null}
        {factura.estado === "autorizado" && qrDisponible ? <Link href={`/admin/facturas/${pedidoId}/imprimir`} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground">Ver comprobante imprimible</Link> : null}
      </div> : null}
      {admiteNuevaEmision && items.length ? <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="mb-2 text-left font-semibold">Revisión de IVA por ítem</caption><thead><tr><th className="py-2 pr-3">Producto</th><th className="py-2 pr-3">Subtotal</th><th className="py-2">Alícuota</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} className="border-t border-border"><td className="py-2 pr-3">{item.nombre}</td><td className="py-2 pr-3">{formatearPrecio(item.subtotalCentavos / 100)}</td><td className="py-2"><label className="sr-only" htmlFor={`iva-${item.id}`}>Alícuota IVA de {item.nombre}</label><select disabled={!puedeEmitir || !puedePrevisualizar || pendiente} id={`iva-${item.id}`} value={alicuotas[item.id] ?? ""} onChange={(event) => { setAlicuotas((actual) => ({ ...actual, [item.id]: event.target.value })); setVista(null); }} className="min-h-11 rounded border border-border bg-background px-2"><option value="">Elegí alícuota</option><option value="21">21%</option><option value="10.5">10,5%</option><option value="0">Exento</option></select></td></tr>)}</tbody></table></div> : null}
      {admiteConciliar && puedeEmitir ? <div className="mt-4"><p className="text-sm">La conciliación consulta a ARCA y no emite otro comprobante.</p><button type="button" disabled={pendiente} onClick={reconciliar} className="mt-2 min-h-11 rounded-lg border border-border px-4 font-semibold">{pendiente ? "Consultando…" : "Conciliar con ARCA"}</button></div> : null}
      {admiteNuevaEmision && puedeEmitir ? <div className="mt-4 flex flex-wrap gap-3"><button type="button" disabled={!puedePrevisualizar || pendiente || items.some((item) => !alicuotas[item.id])} onClick={previsualizar} className="min-h-11 rounded-lg border border-border px-4 font-semibold disabled:opacity-50">{pendiente ? "Calculando…" : "Previsualizar factura"}</button></div> : null}
      {vista && puedeEmitir && admiteNuevaEmision && puedePrevisualizar ? <div className="mt-5 rounded-md bg-muted p-4"><h3 className="font-semibold">Vista previa · Comprobante {vista.tipo}</h3><ul className="mt-2 grid gap-1 text-sm">{vista.detalles.map((detalle) => <li key={detalle.orderItemId} className="flex justify-between gap-3"><span>{detalle.descripcion} · IVA {String(detalle.alicuotaAplicada).replace(".", ",")}%</span><span>{formatearPrecio(detalle.subtotalCentavos / 100)}</span></li>)}</ul><dl className="mt-3 grid gap-1 border-t border-border pt-3 text-sm sm:grid-cols-2"><div><dt className="inline font-semibold">Neto: </dt><dd className="inline">{formatearPrecio(vista.netoCentavos / 100)}</dd></div><div><dt className="inline font-semibold">IVA: </dt><dd className="inline">{formatearPrecio(vista.ivaCentavos / 100)}</dd></div><div><dt className="inline font-semibold">Exento: </dt><dd className="inline">{formatearPrecio(vista.exentoCentavos / 100)}</dd></div><div><dt className="inline font-semibold">Total: </dt><dd className="inline">{formatearPrecio(vista.totalCentavos / 100)} (pedido {formatearPrecio(total)})</dd></div></dl>
        {puedeEmitir ? <><label className="mt-4 flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmacion} onChange={(event) => setConfirmacion(event.target.checked)} className="mt-1 h-4 w-4"/><span>{requiereReintento ? "Confirmo que revisé la conciliación y autorizo un nuevo intento fiscal." : "Confirmo estos datos y autorizo enviar la emisión a ARCA."}</span></label><button type="button" disabled={!confirmacion || pendiente} onClick={emitir} className="mt-3 min-h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50">{pendiente ? "Enviando…" : requiereReintento ? "Confirmar y reintentar emisión" : "Confirmar y emitir"}</button></> : null}
      </div> : null}
      {!puedePrevisualizar ? <p className="mt-4 text-sm text-muted-foreground">La factura queda disponible cuando el pago esté confirmado y el pedido pase a Confirmado o Finalizado.</p> : null}
    </section>
  );
}
