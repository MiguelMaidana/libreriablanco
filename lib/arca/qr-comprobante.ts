import "server-only";
import { documentos } from "./documentos";
import QRCode from "qrcode";
import type { ComprobanteArca, TipoComprobanteArca } from "@/types/arca";

export type PayloadQrArca = {
  ver: 1;
  fecha: string;
  cuit: number;
  ptoVta: number;
  tipoCmp: number;
  nroCmp: number;
  importe: number;
  moneda: "PES";
  ctz: 1;
  tipoDocRec?: number;
  nroDocRec?: number;
  tipoCodAut: "E";
  codAut: number;
};

export type QrComprobante = { url: string; dataUrl: string; payload: PayloadQrArca };

const CODIGO_TIPO: Record<TipoComprobanteArca, number> = { A: 1, B: 6, C: 11 };
const URL_ARCA = "https://www.arca.gob.ar/fe/qr/?p=";

function enteroSeguro(valor: unknown, minimo = 0): number {
  if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < minimo) throw new Error("Dato fiscal inválido para el QR");
  return valor;
}

function parsearPayloadPersistido(factura: ComprobanteArca): Record<string, unknown> {
  const payload = factura.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("No hay datos fiscales persistidos para el QR");
  return payload;
}

/** Arma el QR v1 oficial sólo desde la proyección fiscal guardada de una factura autorizada. */
export function construirPayloadQr(factura: ComprobanteArca): PayloadQrArca {
  if (factura.estado !== "autorizado" || !factura.cae || !/^\d{14}$/.test(factura.cae) || !factura.caeVencimiento) {
    throw new Error("La factura todavía no tiene autorización fiscal completa");
  }
  const persistido = parsearPayloadPersistido(factura);
  const fecha = persistido.date;
  const cuit = persistido.issuerCuit;
  const ptoVta = persistido.pointOfSale;
  const tipo = persistido.voucherType;
  const nroCmp = persistido.voucherNumber;
  const importe = persistido.total;
  const docTipo = persistido.documentType;
  const docNumero = persistido.documentNumber;
  if (typeof fecha !== "string" || !/^\d{8}$/.test(fecha)) throw new Error("La fecha fiscal guardada no es válida");
  if (typeof cuit !== "string" || !/^\d{11}$/.test(cuit)) throw new Error("El CUIT del emisor guardado no es válido");
  if (tipo !== factura.tipo) throw new Error("El tipo fiscal guardado no coincide con la factura");
  if (nroCmp !== factura.numero || ptoVta !== factura.puntoVenta) throw new Error("La numeración fiscal guardada no coincide con la factura");
  if (typeof importe !== "number" || !Number.isFinite(importe) || importe < 0 || Math.round(importe * 100) !== factura.totalCentavos) throw new Error("El importe fiscal guardado no coincide con la factura");
  if (typeof docTipo !== "number" || !documentos.has(docTipo)) throw new Error("El tipo de documento fiscal guardado no es válido");
  if (typeof docNumero !== "string" || !/^\d{1,11}$/.test(docNumero)) throw new Error("El documento fiscal guardado no es válido");
  const payload: PayloadQrArca = {
    ver: 1,
    fecha: `${fecha.slice(0, 4)}-${fecha.slice(4, 6)}-${fecha.slice(6, 8)}`,
    cuit: Number(cuit),
    ptoVta: enteroSeguro(ptoVta, 1),
    tipoCmp: CODIGO_TIPO[factura.tipo],
    nroCmp: enteroSeguro(nroCmp, 1),
    importe: Number(importe.toFixed(2)),
    moneda: "PES",
    ctz: 1,
    tipoCodAut: "E",
    codAut: enteroSeguro(Number(factura.cae), 1),
  };
  if (docTipo !== 99 && docNumero !== "0") {
    payload.tipoDocRec = enteroSeguro(docTipo, 1);
    payload.nroDocRec = enteroSeguro(Number(docNumero), 1);
  }
  return payload;
}

export function validarUrlQr(url: string, esperado: PayloadQrArca): boolean {
  if (!url.startsWith(URL_ARCA)) return false;
  try {
    const json = Buffer.from(url.slice(URL_ARCA.length), "base64").toString("utf8");
    return JSON.stringify(JSON.parse(json)) === JSON.stringify(esperado);
  } catch {
    return false;
  }
}

/** Genera localmente imagen y URL, verifica el contenido antes de habilitar la representación imprimible. */
export async function generarQrComprobante(factura: ComprobanteArca): Promise<QrComprobante> {
  const payload = construirPayloadQr(factura);
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
  const url = `${URL_ARCA}${encoded}`;
  if (!validarUrlQr(url, payload)) throw new Error("No se pudo validar el QR fiscal");
  const dataUrl = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 2, width: 280 });
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) throw new Error("No se pudo generar la imagen del QR");
  return { url, dataUrl, payload };
}
