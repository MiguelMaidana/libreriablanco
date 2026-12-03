import { CONDICIONES_FISCALES, MENSAJES_VALIDACION, TIPOS_DOCUMENTO } from "@/lib/content/compra";
import type { CondicionFiscal, DatosCheckout, DatosFactura, TipoDocumento } from "@/types/pedidos";
import {
  esCampoTrampaLleno,
  esObjeto,
  LARGOS_MAXIMOS,
  validarDocumento,
  validarEmail,
  validarTelefono,
  validarTexto,
  validarTextoOpcional,
  validarUuid,
} from "./campos";

export type ResultadoValidacionCheckout =
  | { ok: true; datos: DatosCheckout }
  | { ok: false; esBot: boolean; errores: Record<string, string> };

function esTipoDocumento(valor: unknown): valor is TipoDocumento {
  return typeof valor === "string" && (TIPOS_DOCUMENTO as string[]).includes(valor);
}

function esCondicionFiscal(valor: unknown): valor is CondicionFiscal {
  return typeof valor === "string" && (CONDICIONES_FISCALES as string[]).includes(valor);
}

/**
 * Valida los datos del checkout. Mismo esquema en el navegador (UX) y en el servidor (seguridad).
 * - `claveSolicitud` (uuid válido) es obligatoria: es la clave de idempotencia del pedido.
 * - Con `facturaAbierta = true`, tipo y número de documento son obligatorios; condición fiscal y razón social son
 *   opcionales. Con `facturaAbierta = false` los datos fiscales se ignoran.
 * - No hay dirección: la única modalidad es retiro en el local.
 * Nunca lanza.
 */
export function validarCheckout(entrada: unknown): ResultadoValidacionCheckout {
  if (!esObjeto(entrada)) {
    return { ok: false, esBot: false, errores: { general: MENSAJES_VALIDACION.formularioInvalido } };
  }
  if (esCampoTrampaLleno(entrada)) return { ok: false, esBot: true, errores: {} };

  const errores: Record<string, string> = {};

  const nombre = validarTexto(entrada.nombre, { etiqueta: "tu nombre", maximo: LARGOS_MAXIMOS.nombre });
  if (!nombre.ok) errores.nombre = nombre.mensaje;
  const apellido = validarTexto(entrada.apellido, { etiqueta: "tu apellido", maximo: LARGOS_MAXIMOS.apellido });
  if (!apellido.ok) errores.apellido = apellido.mensaje;
  const email = validarEmail(entrada.email);
  if (!email.ok) errores.email = email.mensaje;
  const telefono = validarTelefono(entrada.telefono);
  if (!telefono.ok) errores.telefono = telefono.mensaje;
  const clave = validarUuid(entrada.claveSolicitud);
  if (!clave.ok) errores.claveSolicitud = clave.mensaje;

  let factura: DatosFactura | null = null;
  if (entrada.facturaAbierta === true) {
    const tipo = entrada.tipoDocumento;
    if (!esTipoDocumento(tipo)) {
      errores.tipoDocumento = MENSAJES_VALIDACION.tipoDocumento;
    } else {
      const numero = validarDocumento(tipo, entrada.numeroDocumento);
      if (!numero.ok) errores.numeroDocumento = numero.mensaje;

      let condicionFiscal: CondicionFiscal | null = null;
      const crudaCondicion = entrada.condicionFiscal;
      if (crudaCondicion !== undefined && crudaCondicion !== null && crudaCondicion !== "") {
        if (esCondicionFiscal(crudaCondicion)) condicionFiscal = crudaCondicion;
        else errores.condicionFiscal = MENSAJES_VALIDACION.condicionFiscal;
      }
      const razon = validarTextoOpcional(entrada.razonSocial, LARGOS_MAXIMOS.razonSocial);
      if (!razon.ok) errores.razonSocial = razon.mensaje;

      if (numero.ok && razon.ok && !errores.condicionFiscal) {
        factura = { tipoDocumento: tipo, numeroDocumento: numero.valor, condicionFiscal, razonSocial: razon.valor };
      }
    }
  }

  if (Object.keys(errores).length > 0 || !nombre.ok || !apellido.ok || !email.ok || !telefono.ok || !clave.ok) {
    return { ok: false, esBot: false, errores };
  }

  return {
    ok: true,
    datos: {
      nombre: nombre.valor,
      apellido: apellido.valor,
      email: email.valor,
      telefono: telefono.valor,
      claveSolicitud: clave.valor,
      factura,
    },
  };
}
