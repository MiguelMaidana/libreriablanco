"use server";

import { administrar } from "@/services/legales";

import { redirect } from "next/navigation";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import { atenderArrepentimiento } from "@/services/admin-pedidos";

export async function atenderArrepentimientoAction(entrada: unknown) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    if (guarda.resultado.tipo === "error") return { ok: false as const, codigo: "error", mensaje: guarda.resultado.mensaje };
    return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  }
  if (!guarda.contexto.permisos.has("ORDERS:EDIT")) return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  return atenderArrepentimiento(entrada);
}

export async function reenviarRetiro(_: string, f: FormData) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    return guarda.resultado.tipo === "error" ? guarda.resultado.mensaje : "Revisá tu sesión antes de continuar.";
  }
  if (!guarda.contexto.permisos.has("ORDERS:EDIT")) return "No tenés permiso para hacer esto.";
  return administrar("retiro", f, guarda.contexto);
}
