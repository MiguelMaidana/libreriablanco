import { exigirAdminAccion } from "@/lib/auth/sesion";
import { ENCABEZADOS_PLANTILLA, FILA_EJEMPLO_PLANTILLA, NOMBRE_ARCHIVO_PLANTILLA } from "@/lib/content/catalogo-admin";
import { puedeUsarPlanilla } from "@/utils/catalogo-admin-reglas";
import { generarCsv } from "@/utils/csv";

/**
 * Descarga de la plantilla CSV (con la columna `iva` y su ejemplo en 21). Verifica la sesión y el permiso (Productos ->
 * Crear o Editar) en el servidor ANTES de responder: no se confía en que solo la pantalla ofrezca el enlace. Sin sesión o sin
 * permiso no devuelve el archivo.
 */
export async function GET(): Promise<Response> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    return new Response(null, { status: guarda.resultado.tipo === "redirigir" ? 401 : 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!puedeUsarPlanilla(guarda.contexto.permisos)) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const csv = generarCsv([[...ENCABEZADOS_PLANTILLA], [...FILA_EJEMPLO_PLANTILLA]], { conBom: true });
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${NOMBRE_ARCHIVO_PLANTILLA}"`,
      "Cache-Control": "no-store",
    },
  });
}
