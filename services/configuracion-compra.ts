import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ConfiguracionCompra, DatosTransferencia } from "@/types/pedidos";
import { registrarError, type Resultado } from "@/utils/errores";
import { esNumeroWhatsApp } from "@/utils/whatsapp";

type FilaConfiguracionCompra = {
  address: string | null;
  phone: string | null;
  email: string | null;
  opening_hours: string | null;
  whatsapp_number: string | null;
  whatsapp_general_template: string;
  purchase_enabled: boolean;
  pickup_text: string;
  whatsapp_proof_template: string;
  whatsapp_shipping_template: string;
};

type FilaTransferencia = {
  transfer_alias: string | null;
  transfer_cbu: string | null;
  transfer_holder: string | null;
  transfer_bank: string | null;
  transfer_instructions: string | null;
};

const COLUMNAS_COMPRA =
  "address,phone,email,opening_hours,whatsapp_number,whatsapp_general_template,purchase_enabled,pickup_text,whatsapp_proof_template,whatsapp_shipping_template";
const COLUMNAS_TRANSFERENCIA = "transfer_alias,transfer_cbu,transfer_holder,transfer_bank,transfer_instructions";

/**
 * Configuración que necesitan el carrito y el checkout (con el cliente anónimo, sujeto a RLS). Con `cache` de React se
 * hace una sola lectura por petición. La compra requiere el interruptor activo y un WhatsApp válido.
 * Nunca lanza: ante un fallo registra el detalle en el log del servidor y devuelve `{ ok: false }`.
 */
export const obtenerConfiguracionCompra = cache(async (): Promise<Resultado<ConfiguracionCompra>> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("settings").select(COLUMNAS_COMPRA).eq("id", 1).maybeSingle();
    if (error) {
      registrarError("configuracion-compra", error);
      return { ok: false };
    }
    if (!data) {
      registrarError("configuracion-compra", "No existe la fila de configuración (settings.id = 1)");
      return { ok: false };
    }
    const fila = data as FilaConfiguracionCompra;
    const numeroWhatsApp = esNumeroWhatsApp(fila.whatsapp_number) ? fila.whatsapp_number : null;
    return {
      ok: true,
      data: {
        compraHabilitada: fila.purchase_enabled && numeroWhatsApp !== null,
        compraPausada: !fila.purchase_enabled,
        whatsappGeneralTemplate: fila.whatsapp_general_template,
        numeroWhatsApp,
        address: fila.address,
        openingHours: fila.opening_hours,
        phone: fila.phone,
        email: fila.email,
        pickupText: fila.pickup_text,
        proofTemplate: fila.whatsapp_proof_template,
        shippingTemplate: fila.whatsapp_shipping_template,
      },
    };
  } catch (error) {
    registrarError("configuracion-compra", error);
    return { ok: false };
  }
});

/** Datos de transferencia configurados (públicos por decisión del IA Maker). Solo la usa `/compra-exitosa`. */
export const obtenerDatosTransferencia = cache(async (): Promise<Resultado<DatosTransferencia>> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("settings").select(COLUMNAS_TRANSFERENCIA).eq("id", 1).maybeSingle();
    if (error || !data) {
      registrarError("configuracion-compra.transferencia", error ?? "No existe la fila de configuración");
      return { ok: false };
    }
    const fila = data as FilaTransferencia;
    return {
      ok: true,
      data: {
        alias: fila.transfer_alias,
        cbu: fila.transfer_cbu,
        holder: fila.transfer_holder,
        bank: fila.transfer_bank,
        instructions: fila.transfer_instructions,
      },
    };
  } catch (error) {
    registrarError("configuracion-compra.transferencia", error);
    return { ok: false };
  }
});
