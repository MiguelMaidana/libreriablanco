import { validarArrepentimiento } from "@/lib/validations/arrepentimiento";
import type { DatosArrepentimiento, ResultadoArrepentimiento } from "@/types/pedidos";
import { generarCodigoConstancia } from "@/utils/codigo-constancia";
import { armarUrlWhatsApp, mensajeArrepentimiento } from "@/utils/whatsapp";

/** Reintentos ante la colisión (muy improbable) del código de constancia. */
export const REINTENTOS_CODIGO = 3;

export type DependenciasArrepentimiento = {
  /** Guarda la solicitud. `colision` si el código ya existía (restricción única); lanza ante cualquier otro error. */
  guardar: (codigo: string, datos: DatosArrepentimiento) => Promise<"ok" | "colision">;
  /** Número en [0, 1) de un generador seguro (se inyecta para poder probar). */
  aleatorio: () => number;
  /** Número de WhatsApp válido del comercio, o `null` si no está configurado. */
  numeroWhatsApp: () => Promise<string | null>;
  registrarError: (contexto: string, error: unknown) => void;
};

/**
 * Registra la solicitud del botón de arrepentimiento y devuelve el código de constancia. No consulta pedidos: la
 * respuesta tiene la misma forma exista o no el número de pedido que escribió la persona. Nunca lanza.
 */
export async function registrarArrepentimiento(
  entrada: unknown,
  deps: DependenciasArrepentimiento,
): Promise<ResultadoArrepentimiento> {
  try {
    const validacion = validarArrepentimiento(entrada);
    if (!validacion.ok) {
      // Campo trampa lleno: el mismo error genérico, sin revelar el motivo.
      if (validacion.esBot) return { tipo: "error" };
      return { tipo: "campos", errores: validacion.errores };
    }

    for (let intento = 0; intento <= REINTENTOS_CODIGO; intento += 1) {
      const codigo = generarCodigoConstancia(deps.aleatorio);
      const resultado = await deps.guardar(codigo, validacion.datos);
      if (resultado === "ok") {
        const urlWhatsApp = armarUrlWhatsApp(await deps.numeroWhatsApp(), mensajeArrepentimiento(codigo));
        return { tipo: "ok", codigo, urlWhatsApp };
      }
    }
    deps.registrarError("arrepentimiento.registrar", "No se pudo generar un código de constancia único");
    return { tipo: "error" };
  } catch (error) {
    deps.registrarError("arrepentimiento.registrar", error);
    return { tipo: "error" };
  }
}
