"use server";

import { redirect } from "next/navigation";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import { guardarConfiguracion } from "@/services/admin-pedidos";

export async function guardarConfiguracionAction(entrada: unknown) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    if (guarda.resultado.tipo === "error") return { ok: false as const, codigo: "error", mensaje: guarda.resultado.mensaje };
    return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  }
  if (!guarda.contexto.permisos.has("SETTINGS:EDIT")) return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  return guardarConfiguracion(entrada);
}
