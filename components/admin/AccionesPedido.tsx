"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cambiarEstadoPedidoAction } from "@/app/admin/(panel)/pedidos/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { formatearPrecio } from "@/utils/formato";
import type { EstadoPedidoAdmin } from "@/types/admin-pedidos";

type Props = { pedidoId: string; version: number; estado: EstadoPedidoAdmin; total: number; puedeEditar: boolean; puedeCancelar: boolean; puedeConfirmarPago?: boolean };

export function AccionesPedido({ pedidoId, version, estado, total, puedeEditar, puedeCancelar, puedeConfirmarPago = true }: Props) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [motivo, setMotivo] = useState("");
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);

  const cambiar = (hacia: EstadoPedidoAdmin, razon: string | null) => {
    setMensaje(null);
    iniciar(async () => {
      const resultado = await cambiarEstadoPedidoAction({ pedidoId, version, hacia, motivo: razon });
      if (!resultado.ok) {
        setMensaje({ tipo: "error", texto: resultado.mensaje });
        return;
      }
      setMensaje({ tipo: "exito", texto: resultado.mensaje ?? "El pedido quedó actualizado." });
      router.refresh();
    });
  };

  const confirmar = (hacia: EstadoPedidoAdmin, nombre: string) => {
    if (window.confirm(`¿Confirmás ${nombre} el pedido por ${formatearPrecio(total)}?`)) cambiar(hacia, null);
  };
  const puedeConfirmar = estado === "NEW" && puedeEditar && puedeConfirmarPago;
  const puedeFinalizar = estado === "CONFIRMED" && puedeEditar;
  const puedeCancelarActual = (estado === "NEW" || estado === "CONFIRMED") && puedeCancelar;
  if (!puedeConfirmar && !puedeFinalizar && !puedeCancelarActual && !mensaje) return null;

  return (
    <section aria-labelledby="acciones-pedido" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card">
      <h2 id="acciones-pedido" className="font-heading text-lg font-bold">Acciones del pedido</h2>
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      <div className="flex flex-wrap gap-3">
        {puedeConfirmar ? <button type="button" disabled={pendiente} onClick={() => confirmar("CONFIRMED", "confirmar el pago de")} className={CLASE_ACCION_PRIMARIA}>Confirmar pago</button> : null}
        {puedeFinalizar ? <button type="button" disabled={pendiente} onClick={() => confirmar("COMPLETED", "finalizar")} className={CLASE_ACCION_PRIMARIA}>Marcar como finalizado</button> : null}
      </div>
      {puedeCancelarActual ? (
        <form onSubmit={(evento) => { evento.preventDefault(); if (motivo.trim() && window.confirm("¿Confirmás cancelar este pedido?")) cambiar("CANCELLED", motivo); }} className="flex flex-col gap-3">
          <label htmlFor="motivo-cancelacion" className="text-sm font-semibold">Motivo de cancelación</label>
          <textarea id="motivo-cancelacion" value={motivo} minLength={1} maxLength={1000} required onChange={(evento) => setMotivo(evento.target.value)} rows={3} className="w-full rounded-md border border-input bg-background p-3 text-base" aria-describedby="ayuda-motivo-cancelacion" />
          <p id="ayuda-motivo-cancelacion" className="text-sm text-muted-foreground">Ingresá entre 1 y 1000 caracteres.</p>
          <p className="text-sm text-muted-foreground">Si hay una factura reservada, en conciliación o autorizada, la cancelación se rechazará.</p>
          <button type="submit" disabled={pendiente || !motivo.trim()} className={CLASE_ACCION}>Cancelar pedido</button>
        </form>
      ) : null}
    </section>
  );
}
