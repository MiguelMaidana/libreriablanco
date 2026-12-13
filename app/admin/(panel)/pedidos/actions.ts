"use server";

import { redirect } from "next/navigation";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import { cambiarEstadoPedido, cancelarPedido } from "@/services/admin-pedidos";

export async function cambiarEstadoPedidoAction(entrada: unknown) {
  if (typeof entrada === "object" && entrada !== null && (entrada as Record<string, unknown>).hacia === "CANCELLED") {
    return cancelarPedidoAction(entrada);
  }
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    if (guarda.resultado.tipo === "error") return { ok: false as const, codigo: "error", mensaje: guarda.resultado.mensaje };
    return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  }
  const cancelando = typeof entrada === "object" && entrada !== null && (entrada as Record<string, unknown>).hacia === "CANCELLED";
  const permiso = cancelando ? "ORDERS:DELETE" : "ORDERS:EDIT";
  if (!guarda.contexto.permisos.has(permiso)) return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  return cambiarEstadoPedido(entrada);
}

export async function cancelarPedidoAction(entrada: unknown) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  }
  return cancelarPedido(entrada);
}
