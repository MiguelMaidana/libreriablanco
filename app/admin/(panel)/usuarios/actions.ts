"use server";

import { exigirAdminAccion } from "@/lib/auth/sesion";
import { depsUsuarios } from "@/services/admin-datos";
import { asignarContrasenaTemporal, cambiarEstadoUsuario, crearUsuario, editarUsuario } from "@/services/admin-usuarios";
import type { ResultadoAdmin } from "@/types/admin";

// Las Server Actions son alcanzables por POST directo: cada una reverifica sesión, estado, contraseña temporal y permisos,
// trata la entrada como `unknown` y la valida; las reglas finales (R11, RF-24, RF-26...) las vuelve a aplicar la base.
// Nunca devuelven ni registran la contraseña temporal.

export async function crearUsuarioAction(entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return crearUsuario(guarda.contexto, entrada, depsUsuarios);
}

export async function editarUsuarioAction(usuarioId: unknown, entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return editarUsuario(guarda.contexto, usuarioId, entrada, depsUsuarios);
}

export async function cambiarEstadoUsuarioAction(usuarioId: unknown, entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return cambiarEstadoUsuario(guarda.contexto, usuarioId, entrada, depsUsuarios);
}

export async function asignarContrasenaTemporalAction(usuarioId: unknown, entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return asignarContrasenaTemporal(guarda.contexto, usuarioId, entrada, depsUsuarios);
}
