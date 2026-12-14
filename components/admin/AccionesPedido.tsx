"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cambiarEstadoPedidoAction, cancelarPedidoAction } from "@/app/admin/(panel)/pedidos/actions";
import { DialogoConfirmacion } from "./DialogoConfirmacion";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { formatearPrecio } from "@/utils/formato";
import type { EstadoPedidoAdmin, MedioPagoPedidoAdmin } from "@/types/admin-pedidos";

type Props = { pedidoId: string; version: number; estado: EstadoPedidoAdmin; total: number; nombreCliente: string; medioPago: MedioPagoPedidoAdmin; pagoConfirmado: boolean; solicitudId?: string; puedeEditar: boolean; puedeCancelar: boolean; puedeCancelarPagado: boolean; puedeConfirmarPago?: boolean };

export function AccionesPedido({ pedidoId, version, estado, total, nombreCliente, medioPago, pagoConfirmado, solicitudId, puedeEditar, puedeCancelar, puedeCancelarPagado, puedeConfirmarPago = true }: Props) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [motivo, setMotivo] = useState("");
  const [motivoCodigo, setMotivoCodigo] = useState(solicitudId ? "CUSTOMER_WITHDRAWAL" : "");
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);

  const cambiar = (hacia: EstadoPedidoAdmin, razon: string | null) => {
    setMensaje(null);
    iniciar(async () => {
      const resultado = hacia === "CANCELLED"
        ? await cancelarPedidoAction({ pedidoId, version, hacia, motivoCodigo, motivo: razon, confirmar: true, solicitudId: solicitudId ?? null })
        : await cambiarEstadoPedidoAction({ pedidoId, version, hacia, motivo: razon });
      if (!resultado.ok) {
        setMensaje({ tipo: "error", texto: resultado.mensaje });
        return;
      }
      setMensaje({ tipo: "exito", texto: resultado.mensaje ?? "El pedido quedó actualizado." });
      router.refresh();
    });
  };

  const [accion, setAccion] = useState<"CANCELLED" | "CONFIRMED" | "COMPLETED" | null>(null);
  const puedeConfirmar = estado === "NEW" && puedeEditar && puedeConfirmarPago;
  const puedeFinalizar = estado === "CONFIRMED" && puedeEditar;
  const puedeCancelarActual = (estado === "NEW" || estado === "CONFIRMED") && puedeCancelar && (!pagoConfirmado || puedeCancelarPagado);
  if (!puedeConfirmar && !puedeFinalizar && !puedeCancelarActual && !mensaje) return null;

  return (
    <section aria-labelledby="acciones-pedido" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card">
      <h2 id="acciones-pedido" className="font-heading text-lg font-bold">Acciones del pedido</h2>
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      <div className="flex flex-wrap gap-3">
        {puedeConfirmar ? <button type="button" disabled={pendiente} onClick={() => setAccion("CONFIRMED")} className={CLASE_ACCION_PRIMARIA}>Confirmar pago</button> : null}
        {puedeFinalizar ? <button type="button" disabled={pendiente} onClick={() => setAccion("COMPLETED")} className={CLASE_ACCION_PRIMARIA}>Marcar como finalizado</button> : null}
      </div>
      {puedeCancelarActual ? (
        <form onSubmit={(evento) => { evento.preventDefault(); setAccion("CANCELLED"); }} className="flex flex-col gap-3 border-t border-border pt-4">
          {pagoConfirmado ? <p className="rounded-md bg-muted p-3 text-sm">Pedido pagado · {medioPago === "MERCADO_PAGO" ? "Mercado Pago" : "Transferencia"} · {nombreCliente} · {formatearPrecio(total)}. Se registrará una devolución pendiente.</p> : null}
          <label htmlFor="codigo-motivo-cancelacion" className="text-sm font-semibold">Motivo de cancelación</label>
          <select id="codigo-motivo-cancelacion" required value={motivoCodigo} onChange={(evento) => setMotivoCodigo(evento.target.value)} className="w-full rounded-md border border-input bg-background p-3 text-base">
            <option value="">Elegí un motivo</option><option value="CUSTOMER_WITHDRAWAL">Arrepentimiento del cliente</option><option value="OUT_OF_STOCK">Sin stock</option><option value="ORDER_ERROR">Error en el pedido</option><option value="NOT_PICKED_UP">Pedido no retirado</option><option value="OTHER">Otro</option>
          </select>
          {motivoCodigo === "OTHER" || motivo ? <label htmlFor="motivo-cancelacion" className="text-sm font-semibold">Detalle</label> : null}
          {motivoCodigo === "OTHER" || motivo ? <textarea id="motivo-cancelacion" value={motivo} maxLength={1000} required={motivoCodigo === "OTHER"} onChange={(evento) => setMotivo(evento.target.value)} rows={3} className="w-full rounded-md border border-input bg-background p-3 text-base" aria-describedby="ayuda-motivo-cancelacion" /> : null}
          <p id="ayuda-motivo-cancelacion" className="text-sm text-muted-foreground">Para «Otro», describí el motivo.</p>
          <p className="text-sm text-muted-foreground">Si hay una factura reservada, en conciliación o autorizada, la cancelación se rechazará.</p>
          <button type="submit" disabled={pendiente || !motivoCodigo || motivoCodigo === "OTHER" && !motivo.trim()} className={CLASE_ACCION + " self-start border-destructive! text-red-700"}>Cancelar pedido</button>
        </form>
      ) : null}
      {accion && <DialogoConfirmacion
        titulo={accion === "CANCELLED" ? "¿Cancelar pedido?" : accion === "CONFIRMED" ? "¿Confirmar pago?" : "¿Finalizar pedido?"}
        descripcion={nombreCliente + " · " + formatearPrecio(total) + " · " +
          (medioPago === "MERCADO_PAGO" ? "Mercado Pago" : "Transferencia") +
          (accion === "CANCELLED" && pagoConfirmado ? ". Se registrará una devolución pendiente." : "")}
        destructiva={accion === "CANCELLED"}
        onCancelar={() => setAccion(null)}
        onConfirmar={() => {
          setAccion(null);
          cambiar(accion, accion === "CANCELLED" ? motivo : null);
        }}
      />}
    </section>
  );
}
