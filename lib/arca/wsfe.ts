import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { AlicuotaIvaArca, DetalleFiscalArca, PedidoFacturacionArca, RespuestaWsfeArca, TipoComprobanteArca } from "@/types/arca";
import { condicionIvaReceptorId } from "@/lib/arca/comprobante";
import type { TicketAccesoArca } from "./wsaa";

const URL_WSFE_HOMO = "https://wswhomo.afip.gov.ar/wsfev1/service.asmx";
const NS_WSFE = "http://ar.gov.afip.dif.FEV1/";
const TIMEOUT_MS = 15_000;
const parser = new XMLParser({ removeNSPrefix: true, ignoreAttributes: true, parseTagValue: false, trimValues: true, processEntities: false });

export type TotalesComprobante = {
  netoCentavos: number;
  ivaCentavos: number;
  exentoCentavos: number;
  totalCentavos: number;
  iva: { id: number; baseCentavos: number; importeCentavos: number }[];
};

export type SolicitudCae = {
  pedido: PedidoFacturacionArca;
  tipo: TipoComprobanteArca;
  puntoVenta: number;
  numero: number;
  detalles: readonly DetalleFiscalArca[];
  totales: TotalesComprobante;
  fechaEmision?: string;
};

function centavosMoneda(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

function escapeXml(valor: string): string {
  return valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function fechaArca(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()).replaceAll("-", "");
}

function tipoNumerico(tipo: TipoComprobanteArca): number {
  return tipo === "A" ? 1 : tipo === "B" ? 6 : 11;
}

function nodoAlicuotas(iva: TotalesComprobante["iva"]): string {
  if (!iva.length) return "";
  return `<ar:Iva>${iva.map((item) => `<ar:AlicIva><ar:Id>${item.id}</ar:Id><ar:BaseImp>${centavosMoneda(item.baseCentavos)}</ar:BaseImp><ar:Importe>${centavosMoneda(item.importeCentavos)}</ar:Importe></ar:AlicIva>`).join("")}</ar:Iva>`;
}

export function armarSolicitudCaeXml(ticket: TicketAccesoArca, emisorCuit: string, solicitud: SolicitudCae): string {
  const { pedido, tipo, puntoVenta, numero, totales } = solicitud;
  const condicionIvaId = condicionIvaReceptorId(pedido.condicionFiscal);
  const documentoTipo = pedido.tipoDocumento === "CUIT" ? 80 : pedido.tipoDocumento === "DNI" ? 96 : 99;
  const documentoNumero = pedido.numeroDocumento ?? "0";
  const campos = tipo === "C"
    ? { neto: totales.totalCentavos, iva: 0, exento: 0, ivaDetalle: [] }
    : { neto: totales.netoCentavos, iva: totales.ivaCentavos, exento: totales.exentoCentavos, ivaDetalle: totales.iva };
  const detalle = `<ar:FECAEDetRequest><ar:Concepto>1</ar:Concepto><ar:DocTipo>${documentoTipo}</ar:DocTipo><ar:DocNro>${escapeXml(documentoNumero)}</ar:DocNro><ar:CbteDesde>${numero}</ar:CbteDesde><ar:CbteHasta>${numero}</ar:CbteHasta><ar:CbteFch>${solicitud.fechaEmision ?? fechaArca()}</ar:CbteFch><ar:ImpTotal>${centavosMoneda(totales.totalCentavos)}</ar:ImpTotal><ar:ImpTotConc>0.00</ar:ImpTotConc><ar:ImpNeto>${centavosMoneda(campos.neto)}</ar:ImpNeto><ar:ImpOpEx>${centavosMoneda(campos.exento)}</ar:ImpOpEx><ar:ImpIVA>${centavosMoneda(campos.iva)}</ar:ImpIVA><ar:ImpTrib>0.00</ar:ImpTrib><ar:MonId>PES</ar:MonId><ar:MonCotiz>1.000000</ar:MonCotiz><ar:CondicionIVAReceptorId>${condicionIvaId}</ar:CondicionIVAReceptorId>${nodoAlicuotas(campos.ivaDetalle)}</ar:FECAEDetRequest>`;
  return `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="${NS_WSFE}"><soap:Header/><soap:Body><ar:FECAESolicitar><ar:Auth><ar:Token>${escapeXml(ticket.token)}</ar:Token><ar:Sign>${escapeXml(ticket.sign)}</ar:Sign><ar:Cuit>${escapeXml(emisorCuit)}</ar:Cuit></ar:Auth><ar:FeCAEReq><ar:FeCabReq><ar:CantReg>1</ar:CantReg><ar:PtoVta>${puntoVenta}</ar:PtoVta><ar:CbteTipo>${tipoNumerico(tipo)}</ar:CbteTipo></ar:FeCabReq><ar:FeDetReq>${detalle}</ar:FeDetReq></ar:FeCAEReq></ar:FECAESolicitar></soap:Body></soap:Envelope>`;
}

function encontrar(valor: unknown, propiedadXml: string): unknown {
  if (!valor || typeof valor !== "object") return undefined;
  const registro = valor as Record<string, unknown>;
  if (propiedadXml in registro) return registro[propiedadXml];
  for (const hijo of Object.values(registro)) {
    const encontrado = encontrar(hijo, propiedadXml);
    if (encontrado !== undefined) return encontrado;
  }
  return undefined;
}

function texto(valor: unknown): string | null {
  if (typeof valor === "string" || typeof valor === "number") return String(valor);
  return null;
}

type MensajeWsfe = { codigo: string | null; mensaje: string };

function listaMensajes(xml: unknown, propiedadXml: string): MensajeWsfe[] {
  const nodo = encontrar(xml, propiedadXml);
  if (!nodo || typeof nodo !== "object") return [];
  const nombreElemento = propiedadXml === "Errors" ? "Err" : "Obs";
  const elementos = (nodo as Record<string, unknown>)[nombreElemento];
  const lista = Array.isArray(elementos) ? elementos : elementos ? [elementos] : [];
  return lista.map((elemento) => ({
    codigo: texto(encontrar(elemento, "Code")),
    mensaje: texto(encontrar(elemento, "Msg")) ?? "",
  })).filter((mensaje) => mensaje.mensaje.length > 0);
}

async function soapRequest(accion: string, envelope: string, fetcher: typeof fetch): Promise<unknown> {
  if (envelope.length > 250_000 || /<!DOCTYPE|<!ENTITY/i.test(envelope)) throw new Error("La solicitud SOAP no es válida");
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIMEOUT_MS);
  try {
    const respuesta = await fetcher(URL_WSFE_HOMO, {
      method: "POST",
      headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: `${NS_WSFE}${accion}` },
      body: envelope,
      signal: controlador.signal,
      cache: "no-store",
    });
    const xml = await respuesta.text();
    if (!respuesta.ok) throw new Error(`WSFEv1 respondió HTTP ${respuesta.status}`);
    if (xml.length > 1_000_000 || /<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) {
      throw new Error("WSFEv1 devolvió XML inválido");
    }
    return parser.parse(xml);
  } finally {
    clearTimeout(temporizador);
  }
}

