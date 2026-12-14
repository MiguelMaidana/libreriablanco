"use server";

import { exigirAdminAccion } from "@/lib/auth/sesion";
import { marcarDevolucionHecha } from "@/services/admin-pedidos";

export async function marcarDevolucionHechaAction(entrada: unknown) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return { ok: false as const, codigo: "sin_permiso", mensaje: "No tenés permiso para registrar devoluciones." };
  return marcarDevolucionHecha(entrada);
}
