"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  consultarEstadoPagoAction,
  reintentarPagoMercadoPagoAction,
} from "@/app/(store)/checkout/actions";
import { almacenCarrito } from "@/lib/carrito/almacen";
import { useCarrito } from "@/lib/carrito/useCarrito";
import type { EstadoPagoPublico } from "@/types/mercado-pago";
import { formatearPrecio } from "@/utils/formato";

const INTERVALO_CONSULTA_MS = 4000;
const MAXIMO_CONSULTAS = 30;

function identificadorCarrito(idPedido: string): string {
  return "lb-mp-carrito-" + idPedido;
}

function vaciarCarritoSiCorresponde(estado: EstadoPagoPublico): void {
  try {
    const nombreAlmacenamiento = identificadorCarrito(estado.token);
    const snapshot = sessionStorage.getItem(nombreAlmacenamiento);
    if (!snapshot) return;
    const carrito = almacenCarrito().obtenerEstado().lineas.map((linea) => ({
      productoId: linea.productoId,
      varianteId: linea.varianteId,
      cantidad: linea.cantidad,
      precio: linea.precio,
    }));
    if (JSON.stringify(carrito) === snapshot) almacenCarrito().vaciar();
    sessionStorage.removeItem(nombreAlmacenamiento);
  } catch {
    // Si el almacenamiento no está disponible, conserva el carrito.
  }
}

function textoEstado(estado: EstadoPagoPublico): string {
  if (estado.paymentStatus === "refunded") return "El pago tiene una devolución en revisión";
  if (estado.paymentStatus === "charged_back") return "El pago tiene un contracargo en revisión";
  if (estado.orderStatus === "CANCELLED") return "El pedido está cancelado. Si se recibió un pago, queda en revisión.";
  if (estado.orderStatus === "COMPLETED") return estado.paymentStatus === "approved" ? "Pago aprobado · pedido finalizado" : "Pedido finalizado";
  if (estado.paymentStatus === "approved" || estado.orderStatus === "CONFIRMED") return "Pago aprobado";
  if (estado.paymentStatus === "rejected" || estado.paymentStatus === "failed") return "El pago no se completó";
  return "Estamos verificando tu pago";
}

function pagoAprobado(estado: EstadoPagoPublico): boolean {
  return (estado.orderStatus === "CONFIRMED" || estado.orderStatus === "COMPLETED") && estado.paymentStatus === "approved";
}

export function EstadoPagoMercadoPago({ inicial }: { inicial: EstadoPagoPublico }) {
  const [estado, setEstado] = useState(inicial);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [reintentando, iniciarReintento] = useTransition();
  const carrito = useCarrito();
  const consultas = useRef(0);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const token = estado.token;

  useEffect(() => {
    if (carrito.cargado && pagoAprobado(estado)) vaciarCarritoSiCorresponde(estado);
  }, [estado, carrito.cargado]);

  useEffect(() => {
    const actual = estadoRef.current;
    if (pagoAprobado(actual)) return;

    const timer = window.setInterval(() => {
      const actual = estadoRef.current;
      if (pagoAprobado(actual) || actual.orderStatus === "CANCELLED" || actual.orderStatus === "COMPLETED" || ["rejected", "failed", "refunded", "charged_back"].includes(actual.paymentStatus ?? "")) {
        window.clearInterval(timer);
        return;
      }
      if (consultas.current >= MAXIMO_CONSULTAS) {
        window.clearInterval(timer);
        return;
      }
      consultas.current += 1;
      void consultarEstadoPagoAction(token).then((actualizado) => {
        if (actualizado) setEstado(actualizado);
      });
    }, INTERVALO_CONSULTA_MS);
    return () => window.clearInterval(timer);
  }, [token, carrito.cargado]);

  function reintentar() {
    setMensaje(null);
    iniciarReintento(async () => {
      const url = await reintentarPagoMercadoPagoAction(estado.token);
      if (url) window.location.assign(url);
      else setMensaje("No pudimos retomar el pago. Intentá nuevamente en unos minutos.");
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-5" aria-live="polite">
      <h1 className="font-heading text-2xl font-bold">Pedido {estado.orderNumber}</h1>
      <p className="mt-2">Total: <strong>{formatearPrecio(estado.total)}</strong></p>
      <p className="mt-2 font-semibold">{textoEstado(estado)}</p>
      {estado.orderStatus === "CONFIRMED" ? (
        <p className="mt-2 text-muted-foreground">Tu pedido quedó confirmado. Coordinamos el retiro por WhatsApp.</p>
      ) : null}
      {estado.canRetry ? (
        <button
          type="button"
          onClick={reintentar}
          disabled={reintentando}
          className="mt-4 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground disabled:opacity-60"
        >
          {reintentando ? "Conectando…" : "Reintentar pago"}
        </button>
      ) : null}
      {mensaje ? <p role="alert" className="mt-3 text-sm">{mensaje}</p> : null}
      <p className="mt-4">
        <Link href="/tienda" className="font-semibold text-primary underline">Seguir comprando</Link>
      </p>
    </section>
  );
}