function autenticacion(ticket: TicketAccesoArca, cuit: string) {
  return `<ar:Auth><ar:Token>${escapeXml(ticket.token)}</ar:Token><ar:Sign>${escapeXml(ticket.sign)}</ar:Sign><ar:Cuit>${escapeXml(cuit)}</ar:Cuit></ar:Auth>`;
}

export async function obtenerUltimoAutorizado(
  ticket: TicketAccesoArca,
  cuit: string,
  puntoVenta: number,
  tipo: TipoComprobanteArca,
  fetcher: typeof fetch = fetch,
): Promise<number> {
  const envelope = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="${NS_WSFE}"><soap:Body><ar:FECompUltimoAutorizado>${autenticacion(ticket, cuit)}<ar:PtoVta>${puntoVenta}</ar:PtoVta><ar:CbteTipo>${tipoNumerico(tipo)}</ar:CbteTipo></ar:FECompUltimoAutorizado></soap:Body></soap:Envelope>`;
  const xml = await soapRequest("FECompUltimoAutorizado", envelope, fetcher);
  const numero = Number(texto(encontrar(xml, "CbteNro")));
  if (!Number.isSafeInteger(numero) || numero < 0) throw new Error("WSFEv1 devolvió una numeración inválida");
  return numero;
}

export type CondicionIvaReceptorWsfe = { id: number; descripcion: string; clase: string };

export async function consultarCondicionesIvaReceptor(
  ticket: TicketAccesoArca,
  cuit: string,
  fetcher: typeof fetch = fetch,
): Promise<CondicionIvaReceptorWsfe[]> {
  const envelope = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="${NS_WSFE}"><soap:Body><ar:FEParamGetCondicionIvaReceptor>${autenticacion(ticket, cuit)}</ar:FEParamGetCondicionIvaReceptor></soap:Body></soap:Envelope>`;
  const xml = await soapRequest("FEParamGetCondicionIvaReceptor", envelope, fetcher);
  const result = encontrar(xml, "ResultGet");
  const nodo = result && typeof result === "object"
    ? (result as Record<string, unknown>).CondicionIvaReceptor
    : undefined;
  const filas = Array.isArray(nodo) ? nodo : nodo ? [nodo] : [];
  if (filas.length === 0) throw new Error("arca_condiciones_iva_receptor_ausentes");
  return filas.map((fila) => {
    const idTexto = texto(encontrar(fila, "Id"));
    const id = idTexto === null ? NaN : Number(idTexto);
    const descripcion = texto(encontrar(fila, "Desc"));
    const clase = texto(encontrar(fila, "Cmp_Clase"));
    if (idTexto === null || !idTexto.trim() || !Number.isSafeInteger(id) || !descripcion?.trim() || !clase?.trim()) {
      throw new Error("arca_condiciones_iva_receptor_invalidas");
    }
    return { id, descripcion, clase };
  });
}

