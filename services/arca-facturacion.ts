import { motivoRechazo } from "@/lib/arca/rechazo";
import "server-only";
import { exigirPermiso } from "@/lib/auth/sesion";
import { adaptarDetalleSegunTipo, armarDetalleFiscal, construirTotalesWsfe, coincideComprobanteConsultado, condicionIvaReceptorId, seleccionarTipoComprobante, validarPedidoFacturable } from "@/lib/arca/comprobante";
import { consultarComprobante, fechaArca, interpretarConsultaComprobante, obtenerUltimoAutorizado, solicitarCae } from "@/lib/arca/wsfe";
import { obtenerTicketAcceso } from "@/lib/arca/wsaa";
import { requireEnv } from "@/lib/supabase/env";
import type {
  ActorFacturacionArca,
  AlicuotaIvaArca,
  ComprobanteArca,
  EntradaVistaPreviaArca,
  EmisorArca,
  PedidoFacturacionArca,
  RespuestaArca,
  TipoComprobanteArca,
} from "@/types/arca";
import { actualizarIntentoEnBase, leerFacturaEnBase, leerPedidoParaFactura, reservarFacturaEnBase } from "./arca-datos";

type DatosPayload = {
  issuerCuit: string; pointOfSale: number; voucherType: TipoComprobanteArca; voucherNumber: number;
  documentType: number; documentNumber: string; totalCentavos: number; netoCentavos: number;
  ivaCentavos: number; exentoCentavos: number; date: string;
};
type RequiereConfirmacionFiscal = { requiereNuevaConfirmacion: true; estado: ComprobanteArca["estado"] | null };
class EmisorArcaSinConfiguracion extends Error {}
class DatosPedidoFacturacionInvalidos extends Error {}

type DatosFacturaCalculados = {
  tipo: TipoComprobanteArca;
  detalleComprobante: ReturnType<typeof adaptarDetalleSegunTipo>;
  totales: ReturnType<typeof construirTotalesWsfe>;
};

function monto(centavos: number): number {
  return Number((centavos / 100).toFixed(2));
}

function fechaSql(fechaArca: string): string {
  return `${fechaArca.slice(0, 4)}-${fechaArca.slice(4, 6)}-${fechaArca.slice(6, 8)}`;
}

function emisorDesdeEntorno(): EmisorArca {
  if (!process.env.ARCA_CUIT || !process.env.ARCA_PUNTO_VENTA) throw new EmisorArcaSinConfiguracion();
  const condicion = process.env.ARCA_EMISOR_CONDICION ?? "RESPONSABLE_INSCRIPTO";
  if (condicion !== "RESPONSABLE_INSCRIPTO" && condicion !== "MONOTRIBUTISTA") throw new Error("ARCA_EMISOR_CONDICION no es válida");
  const puntoVenta = Number(requireEnv("ARCA_PUNTO_VENTA", process.env.ARCA_PUNTO_VENTA));
  if (!Number.isSafeInteger(puntoVenta) || puntoVenta < 1 || puntoVenta > 99999) throw new Error("ARCA_PUNTO_VENTA no es válido");
  const cuit = requireEnv("ARCA_CUIT", process.env.ARCA_CUIT);
  if (!/^\d{11}$/.test(cuit)) throw new Error("ARCA_CUIT no tiene un formato válido");
  return { cuit, condicion, puntoVenta };
}

