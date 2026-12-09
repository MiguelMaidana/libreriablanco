import "server-only";
import { createHash, randomUUID } from "node:crypto";
import forge from "node-forge";
import {
  guardarTicketArca,
  leerTicketArca,
  liberarReservaTicketArca,
  reservarTicketArca,
  type IdentidadTicketArca,
  type ReservaTicketArca,
  type TicketGuardadoArca,
} from "@/services/arca-ticket-datos";

const URL_WSAA_HOMO = "https://wsaahomo.afip.gov.ar/ws/services/LoginCms";
const DURACION_TA_MS = 10 * 60 * 60 * 1000;
const TIMEOUT_MS = 15_000;
const MARGEN_RENOVACION_MS = 10 * 60 * 1000;
const ESPERA_RESERVA_MS = 30_000;
const INTERVALO_ESPERA_MS = 250;

export type CredencialesArca = { cuit: string; certificadoPem: string; clavePrivadaPem: string };
export type TicketAccesoArca = { token: string; sign: string; venceEn: number };

type DependenciasPersistencia = {
  leer: typeof leerTicketArca;
  reservar: typeof reservarTicketArca;
  guardar: typeof guardarTicketArca;
  liberar: typeof liberarReservaTicketArca;
};

type OpcionesTicket = {
  ahora?: number;
  fetcher?: typeof fetch;
  firmador?: (tra: string) => string;
  persistencia?: DependenciasPersistencia;
  esperar?: (milisegundos: number) => Promise<void>;
  idReserva?: () => string;
};

class TicketWsaaVigente extends Error {}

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

function decodificarEntidades(texto: string): string {
  return texto.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function ticketDesdeRespuesta(xml: string): string {
  const retorno = /<(?:\w+:)?loginCmsReturn[^>]*>([\s\S]*?)<\/(?:\w+:)?loginCmsReturn>/i.exec(xml)?.[1];
  return retorno === undefined ? xml : decodificarEntidades(retorno);
}

function faultCode(xml: string): string | null {
  const value = /<(?:\w+:)?faultcode[^>]*>([^<]{1,200})<\/(?:\w+:)?faultcode>/i.exec(xml)?.[1];
  return value?.trim().split(":").at(-1) ?? null;
}

function valoresXml(respuestaXml: string): { token: string; sign: string; expirationTime: number } {
  if (/<!DOCTYPE|<!ENTITY/i.test(respuestaXml)) throw new Error("arca_wsaa_respuesta_invalida");
  const xml = ticketDesdeRespuesta(respuestaXml);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("arca_wsaa_respuesta_invalida");
  const token = /<token>([^<]+)<\/token>/i.exec(xml)?.[1];
  const sign = /<sign>([^<]+)<\/sign>/i.exec(xml)?.[1];
  const vence = /<expirationTime>([^<]+)<\/expirationTime>/i.exec(xml)?.[1];
  const expirationTime = vence ? Date.parse(vence) : NaN;
  if (!token || !sign || !Number.isFinite(expirationTime)) throw new Error("arca_wsaa_ticket_incompleto");
  return { token, sign, expirationTime };
}

function ticketValido(ticket: TicketGuardadoArca | ReservaTicketArca | null, ahora: number): ticket is TicketGuardadoArca & { token: string; sign: string; venceEn: number } {
  return typeof ticket?.token === "string" && ticket.token.length > 0
    && typeof ticket.sign === "string" && ticket.sign.length > 0
    && typeof ticket.venceEn === "number" && Number.isFinite(ticket.venceEn) && ticket.venceEn > ahora;
}

async function pedirTicket(
  credenciales: CredencialesArca,
  ahora: number,
  opciones: OpcionesTicket,
): Promise<TicketAccesoArca> {
  const tra = crearTra(ahora);
  const cms = opciones.firmador ? opciones.firmador(tra) : firmarTra(tra, credenciales.certificadoPem, credenciales.clavePrivadaPem);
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
    const cuerpo = await respuesta.text();
    if (!respuesta.ok) {
      if (faultCode(cuerpo) === "coe.alreadyAuthenticated") throw new TicketWsaaVigente();
      throw new Error("arca_wsaa_http_error");
    }
    const resultado = valoresXml(cuerpo);
    return { token: resultado.token, sign: resultado.sign, venceEn: resultado.expirationTime };
  } finally {
    clearTimeout(temporizador);
  }
}

