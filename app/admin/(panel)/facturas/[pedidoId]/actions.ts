"use server";

import { revalidatePath } from "next/cache";
import { cambioFiscal } from "@/lib/validations/control-fiscal";
import { guardarFiscal } from "@/services/control-fiscal";
import { redirect } from "next/navigation";
import { exigirAdminAccion } from "@/lib/auth/sesion";
import { prepararFactura, emitirFactura, reconciliarFactura } from "@/services/arca-facturacion";
import type { AlicuotaIvaArca, ComprobanteArca, EntradaVistaPreviaArca, RespuestaArca } from "@/types/arca";

type ResultadoReintentoFiscal = { requiereNuevaConfirmacion: true; estado: ComprobanteArca["estado"] | null };
type ComprobanteVisible = Omit<ComprobanteArca, "payload" | "attemptId">;
type ResultadoFacturaVisible = RespuestaArca<ComprobanteVisible | ResultadoReintentoFiscal>;

function validarEntrada(input: unknown): EntradaVistaPreviaArca | null {
  if (typeof input !== "object" || input === null) return null;
  const row = input as Record<string, unknown>;
  if (typeof row.orderId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.orderId)) return null;
  if (!Array.isArray(row.alicuotas) || row.alicuotas.length > 50) return null;
  const alicuotas: EntradaVistaPreviaArca["alicuotas"] = [];
  const seen = new Set<string>();
  for (const value of row.alicuotas) {
    if (typeof value !== "object" || value === null) return null;
    const item = value as Record<string, unknown>;
    if (typeof item.orderItemId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.orderItemId)) return null;
    if (item.alicuota !== 21 && item.alicuota !== 10.5 && item.alicuota !== 0) return null;
    if (seen.has(item.orderItemId)) return null;
    seen.add(item.orderItemId);
    alicuotas.push({ orderItemId: item.orderItemId.toLowerCase(), alicuota: item.alicuota as AlicuotaIvaArca });
  }
  return { orderId: row.orderId.toLowerCase(), alicuotas };
}

export async function prepararFacturaAction(input: unknown) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    return { ok: false as const, codigo: guarda.resultado.tipo === "error" ? "error" as const : "sin_permiso" as const };
  }
  if (!guarda.contexto.permisos.has("INVOICES:VIEW")) return { ok: false as const, codigo: "sin_permiso" };
  const entrada = validarEntrada(input);
  if (!entrada) return { ok: false as const, codigo: "invalido" };
  return prepararFactura(entrada);
}

export async function emitirFacturaAction(input: unknown, confirmarReintento = false): Promise<ResultadoFacturaVisible> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    return { ok: false, codigo: guarda.resultado.tipo === "error" ? "error" : "sin_permiso" };
  }
  if (!guarda.contexto.permisos.has("INVOICES:CREATE")) return { ok: false, codigo: "sin_permiso" };
  const entrada = validarEntrada(input);
  if (!entrada) return { ok: false as const, codigo: "invalido" };
  const result = await emitirFactura({ ...entrada, reintentoTrasAusencia: confirmarReintento });
  revalidatePath("/admin/facturas");
  revalidatePath(`/admin/facturas/${entrada.orderId}`);
  revalidatePath(`/admin/pedidos/${entrada.orderId}`);
  if (!result.ok) return result;
  if ("requiereNuevaConfirmacion" in result.data) return { ok: true, data: result.data };
  const { payload: _payload, attemptId: _attemptId, ...safe } = result.data;
  return { ok: true, data: safe };
}

export async function reconciliarFacturaAction(orderId: string): Promise<ResultadoFacturaVisible> {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado") {
    if (guarda.resultado.tipo === "redirigir") redirect(guarda.resultado.destino);
    return { ok: false, codigo: guarda.resultado.tipo === "error" ? "error" : "sin_permiso" };
  }
  if (!guarda.contexto.permisos.has("INVOICES:CREATE")) return { ok: false, codigo: "sin_permiso" };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) return { ok: false as const, codigo: "invalido" };
  const result = await reconciliarFactura(orderId.toLowerCase());
  revalidatePath("/admin/facturas");
  revalidatePath(`/admin/facturas/${orderId}`);
  revalidatePath("/admin/pedidos/" + orderId);
  if (!result.ok) return result;
  if ("requiereNuevaConfirmacion" in result.data) return { ok: true, data: result.data };
  const { payload: _payload, attemptId: _attemptId, ...safe } = result.data;
  return { ok: true, data: safe };
}

export async function cambiarFiscalAction(input: unknown) {
  const guarda = await exigirAdminAccion();
  if (guarda.tipo === "resultado" || !guarda.contexto.permisos.has("INVOICES:CREATE")) {
    return "No tenés permiso para registrar cambios fiscales.";
  }
  const cambio = cambioFiscal(input);
  if (!cambio) return "Revisá los datos del comprobante.";
  const mensaje = await guardarFiscal(guarda.contexto.perfil.id, cambio);
  revalidatePath("/admin/facturas");
  revalidatePath("/admin/facturas/" + cambio.pedido);
  revalidatePath("/admin/pedidos/" + cambio.pedido);
  return mensaje;
}
