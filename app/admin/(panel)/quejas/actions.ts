"use server";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import { administrar } from "@/services/legales";

export async function responder(_: string, f: FormData) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    return guarda.resultado.tipo === "error" ? guarda.resultado.mensaje : "Revisá tu sesión antes de continuar.";
  }
  if (!guarda.contexto.permisos.has("COMPLAINTS:EDIT")) return "No tenés permiso para hacer esto.";
  return administrar("respuesta", f, guarda.contexto);
}
export async function reenviar(_: string, f: FormData) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    return guarda.resultado.tipo === "error" ? guarda.resultado.mensaje : "Revisá tu sesión antes de continuar.";
  }
  if (!guarda.contexto.permisos.has("COMPLAINTS:EDIT")) return "No tenés permiso para hacer esto.";
  return administrar("queja", f, guarda.contexto);
}
