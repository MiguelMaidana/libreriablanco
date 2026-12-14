/** Solo se publica texto local. Las respuestas de WSFE pueden contener datos fiscales. */
export function motivoRechazo(resolucion: unknown): string | undefined {
  if (!resolucion || typeof resolucion !== "object") return;
  const { errors, observations } = resolucion as Record<string, unknown>;
  for (const lista of [errors, observations]) {
    if (Array.isArray(lista) && lista.some((item) => item?.codigo === "10069")) {
      return "ARCA 10069 · El CUIT del comprador no puede ser el de la librería.";
    }
  }
}
