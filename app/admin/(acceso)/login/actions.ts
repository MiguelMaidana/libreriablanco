"use server";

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
    // Se devuelve el destino (no redirect): un redirect dentro de la acción llegaba al formulario como error y
    // mostraba un instante "No pudimos completar la operación" antes de navegar.
    return { tipo: "redirigir", destino: resultado.destino === "inicio" ? RUTAS_ADMIN.inicio : RUTAS_ADMIN.cambiarContrasena };
  }
  if (resultado.tipo === "campos") return resultado;
  return { tipo: "error", mensaje: resultado.mensaje };
}