function identidadDesdeCredenciales(credenciales: CredencialesArca): IdentidadTicketArca {
  return {
    cuit: credenciales.cuit,
    servicio: "wsfe",
    huellaCertificado: createHash("sha256").update(credenciales.certificadoPem).digest("hex"),
  };
}

async function leerVigente(identidad: IdentidadTicketArca, ahora: number, persistencia: DependenciasPersistencia): Promise<TicketAccesoArca | null> {
  const ticket = await persistencia.leer(identidad);
  return ticketValido(ticket, ahora) ? { token: ticket.token, sign: ticket.sign, venceEn: ticket.venceEn } : null;
}

async function esperarTicket(
  identidad: IdentidadTicketArca,
  ahora: number,
  persistencia: DependenciasPersistencia,
  esperar: (milisegundos: number) => Promise<void>,
): Promise<TicketAccesoArca | null> {
  const limite = Date.now() + ESPERA_RESERVA_MS;
  while (Date.now() < limite) {
    const ticket = await leerVigente(identidad, ahora, persistencia);
    if (ticket) return ticket;
    await esperar(Math.min(INTERVALO_ESPERA_MS, limite - Date.now()));
  }
  return leerVigente(identidad, ahora, persistencia);
}

export async function obtenerTicketAcceso(credenciales: CredencialesArca, opciones: OpcionesTicket = {}): Promise<TicketAccesoArca> {
  const ahora = opciones.ahora ?? Date.now();
  if (!/^\d{11}$/.test(credenciales.cuit)) throw new Error("arca_cuit_invalida");
  const identidad = identidadDesdeCredenciales(credenciales);
  const persistencia = opciones.persistencia ?? {
    leer: leerTicketArca, reservar: reservarTicketArca, guardar: guardarTicketArca, liberar: liberarReservaTicketArca,
  };
  const esperar = opciones.esperar ?? ((milisegundos: number) => new Promise<void>((resolve) => setTimeout(resolve, milisegundos)));
  const existente = await leerVigente(identidad, ahora, persistencia);
  if (existente && existente.venceEn > ahora + MARGEN_RENOVACION_MS) return existente;

  const propietario = (opciones.idReserva ?? randomUUID)();
  const reserva = await persistencia.reservar(identidad, propietario, ahora);
  if (ticketValido(reserva, ahora + MARGEN_RENOVACION_MS)) {
    return { token: reserva.token, sign: reserva.sign, venceEn: reserva.venceEn };
  }
  if (reserva.propietario !== propietario) {
    const reutilizable = ticketValido(reserva, ahora) ? { token: reserva.token, sign: reserva.sign, venceEn: reserva.venceEn } : null;
    if (reutilizable) return reutilizable;
    const esperado = await esperarTicket(identidad, ahora, persistencia, esperar);
    if (esperado) return esperado;
    throw new Error("arca_ticket_espera_agotada");
  }

  try {
    let ticket: TicketAccesoArca;
    try {
      console.info("[arca.wsaa] Solicitud de ticket iniciada");
      ticket = await pedirTicket(credenciales, ahora, opciones);
    } catch (error) {
      if (!(error instanceof TicketWsaaVigente)) throw error;
      const guardado = await leerVigente(identidad, opciones.ahora ?? Date.now(), persistencia);
      if (guardado) return guardado;
      throw new Error("ticket_arca_ya_vigente");
    }
    try {
      const guardado = await persistencia.guardar(identidad, propietario, reserva.version, ticket, ahora);
      if (!guardado) console.error("[arca.wsaa] No se pudo persistir el ticket obtenido");
    } catch {
      console.error("[arca.wsaa] Falló el guardado del ticket obtenido");
    }
    return ticket;
  } finally {
    try {
      await persistencia.liberar(identidad, propietario, reserva.version);
    } catch {
      console.error("[arca.wsaa] No se pudo liberar la reserva de renovación");
    }
  }
}
