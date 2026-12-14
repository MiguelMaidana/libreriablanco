// BORRADORES para revisión jurídica antes de publicar. Revisar transferencias, registro y conservación.
export const plazoRevocacion =
  "Podés arrepentirte dentro de los 10 días corridos desde la compra o la entrega o retiro, lo que ocurra después. Si el último día es inhábil, el plazo se extiende al siguiente día hábil.";
export const leyendaAAIP =
  "LA AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.";
// Mantener centavos aunque la tienda redondee otros importes a pesos enteros.
const formatoFiscal = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export function importeFiscal(valor: number) {
  return formatoFiscal.format(valor);
}
export const transparencia = {
  titulo: "Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)",
  iva: "IVA Contenido",
  otros: "Otros Impuestos Nacionales Indirectos",
  // No reemplazar por cero sin validación del contador y muestra real.
  importeOtros: "Pendiente de validación contable",
};
export const enlacesLegales = {
  ciudad: "https://buenosaires.gob.ar/gobierno-y-vinculo-ciudadano/defensa-al-consumidor",
  federal: "https://autogestion.produccion.gob.ar/consumidores",
};