function calcularDatosFactura(pedido: PedidoFacturacionArca, entrada: EntradaVistaPreviaArca, emisor: EmisorArca): DatosFacturaCalculados {
  condicionIvaReceptorId(pedido.condicionFiscal);
  let condicion: ReturnType<typeof normalizarReceptor>["condicion"];
  try {
    if (pedido.resueltoManualmente) throw new DatosPedidoFacturacionInvalidos();
    validarPedidoFacturable(pedido);
    if (pedido.estadoPedido !== "CONFIRMED" && pedido.estadoPedido !== "COMPLETED") throw new Error("Pedido no facturable");
    condicion = normalizarReceptor(pedido).condicion;
  } catch {
    throw new DatosPedidoFacturacionInvalidos();
  }
  let tipo: TipoComprobanteArca;
  try {
    tipo = seleccionarTipoComprobante(emisor, condicion);
  } catch {
    throw new DatosPedidoFacturacionInvalidos();
  }
  const ajustes = new Map<string, AlicuotaIvaArca>();
  for (const ajuste of entrada.alicuotas) {
    if (ajustes.has(ajuste.orderItemId)) throw new Error("Ajustes fiscales inválidos");
    ajustes.set(ajuste.orderItemId, ajuste.alicuota);
  }
  if ([...ajustes.keys()].some((id) => !pedido.items.some((item) => item.id === id))) throw new Error("Ajustes fiscales inválidos");
  try {
    const detalles = armarDetalleFiscal(pedido.items, ajustes);
    const detalleComprobante = adaptarDetalleSegunTipo(detalles, tipo);
    const totales = construirTotalesWsfe(detalleComprobante, tipo);
    return { tipo, detalleComprobante, totales };
  } catch {
    throw new DatosPedidoFacturacionInvalidos();
  }
}

function codigoErrorEmisor(error: unknown): "sin_configuracion" | "error" {
  return error instanceof EmisorArcaSinConfiguracion ? "sin_configuracion" : "error";
}

function normalizarReceptor(pedido: PedidoFacturacionArca) {
  const condicion = pedido.condicionFiscal ?? "CONSUMIDOR_FINAL";
  const conCuit = condicion === "RESPONSABLE_INSCRIPTO" || condicion === "MONOTRIBUTISTA";
  if (conCuit && (pedido.tipoDocumento !== "CUIT" || !pedido.numeroDocumento || !/^\d{11}$/.test(pedido.numeroDocumento))) {
    throw new Error("Faltan los datos fiscales obligatorios para emitir a este receptor");
  }
  if (condicion !== "CONSUMIDOR_FINAL" && !pedido.numeroDocumento) throw new Error("Faltan los datos fiscales obligatorios para emitir la factura");
  return { condicion, tipoDocumento: pedido.tipoDocumento, numeroDocumento: pedido.numeroDocumento ?? "0" };
}

function construirPayload(
  pedido: PedidoFacturacionArca,
  emisor: EmisorArca,
  tipo: TipoComprobanteArca,
  detalles: ReturnType<typeof armarDetalleFiscal>,
  totales: ReturnType<typeof construirTotalesWsfe>,
  numero: number,
): Record<string, unknown> & DatosPayload {
  const receptor = normalizarReceptor(pedido);
  const documentoTipo = receptor.tipoDocumento === "CUIT" ? 80 : receptor.tipoDocumento === "DNI" ? 96 : 99;
  return {
    issuerCuit: emisor.cuit,
    issuerCondition: emisor.condicion,
    pointOfSale: emisor.puntoVenta,
    voucherType: tipo,
    voucherNumber: numero,
    documentType: documentoTipo,
    documentNumber: receptor.numeroDocumento,
    condition: receptor.condicion,
    businessName: pedido.razonSocial,
    date: fechaArca(),
    totalCentavos: totales.totalCentavos,
    netoCentavos: tipo === "C" ? totales.totalCentavos : totales.netoCentavos,
    ivaCentavos: tipo === "C" ? 0 : totales.ivaCentavos,
    exentoCentavos: tipo === "C" ? 0 : totales.exentoCentavos,
    total: monto(totales.totalCentavos),
    items: detalles.map((detalle) => ({
      order_item_id: detalle.orderItemId,
      description: detalle.descripcion,
      quantity: detalle.cantidad,
      original_vat_rate: detalle.alicuotaOriginal,
      applied_vat_rate: detalle.alicuotaAplicada,
      subtotal: monto(detalle.subtotalCentavos),
      taxable_base: monto(detalle.netoCentavos),
      vat_amount: monto(detalle.ivaCentavos),
      exempt_amount: monto(detalle.exentoCentavos),
    })),
  };
}

// Solo el mensaje (sin stack ni datos del pedido); los mensajes de WSAA/WSFE no incluyen credenciales.
function motivoError(error: unknown): string {
  const mensaje = error instanceof Error ? error.message : "";
  return /^[a-z0-9_]{1,80}$/.test(mensaje) ? mensaje : "error_controlado";
}

