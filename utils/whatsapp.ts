/** Número de WhatsApp válido: solo dígitos, de 8 a 15, con código de país y sin "+". */
export function esNumeroWhatsApp(numero: string | null | undefined): numero is string {
  return typeof numero === "string" && /^[0-9]{8,15}$/.test(numero);
}

/** Enlace `wa.me` con el mensaje codificado, o `null` si el número falta o es inválido. */
export function armarUrlWhatsApp(numero: string | null | undefined, mensaje: string): string | null {
  if (!esNumeroWhatsApp(numero)) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

export function mensajeConsultaGeneral(plantilla = "Hola, quería hacer una consulta."): string {
  return plantilla;
}

export function mensajeProducto(nombre: string, variante?: string | null): string {
  const base = `Hola, quería consultar por:\n${nombre}`;
  return variante ? `${base} — ${variante}` : base;
}

export function mensajeArrepentimiento(codigo: string): string {
  return `Hola, solicité el botón de arrepentimiento. Código de constancia: ${codigo}.`;
}

export function mensajeListaUtiles(): string {
  return "Hola, quiero mandarles mi lista de útiles para que me la armen.";
}
