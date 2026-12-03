/** Resultado de una lectura de datos que puede fallar: el detalle del fallo no viaja a la interfaz. */
export type Resultado<T> = { ok: true; data: T } | { ok: false };

/**
 * Registra un error en el log del servidor con su contexto y solo el mensaje (nunca el objeto completo,
 * que podría traer datos de clientes). Sin secretos ni datos personales.
 */
export function registrarError(contexto: string, error: unknown): void {
  let mensaje = "error desconocido";
  if (error instanceof Error) {
    mensaje = error.message;
  } else if (typeof error === "object" && error !== null && "message" in error) {
    mensaje = String((error as { message: unknown }).message);
  } else if (typeof error === "string") {
    mensaje = error;
  }
  console.error(`[${contexto}] ${mensaje}`);
}
