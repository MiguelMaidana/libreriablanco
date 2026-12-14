"use server";

import { administrar } from "@/services/legales";

import { redirect } from "next/navigation";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import { guardarConfiguracion } from "@/services/admin-pedidos";
import { validarConfiguracionNotificacionesMail } from "@/lib/validations/notificaciones-mail";
import { guardarConfiguracionNotificacionesMail } from "@/services/notificaciones-mail-datos";
import { revalidatePath } from "next/cache";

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

export async function guardarNotificacionesMailAction(entrada: unknown) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    return { ok: false as const, mensaje: guarda.resultado.tipo === "error" ? guarda.resultado.mensaje : "No tenés permiso para hacer esto." };
  }
  if (!guarda.contexto.permisos.has("SETTINGS:EDIT")) return { ok: false as const, mensaje: "No tenés permiso para hacer esto." };
  const validacion = validarConfiguracionNotificacionesMail(entrada);
  if (!validacion.ok) return { ok: false as const, mensaje: Object.values(validacion.errores)[0] ?? "Revisá los datos ingresados." };
  try {
    const version = await guardarConfiguracionNotificacionesMail(guarda.contexto.perfil.id, validacion.datos, validacion.datos.version);
    revalidatePath("/admin/configuracion");
    return { ok: true as const, version, mensaje: "La configuración de notificaciones quedó guardada." };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : error && typeof error === "object" && "message" in error && typeof error.message === "string" ? error.message : "";
    if (mensaje.includes("admin_conflicto")) return { ok: false as const, mensaje: "La configuración cambió. Actualizá la página e intentá nuevamente." };
    if (mensaje.includes("admin_sin_permiso")) return { ok: false as const, mensaje: "No tenés permiso para hacer esto." };
    console.error("[notificaciones-mail.admin] configuracion_guardar_fallida");
    return { ok: false as const, mensaje: "No pudimos guardar la configuración. Intentá nuevamente." };
  }
}

export async function guardarLegal(_: string, f: FormData) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    return guarda.resultado.tipo === "error" ? guarda.resultado.mensaje : "Revisá tu sesión antes de continuar.";
  }
  if (!guarda.contexto.permisos.has("SETTINGS:EDIT")) return "No tenés permiso para hacer esto.";
  return administrar("config", f, guarda.contexto);
}