function mensajeWsfeParaLog(mensaje: string, valoresSensibles: readonly (string | null)[]): string {
  const sinCredencialesLiterales = valoresSensibles.reduce<string>(
    (resultado, valor) => valor ? resultado.replaceAll(valor, "[redactado]") : resultado,
    mensaje,
  );
  return sinCredencialesLiterales.replace(/(?<!\d)\d(?:[\s\p{P}]*\d){6,}(?![\s\p{P}]*\d)/gu, "[redactado]");
}

function esTicketArcaVigente(error: unknown): boolean {
  return error instanceof Error && error.message === "ticket_arca_ya_vigente";
}

async function obtenerCredenciales() {
  return {
    cuit: requireEnv("ARCA_CUIT", process.env.ARCA_CUIT),
    certificadoPem: requireEnv("ARCA_CERTIFICATE_PEM", process.env.ARCA_CERTIFICATE_PEM),
    clavePrivadaPem: requireEnv("ARCA_PRIVATE_KEY_PEM", process.env.ARCA_PRIVATE_KEY_PEM),
  };
}

async function obtenerActor(accion: "VIEW" | "CREATE"): Promise<ActorFacturacionArca | null> {
  const contexto = await exigirPermiso("INVOICES", accion);
  if (!contexto) return null;
  return { id: contexto.perfil.id, permisos: contexto.permisos, esSuperadmin: contexto.esSuperadmin };
}

export async function prepararFactura(entrada: EntradaVistaPreviaArca): Promise<RespuestaArca<{
  tipo: TipoComprobanteArca; totalCentavos: number; netoCentavos: number; ivaCentavos: number; exentoCentavos: number;
  detalles: ReturnType<typeof armarDetalleFiscal>;
}>> {
  const actor = await obtenerActor("VIEW");
  if (!actor) return { ok: false, codigo: "sin_permiso" };
  return prepararFacturaConActor(entrada, actor);
}

export async function prepararFacturaConActor(entrada: EntradaVistaPreviaArca, actor: ActorFacturacionArca) {
  if (!actor.esSuperadmin && !actor.permisos.has("INVOICES:VIEW")) return { ok: false as const, codigo: "sin_permiso" as const };
  const pedido = await leerPedidoParaFactura(entrada.orderId);
  if (!pedido) return { ok: false as const, codigo: "no_encontrado" as const };
  let emisor: EmisorArca;
  try {
    emisor = emisorDesdeEntorno();
  } catch (error) {
    return { ok: false as const, codigo: codigoErrorEmisor(error) };
  }
  try {
    const { tipo, detalleComprobante, totales } = calcularDatosFactura(pedido, entrada, emisor);
    return { ok: true as const, data: { tipo, totalCentavos: totales.totalCentavos, netoCentavos: totales.netoCentavos, ivaCentavos: totales.ivaCentavos, exentoCentavos: totales.exentoCentavos, detalles: detalleComprobante } };
  } catch (error) {
    if (error instanceof DatosPedidoFacturacionInvalidos) return { ok: false as const, codigo: "invalido" as const };
    return { ok: false as const, codigo: "error" as const };
  }
}

export async function emitirFactura(
  entrada: EntradaVistaPreviaArca & { reintentoTrasAusencia?: boolean },
): Promise<RespuestaArca<ComprobanteArca | RequiereConfirmacionFiscal>> {
  const actor = await obtenerActor("CREATE");
  if (!actor) return { ok: false, codigo: "sin_permiso" };
  return emitirFacturaConActor(entrada, actor);
}

