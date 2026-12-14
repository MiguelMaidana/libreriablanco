import { MENSAJES_VALIDACION } from "@/lib/content/compra";
import type { DatosCheckout, DatosFactura } from "@/types/pedidos";
import {
  esCampoTrampaLleno,
  esObjeto,
  LARGOS_MAXIMOS,
  validarDocumento,
  validarEmail,
  validarTelefono,
  validarTexto,
  validarUuid,
} from "./campos";

export type ResultadoValidacionCheckout =
  | { ok: true; datos: DatosCheckout }
  | { ok: false; esBot: boolean; errores: Record<string, string> };

function cuitValido(numero: string): boolean {
  if (/^(\d)\1{10}$/.test(numero)) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2, 1];
  return pesos.reduce((suma, peso, i) => suma + peso * Number(numero[i]), 0) % 11 === 0;
}

/** La compra sin A ignora datos residuales. La misma validación corre en navegador y servidor. */
export function validarCheckout(entrada: unknown, cuitEmisor?: string): ResultadoValidacionCheckout {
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
    const numero = validarDocumento("CUIT", entrada.numeroDocumento);
    if (entrada.tipoDocumento !== "CUIT" || !numero.ok || !cuitValido(numero.valor)) {
      errores.numeroDocumento = "Ingresá un CUIT válido de 11 dígitos.";
    } else if (numero.valor === cuitEmisor) {
      errores.numeroDocumento = "El CUIT del comprador no puede ser el de la librería.";
    }
    const condicionFiscal = entrada.condicionFiscal;
    const razon = validarTexto(entrada.razonSocial, { etiqueta: "la razón social", maximo: LARGOS_MAXIMOS.razonSocial });
    if (!razon.ok) errores.razonSocial = razon.mensaje;
    if (condicionFiscal !== "RESPONSABLE_INSCRIPTO" && condicionFiscal !== "MONOTRIBUTISTA") {
      errores.condicionFiscal = "Elegí Responsable inscripto o Monotributista.";
    } else if (numero.ok && !errores.numeroDocumento && razon.ok) {
      factura = { tipoDocumento: "CUIT", numeroDocumento: numero.valor, condicionFiscal, razonSocial: razon.valor };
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
