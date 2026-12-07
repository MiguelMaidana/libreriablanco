"use server";

import { after } from "next/server";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import {
  cambiarEstadoProducto,
  cambiarMarcaProducto,
  cambiarPrecios,
  crearProducto,
  editarProducto,
  eliminarProducto,
} from "@/services/admin-catalogo";
import { depsCatalogo, depsFotos } from "@/services/admin-catalogo-datos";
import { confirmarSubida, descartarSubida, limpiarFotos, solicitarSubida, type ResultadoFoto, type ResultadoSubida } from "@/services/admin-fotos";
import type { ResultadoAdmin } from "@/types/admin";

// Las Server Actions son alcanzables por POST directo: cada una reverifica sesión, estado, contraseña temporal y permisos,
// trata la entrada como `unknown` y la valida; las reglas finales las vuelve a aplicar la base (`admin_catalog_*`).
// Las de fotos exigen Productos -> Crear o Editar; confirmar y descartar validan la forma del path y resuelven la reserva en
// la base antes de tocar Storage (el path del navegador nunca se usa para leer ni borrar).

/** Limpieza oportunista de fotos (reservas vencidas y archivos quitados) una vez enviada la respuesta. */
function limpiarDespues(): void {
  after(async () => {
    await limpiarFotos(depsFotos);
  });
}

export async function crearProductoAction(entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const resultado = await crearProducto(guarda.contexto, entrada, depsCatalogo);
  if (resultado.tipo === "ok") limpiarDespues();
  return resultado;
}

export async function editarProductoAction(productoId: unknown, entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const resultado = await editarProducto(guarda.contexto, productoId, entrada, depsCatalogo);
  if (resultado.tipo === "ok") limpiarDespues();
  return resultado;
}

export async function cambiarMarcaProductoAction(productoId: unknown, marca: unknown, valor: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return cambiarMarcaProducto(guarda.contexto, productoId, marca, valor, depsCatalogo);
}

export async function cambiarPreciosAction(productoId: unknown, entrada: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return cambiarPrecios(guarda.contexto, productoId, entrada, depsCatalogo);
}

export async function cambiarEstadoProductoAction(productoId: unknown, activo: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  return cambiarEstadoProducto(guarda.contexto, productoId, activo, depsCatalogo);
}

export async function eliminarProductoAction(productoId: unknown): Promise<ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const resultado = await eliminarProducto(guarda.contexto, productoId, depsCatalogo);
  if (resultado.tipo === "ok") limpiarDespues();
  return resultado;
}

// --- Fotos -----------------------------------------------------------------------------------------------------------------

/** Paso 1: la base emite la reserva y el servidor la URL firmada (`upsert: false`). Devuelve `{ path, token }`. */
export async function solicitarSubidaFotoAction(entrada: unknown): Promise<ResultadoSubida | ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const resultado = await solicitarSubida(guarda.contexto, entrada, depsFotos);
  limpiarDespues();
  return resultado;
}

/** Paso 2: verifica el contenido real del archivo subido (primeros bytes) y lo deja verificado en la reserva. */
export async function confirmarFotoSubidaAction(ruta: unknown): Promise<ResultadoFoto | ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const resultado = await confirmarSubida(guarda.contexto, ruta, depsFotos);
  limpiarDespues();
  return resultado;
}

/** Descarta una subida propia que no se guardó (Cancelar o quitar una foto recién subida). */
export async function descartarFotoSubidaAction(ruta: unknown): Promise<ResultadoFoto | ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const resultado = await descartarSubida(guarda.contexto, ruta, depsFotos);
  limpiarDespues();
  return resultado;
}
