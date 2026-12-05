"use server";

import { redirect } from "next/navigation";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import { RUTAS_ADMIN } from "@/lib/auth/rutas";
import { completarCambioContrasena } from "@/services/admin-acceso";
import { depsAcceso } from "@/services/admin-datos";
import type { ResultadoAdmin } from "@/types/admin";

/**
 * Cambio obligatorio de contraseña. Es la ÚNICA acción que acepta una contraseña temporal pendiente
 * (`permitirTemporal: true`). Primero Auth y después la base (ver `completarCambioContrasena`). La entrada es `unknown`.
 */
export async function cambiarContrasenaAction(entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion({ permitirTemporal: true });
  if (guarda.tipo === "resultado") return guarda.resultado;
  // Sin marca pendiente no hay nada que cambiar acá.
  if (!guarda.contexto.perfil.debeCambiarContrasena) return { tipo: "redirigir", destino: RUTAS_ADMIN.inicio };

  const resultado = await completarCambioContrasena(entrada, guarda.contexto.perfil.id, depsAcceso);
  if (resultado.tipo === "ok") redirect(`${RUTAS_ADMIN.inicio}?aviso=contrasena-cambiada`);
  if (resultado.tipo === "campos") return resultado;
  return { tipo: "error", mensaje: resultado.mensaje, codigo: resultado.codigo };
}