export async function solicitarCae(
  ticket: TicketAccesoArca,
  cuit: string,
  solicitud: SolicitudCae,
  fetcher: typeof fetch = fetch,
): Promise<RespuestaWsfeArca> {
  const xml = await soapRequest("FECAESolicitar", armarSolicitudCaeXml(ticket, cuit, solicitud), fetcher);
  const resultado = texto(encontrar(xml, "Resultado"));
  const cae = texto(encontrar(xml, "CAE"));
  const vencimiento = texto(encontrar(xml, "CAEFchVto"));
  if (resultado !== "A" && resultado !== "R") throw new Error("arca_resultado_inconcluso");
  if (resultado === "R" && cae) throw new Error("arca_resultado_contradictorio");
  return {
    resultado,
    cae: resultado === "A" ? cae : null,
    vencimiento: resultado === "A" ? vencimiento : null,
    errores: listaMensajes(xml, "Errors"),
    observaciones: listaMensajes(xml, "Observaciones"),
  };
}

export async function consultarComprobante(
  ticket: TicketAccesoArca,
  cuit: string,
  puntoVenta: number,
  tipo: TipoComprobanteArca,
  numero: number,
  fetcher: typeof fetch = fetch,
) {
  const envelope = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="${NS_WSFE}"><soap:Body><ar:FECompConsultar>${autenticacion(ticket, cuit)}<ar:FeCompConsReq><ar:CbteTipo>${tipoNumerico(tipo)}</ar:CbteTipo><ar:CbteNro>${numero}</ar:CbteNro><ar:PtoVta>${puntoVenta}</ar:PtoVta></ar:FeCompConsReq></ar:FECompConsultar></soap:Body></soap:Envelope>`;
  return soapRequest("FECompConsultar", envelope, fetcher);
}

export function interpretarConsultaComprobante(xml: unknown):
  | { tipo: "autorizado"; datos: NonNullable<import("@/types/arca").ConsultaWsfeArca["comprobante"]> }
  | { tipo: "ausente" }
  | { tipo: "inconcluso" } {
  const result = encontrar(xml, "ResultGet");
  if (result && typeof result === "object") {
    const fecha = texto(encontrar(result, "CbteFch"));
    const cae = texto(encontrar(result, "CodAutorizacion")) ?? texto(encontrar(result, "CAE"));
    const vencimiento = texto(encontrar(result, "FchVto")) ?? texto(encontrar(result, "CAEFchVto"));
    const tipo = Number(texto(encontrar(result, "CbteTipo")));
    const puntoVenta = Number(texto(encontrar(result, "PtoVta")));
    const numero = Number(texto(encontrar(result, "CbteNro")));
    if (!fecha || !cae || !vencimiento || ![1, 6, 11].includes(tipo) || !Number.isSafeInteger(puntoVenta) || !Number.isSafeInteger(numero)) {
      return { tipo: "inconcluso" };
    }
    const camposImporte = ["ImpTotal", "ImpNeto", "ImpOpEx", "ImpIVA"].map((campo) => texto(encontrar(result, campo)));
    const campoTipoDocumento = texto(encontrar(result, "DocTipo"));
    const documentoNumero = texto(encontrar(result, "DocNro"));
    if (camposImporte.some((campo) => campo === null) || !campoTipoDocumento || !documentoNumero) {
      return { tipo: "inconcluso" };
    }
    const [total, neto, exento, iva] = camposImporte.map((campo) => Number(campo));
    const totalCentavos = Math.round(total * 100);
    const netoCentavos = Math.round(neto * 100);
    const exentoCentavos = Math.round(exento * 100);
    const ivaCentavos = Math.round(iva * 100);
    const documentoTipo = Number(campoTipoDocumento);
    if (![totalCentavos, netoCentavos, exentoCentavos, ivaCentavos, documentoTipo].every(Number.isSafeInteger)) return { tipo: "inconcluso" };
    const nodoIva = encontrar(result, "Iva");
    const alicuotasIva = nodoIva && typeof nodoIva === "object" ? (nodoIva as Record<string, unknown>).AlicIva : undefined;
    const filasIva = Array.isArray(alicuotasIva) ? alicuotasIva : alicuotasIva ? [alicuotasIva] : [];
    if (tipo !== 11 && netoCentavos > 0 && filasIva.length === 0) return { tipo: "inconcluso" };
    const ivaPorAlicuota: { id: number; baseCentavos: number; importeCentavos: number }[] = [];
    for (const fila of filasIva) {
      const id = Number(texto(encontrar(fila, "Id")));
      const base = texto(encontrar(fila, "BaseImp"));
      const importe = texto(encontrar(fila, "Importe"));
      if (!Number.isSafeInteger(id) || base === null || importe === null) return { tipo: "inconcluso" };
      ivaPorAlicuota.push({ id, baseCentavos: Math.round(Number(base) * 100), importeCentavos: Math.round(Number(importe) * 100) });
    }
    return {
      tipo: "autorizado",
      datos: { tipo, puntoVenta, numero, fecha, documentoTipo, documentoNumero, totalCentavos, netoCentavos, exentoCentavos, ivaCentavos, ivaPorAlicuota, cae, vencimiento },
    };
  }
  const errores = encontrar(xml, "Err");
  const lista = Array.isArray(errores) ? errores : errores ? [errores] : [];
  if (lista.some((error) => texto(encontrar(error, "Code")) === "602")) return { tipo: "ausente" };
  return { tipo: "inconcluso" };
}

export function arcaIvaId(alicuota: AlicuotaIvaArca): number {
  return alicuota === 21 ? 5 : alicuota === 10.5 ? 4 : 3;
}
