/** Contenido fijo de marca de la tienda pública (los datos del comercio salen de `settings`). */

export const NOMBRE_MARCA = "Librería Blanco";

export const BARRA_INFORMATIVA = {
  largo: {
    texto: "Retirá gratis por nuestro local · ¿Necesitás envío?",
    enlace: "Consultanos por WhatsApp",
  },
  // Versión simplificada para pantallas chicas.
  corto: {
    texto: "Retirá gratis por nuestro local ·",
    enlace: "Envíos por WhatsApp",
  },
} as const;

export type IconoBeneficio = "tienda" | "billetera" | "chat";

/** `corto`: rótulo que se ve en mobile, donde los 3 beneficios van en una sola fila. */
export const BENEFICIOS: ReadonlyArray<{ titulo: string; corto: string; detalle: string; icono: IconoBeneficio }> = [
  { titulo: "Retiro en el local", corto: "Retiro en el local", detalle: "Envíos a consultar por WhatsApp", icono: "tienda" },
  { titulo: "Pago por transferencia", corto: "Transferencia", detalle: "Con comprobante por WhatsApp", icono: "billetera" },
  { titulo: "Atención por WhatsApp", corto: "WhatsApp", detalle: "Consultanos lo que necesites", icono: "chat" },
];

export const LISTA_UTILES = {
  titulo: "¿Tenés la lista de útiles?",
  texto: "Mandala por WhatsApp y te la armamos",
  boton: "Mandar la lista por WhatsApp",
} as const;

export const TEXTO_FOOTER = "Todo para el estudio, la oficina y el arte.";

export const TEXTO_SIN_DATOS = {
  titulo: "No pudimos cargar esta página",
  detalle: "Estamos teniendo un problema para mostrar la información. Probá de nuevo en unos minutos.",
  reintentar: "Reintentar",
} as const;
