import type { DatosTransferencia } from "@/types/pedidos";

export type FilaTransferencia = { etiqueta: string; valor: string };

/**
 * Filas de los datos de transferencia: solo las configuradas (una cadena vacía o de espacios cuenta como no configurada).
 * Devuelve `null` si no hay ninguna: la página muestra entonces "Te enviamos los datos de transferencia por WhatsApp".
 */
export function filasTransferencia(datos: DatosTransferencia): FilaTransferencia[] | null {
  const candidatas: Array<[string, string | null]> = [
    ["Alias", datos.alias],
    ["CBU/CVU", datos.cbu],
    ["Titular", datos.holder],
    ["Banco/billetera", datos.bank],
    ["Instrucciones", datos.instructions],
  ];
  const filas: FilaTransferencia[] = [];
  for (const [etiqueta, valor] of candidatas) {
    const limpio = valor?.trim();
    if (limpio) filas.push({ etiqueta, valor: limpio });
  }
  return filas.length > 0 ? filas : null;
}
