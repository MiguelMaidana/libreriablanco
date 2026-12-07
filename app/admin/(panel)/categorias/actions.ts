"use server";

import { exigirAdminAccion } from "@/lib/auth/sesion";
import {
  cambiarEstadoCategoria,
  crearCategoria,
  editarCategoria,
  eliminarCategoria,
  moverCategoria,
} from "@/services/admin-categorias";
import { depsCatalogo } from "@/services/admin-catalogo-datos";
import type { ResultadoAdmin } from "@/types/admin";

// Las Server Actions son alcanzables por POST directo: cada una reverifica sesión, estado, contraseña temporal y permisos,
// trata la entrada como `unknown` y la valida; las reglas finales las vuelve a aplicar la base (`admin_catalog_*`).

export async function crearCategoriaAction(entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return crearCategoria(guarda.contexto, entrada, depsCatalogo);
}

export async function editarCategoriaAction(categoriaId: unknown, entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return editarCategoria(guarda.contexto, categoriaId, entrada, depsCatalogo);
}

export async function moverCategoriaAction(categoriaId: unknown, direccion: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return moverCategoria(guarda.contexto, categoriaId, direccion, depsCatalogo);
}

export async function cambiarEstadoCategoriaAction(categoriaId: unknown, activa: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return cambiarEstadoCategoria(guarda.contexto, categoriaId, activa, depsCatalogo);
}

export async function eliminarCategoriaAction(categoriaId: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return eliminarCategoria(guarda.contexto, categoriaId, depsCatalogo);
}
