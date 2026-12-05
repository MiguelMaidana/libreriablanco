"use server";

import { redirect } from "next/navigation";
import { RUTAS_ADMIN } from "@/lib/auth/rutas";
import { iniciarSesion } from "@/services/admin-acceso";
import { depsAcceso } from "@/services/admin-datos";
import type { ResultadoAdmin } from "@/types/admin";

/**
 * Ingreso al panel. No hay sesión previa que verificar (excepción explícita 2 de la guarda de acciones): se autentica y
 * después se verifica el perfil. La entrada es `unknown` y se valida otra vez en el servidor.
 */
export async function ingresarAction(entrada: unknown): Promise<ResultadoAdmin> {
  const resultado = await iniciarSesion(entrada, depsAcceso);
  if (resultado.tipo === "ok") {
    redirect(resultado.destino === "inicio" ? RUTAS_ADMIN.inicio : RUTAS_ADMIN.cambiarContrasena);
  }
  if (resultado.tipo === "campos") return resultado;
  return { tipo: "error", mensaje: resultado.mensaje };
}