export async function emitirFacturaConActor(
  entrada: EntradaVistaPreviaArca & { reintentoTrasAusencia?: boolean }, actor: ActorFacturacionArca,
): Promise<RespuestaArca<ComprobanteArca | RequiereConfirmacionFiscal>> {
  if (!actor.esSuperadmin && !actor.permisos.has("INVOICES:CREATE")) return { ok: false, codigo: "sin_permiso" };
  const pedido = await leerPedidoParaFactura(entrada.orderId);
  if (!pedido) return { ok: false, codigo: "no_encontrado" };
  let emisor: EmisorArca;
  try {
    emisor = emisorDesdeEntorno();
  } catch (error) {
    return { ok: false, codigo: codigoErrorEmisor(error) };
  }
  let calculados: DatosFacturaCalculados;
  try {
    calculados = calcularDatosFactura(pedido, entrada, emisor);
  } catch (error) {
    if (error instanceof DatosPedidoFacturacionInvalidos) return { ok: false, codigo: "invalido" };
    return { ok: false, codigo: "error" };
  }
  const { tipo, detalleComprobante, totales } = calculados;
  if (totales.totalCentavos !== pedido.totalCentavos) return { ok: false, codigo: "invalido" };
  try {
    const credenciales = await obtenerCredenciales();
    const ticket = await obtenerTicketAcceso(credenciales);
    const ultimo = await obtenerUltimoAutorizado(ticket, emisor.cuit, emisor.puntoVenta, tipo);
    const numero = ultimo + 1;
    const payload = construirPayload(pedido, emisor, tipo, detalleComprobante, totales, numero);
    const reserva = await reservarFacturaEnBase(actor.id, pedido, emisor.cuit, emisor.puntoVenta, tipo, ultimo, payload, entrada.reintentoTrasAusencia ?? false);
    try {
      const respuesta = await solicitarCae(ticket, emisor.cuit, {
        pedido, tipo, puntoVenta: emisor.puntoVenta, numero: reserva.number, detalles: detalleComprobante,
        totales: { ...totales, netoCentavos: payload.netoCentavos, ivaCentavos: payload.ivaCentavos, exentoCentavos: payload.exentoCentavos },
        fechaEmision: payload.date,
      });
      if (respuesta.resultado === "R" || !respuesta.cae || !respuesta.vencimiento) {
        const consultaXml = await consultarComprobante(ticket, emisor.cuit, emisor.puntoVenta, tipo, reserva.number);
        const consulta = interpretarConsultaComprobante(consultaXml);
        if (consulta.tipo === "autorizado") {
          if (coincideComprobanteConsultado(payload, consulta.datos)) {
            await actualizarIntentoEnBase(actor.id, reserva.attempt_id, "authorized", { cae: consulta.datos.cae, cae_expires_on: fechaSql(consulta.datos.vencimiento) });
            const factura = await leerFacturaEnBase(actor.id, pedido.id);
            return factura ? { ok: true, data: factura } : { ok: false, codigo: "incierto" };
          }
          await actualizarIntentoEnBase(actor.id, reserva.attempt_id, "occupied", { occupied_by_other: true });
          return { ok: true, data: { requiereNuevaConfirmacion: true, estado: "requiere_revision" } };
        }
        if (consulta.tipo === "inconcluso" || respuesta.resultado !== "R") {
          await actualizarIntentoEnBase(actor.id, reserva.attempt_id, "uncertain");
          return { ok: false, codigo: "incierto" };
        }
        const valoresSensibles = [
          ticket.token,
          ticket.sign,
          credenciales.certificadoPem,
          credenciales.clavePrivadaPem,
          pedido.numeroDocumento,
          pedido.razonSocial,
        ];
        const detalleRechazo = {
          errores: respuesta.errores.map((mensaje) => ({
            codigo: mensaje.codigo,
            mensaje: mensajeWsfeParaLog(mensaje.mensaje, valoresSensibles),
          })),
          observaciones: respuesta.observaciones.map((mensaje) => ({
            codigo: mensaje.codigo,
            mensaje: mensajeWsfeParaLog(mensaje.mensaje, valoresSensibles),
          })),
        };
        console.error("[arca.emitir] ARCA rechazó el comprobante:", JSON.stringify(detalleRechazo));
        const resolucion = {
          errors: respuesta.errores,
          observations: respuesta.observaciones,
        };
        await actualizarIntentoEnBase(actor.id, reserva.attempt_id, "rejected", resolucion);
        const motivo = motivoRechazo(resolucion);
        if (motivo) return { ok: false, codigo: "rechazado", motivo };
        return { ok: false, codigo: "rechazado" };
      }
      await actualizarIntentoEnBase(actor.id, reserva.attempt_id, "authorized", { cae: respuesta.cae, cae_expires_on: `${respuesta.vencimiento.slice(0, 4)}-${respuesta.vencimiento.slice(4, 6)}-${respuesta.vencimiento.slice(6, 8)}` });
      const factura = await leerFacturaEnBase(actor.id, pedido.id);
      return factura ? { ok: true, data: factura } : { ok: false, codigo: "incierto" };
    } catch (error) {
      console.error("[arca.emitir] Falla al solicitar el CAE; el intento queda incierto:", motivoError(error));
      await actualizarIntentoEnBase(actor.id, reserva.attempt_id, "uncertain").catch(() => undefined);
      return { ok: false, codigo: "incierto" };
    }
  } catch (error) {
    console.error("[arca.emitir] Falla antes de solicitar el CAE:", motivoError(error));
    if (esTicketArcaVigente(error)) return { ok: false, codigo: "ticket_arca_ya_vigente" };
    return { ok: false, codigo: "error" };
  }
}

