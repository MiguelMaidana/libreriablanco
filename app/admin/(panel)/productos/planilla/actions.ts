"use server";

import { exigirAdminAccion } from "@/lib/auth/sesion";
import { LIMITE_BYTES_PLANILLA, TEXTOS_PLANILLA } from "@/lib/content/catalogo-admin";
import { depsPlanilla } from "@/services/admin-catalogo-datos";
import { aplicarPlanilla, previsualizarPlanilla } from "@/services/admin-planilla";
import type { ResultadoAdmin } from "@/types/admin";
import type { ResultadoAplicarPlanilla, ResultadoPrevisualizar } from "@/types/catalogo-admin";

// Las Server Actions son alcanzables por POST directo: cada una reverifica sesión y permisos, trata la entrada como
// `unknown`, vuelve a comprobar el tamaño del archivo (el límite de 512 KB está por debajo del tope de 1 MB de las Server
// Actions) y recalcula todo desde el archivo: nunca confía en lo que mostró la vista previa.

type ArchivoLeido = { ok: true; bytes: Uint8Array } | { ok: false; mensaje: string };

async function leerArchivo(entrada: unknown): Promise<ArchivoLeido> {
  if (!(entrada instanceof FormData)) return { ok: false, mensaje: TEXTOS_PLANILLA.sinArchivo };
  const archivo = entrada.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: TEXTOS_PLANILLA.sinArchivo };
  if (archivo.size > LIMITE_BYTES_PLANILLA) return { ok: false, mensaje: TEXTOS_PLANILLA.demasiadoGrande };
  return { ok: true, bytes: new Uint8Array(await archivo.arrayBuffer()) };
}

export async function previsualizarPlanillaAction(entrada: unknown): Promise<ResultadoPrevisualizar | ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const archivo = await leerArchivo(entrada);
  if (!archivo.ok) return { tipo: "archivo", mensaje: archivo.mensaje };
  return previsualizarPlanilla(guarda.contexto, { bytes: archivo.bytes }, depsPlanilla);
}

export async function aplicarPlanillaAction(entrada: unknown): Promise<ResultadoAplicarPlanilla | ResultadoAdmin> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") return guarda.resultado;
  const archivo = await leerArchivo(entrada);
  if (!archivo.ok) return { tipo: "archivo", mensaje: archivo.mensaje };
  return aplicarPlanilla(guarda.contexto, { bytes: archivo.bytes }, depsPlanilla);
}
