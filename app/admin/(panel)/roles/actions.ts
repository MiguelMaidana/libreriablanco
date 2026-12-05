"use server";

import { exigirAdminAccion } from "@/lib/auth/sesion";
import { depsRoles } from "@/services/admin-datos";
import { cambiarEstadoRol, crearRol, editarRol } from "@/services/admin-roles";
import type { ResultadoAdmin } from "@/types/admin";

// Las Server Actions son alcanzables por POST directo: cada una reverifica sesión, estado, contraseña temporal y permisos,
// trata la entrada como `unknown` y la valida; las reglas finales (R11, RN-09...) las vuelve a aplicar la base.

export async function crearRolAction(entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return crearRol(guarda.contexto, entrada, depsRoles);
}

export async function editarRolAction(rolId: unknown, entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return editarRol(guarda.contexto, rolId, entrada, depsRoles);
}

export async function cambiarEstadoRolAction(rolId: unknown, activo: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return cambiarEstadoRol(guarda.contexto, rolId, activo, depsRoles);
}
