import forge from "node-forge";

const URL_WSAA_HOMO = "https://wsaahomo.afip.gov.ar/ws/services/LoginCms";
const DURACION_TA_MS = 10 * 60 * 60 * 1000;
const TIMEOUT_MS = 15_000;

export type CredencialesArca = { cuit: string; certificadoPem: string; clavePrivadaPem: string };
export type TicketAccesoArca = { token: string; sign: string; venceEn: number };

let ticketCache: TicketAccesoArca | null = null;

function xmlSeguro(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function crearTra(ahora: number): string {
  const fecha = (valor: number) => new Date(valor).toISOString().replace(/\.\d{3}Z$/, "Z");
  return `<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header><uniqueId>${Math.floor(ahora / 1000)}</uniqueId><generationTime>${fecha(ahora - 5 * 60_000)}</generationTime><expirationTime>${fecha(ahora + DURACION_TA_MS)}</expirationTime></header><service>wsfe</service></loginTicketRequest>`;
}

function firmarTra(tra: string, certificadoPem: string, clavePrivadaPem: string): string {
  const certificate = forge.pki.certificateFromPem(certificadoPem);
  const key = forge.pki.privateKeyFromPem(clavePrivadaPem);
  const signed = forge.pkcs7.createSignedData();
  signed.content = forge.util.createBuffer(tra, "utf8");
  signed.addCertificate(certificate);
  signed.addSigner({
    key,
    certificate,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime },
    ],
  });
  signed.sign({ detached: false });
  return forge.util.encode64(forge.asn1.toDer(signed.toAsn1()).getBytes());
}

function valoresXml(xml: string): { token: string; sign: string; expirationTime: number } {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("ARCA devolvió XML no permitido");
  const token = /<token>([^<]+)<\/token>/i.exec(xml)?.[1];
  const sign = /<sign>([^<]+)<\/sign>/i.exec(xml)?.[1];
  const vence = /<expirationTime>([^<]+)<\/expirationTime>/i.exec(xml)?.[1];
  const expirationTime = vence ? Date.parse(vence) : NaN;
  if (!token || !sign || !Number.isFinite(expirationTime)) throw new Error("ARCA devolvió un ticket incompleto");
  return { token, sign, expirationTime };
}

export async function obtenerTicketAcceso(
  credenciales: CredencialesArca,
  opciones: { ahora?: number; fetcher?: typeof fetch; firmador?: (tra: string) => string } = {},
): Promise<TicketAccesoArca> {
  const ahora = opciones.ahora ?? Date.now();
  if (ticketCache && ticketCache.venceEn > ahora + 60_000) return ticketCache;
  if (!/^\d{11}$/.test(credenciales.cuit)) throw new Error("La CUIT del emisor no tiene un formato válido");
  const tra = crearTra(ahora);
  const cms = opciones.firmador
    ? opciones.firmador(tra)
    : firmarTra(tra, credenciales.certificadoPem, credenciales.clavePrivadaPem);
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIMEOUT_MS);
  try {
    const respuesta = await (opciones.fetcher ?? fetch)(URL_WSAA_HOMO, {
      method: "POST",
      headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: "loginCms" },
      body: `<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><loginCms xmlns="http://wsaa.view.sua.dvadac.desein.afip.gov"><arg0>${xmlSeguro(cms)}</arg0></loginCms></soap:Body></soap:Envelope>`,
      signal: controlador.signal,
      cache: "no-store",
    });
    if (!respuesta.ok) throw new Error(`WSAA respondió HTTP ${respuesta.status}`);
    const resultado = valoresXml(await respuesta.text());
    ticketCache = { token: resultado.token, sign: resultado.sign, venceEn: resultado.expirationTime };
    return ticketCache;
  } finally {
    clearTimeout(temporizador);
  }
}

export function limpiarTicketAccesoParaTests(): void {
  ticketCache = null;
}