export async function consultarFactura(orderId: string): Promise<RespuestaArca<ComprobanteArca>> {
  const actor = await obtenerActor("VIEW");
  if (!actor) return { ok: false, codigo: "sin_permiso" };
  try {
    const factura = await leerFacturaEnBase(actor.id, orderId);
    return factura ? { ok: true, data: factura } : { ok: false, codigo: "no_encontrado" };
  } catch {
    return { ok: false, codigo: "error" };
  }
}

export async function reconciliarFactura(orderId: string): Promise<RespuestaArca<ComprobanteArca | RequiereConfirmacionFiscal>> {
  const actor = await obtenerActor("CREATE");
  if (!actor) return { ok: false, codigo: "sin_permiso" };
  try {
    const factura = await leerFacturaEnBase(actor.id, orderId);
    if (!factura || !["reservado", "incierto"].includes(factura.estado) || !factura.attemptId || !factura.payload) return { ok: false, codigo: "invalido" };
    const emisor = emisorDesdeEntorno();
    const ticket = await obtenerTicketAcceso(await obtenerCredenciales());
    const xml = await consultarComprobante(ticket, emisor.cuit, factura.puntoVenta, factura.tipo, factura.numero);
    const resultado = interpretarConsultaComprobante(xml);
    if (resultado.tipo === "inconcluso") return { ok: false, codigo: "incierto" };
    if (resultado.tipo === "ausente") {
      const payload = factura.payload ?? {};
      const tipoNumerico = factura.tipo === "A" ? 1 : factura.tipo === "B" ? 6 : 11;
      await actualizarIntentoEnBase(actor.id, factura.attemptId, "absent", {
        consulted: true,
        issuer_cuit: payload.issuerCuit,
        point_of_sale: factura.puntoVenta,
        voucher_type: tipoNumerico,
        voucher_number: factura.numero,
      });
      return { ok: true, data: { requiereNuevaConfirmacion: true, estado: "ausente_confirmado" } };
    }
    if (!coincideComprobanteConsultado(factura.payload, resultado.datos)) {
      await actualizarIntentoEnBase(actor.id, factura.attemptId, "occupied", { occupied_by_other: true });
      return { ok: true, data: { requiereNuevaConfirmacion: true, estado: "requiere_revision" } };
    }
    await actualizarIntentoEnBase(actor.id, factura.attemptId, "authorized", { cae: resultado.datos.cae, cae_expires_on: fechaSql(resultado.datos.vencimiento) });
    const actualizada = await leerFacturaEnBase(actor.id, orderId);
    return actualizada ? { ok: true, data: actualizada } : { ok: false, codigo: "error" };
  } catch (error) {
    console.error("[arca.reconciliar] Falla al consultar el comprobante:", motivoError(error));
    if (esTicketArcaVigente(error)) return { ok: false, codigo: "ticket_arca_ya_vigente" };
    return { ok: false, codigo: "incierto" };
  }
}
