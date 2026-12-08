import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type { ConfiguracionComercialMail, ConfiguracionNotificacionesMail, DatosConfiguracionNotificacionesMail, PedidoMail } from "@/types/notificaciones-mail";

function mensajeDe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  return "";
}

function exigirSinError(error: unknown, codigo: string): void {
  if (error) throw new Error(`${codigo}:${mensajeDe(error).slice(0, 120)}`);
}

export async function leerConfiguracionNotificacionesMail(): Promise<ConfiguracionNotificacionesMail> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("mail_notification_settings").select("notification_email,customer_email_enabled,sender_email,version").eq("id", 1).single();
  exigirSinError(error, "mail_config_read");
  if (!data) throw new Error("mail_config_missing");
  return { notificationEmail: data.notification_email, customerEmailEnabled: data.customer_email_enabled,
    senderEmail: data.sender_email, version: data.version };
}

export async function guardarConfiguracionNotificacionesMail(actorId: string, datos: DatosConfiguracionNotificacionesMail, version: number): Promise<number> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc("admin_mail_settings_update", {
    p_actor: actorId, p_version: version,
    p_data: { notificationEmail: datos.notificationEmail, customerEmailEnabled: datos.customerEmailEnabled, senderEmail: datos.senderEmail },
  });
  exigirSinError(error, "mail_config_update");
  if (typeof data !== "number") throw new Error("mail_config_invalid_response");
  return data;
}

export async function leerPedidoMail(token: string): Promise<{ pedido: PedidoMail; config: ConfiguracionComercialMail } | null> {
  const admin = crearClienteAdmin();
  const { data: order, error: orderError } = await admin.from("orders")
    .select("id,order_number,public_token,total,payment_method,contact_first_name,contact_last_name,contact_email,contact_phone,billing_document_type,billing_document_number,billing_tax_condition,billing_business_name")
    .eq("public_token", token).maybeSingle();
  exigirSinError(orderError, "mail_order_read");
  if (!order) return null;
  const [{ data: items, error: itemsError }, { data: settings, error: settingsError }] = await Promise.all([
    admin.from("order_items").select("product_name_snapshot,variant_attribute_snapshot,variant_value_snapshot,quantity,unit_price,subtotal")
      .eq("order_id", order.id).order("id"),
    admin.from("settings").select("store_name,branch_name,address,opening_hours,phone,whatsapp_number,whatsapp_proof_template,whatsapp_shipping_template,pickup_text,transfer_alias,transfer_cbu,transfer_holder,transfer_bank,transfer_instructions,email")
      .eq("id", 1).single(),
  ]);
  exigirSinError(itemsError, "mail_items_read");
  exigirSinError(settingsError, "mail_business_read");
  if (!settings) throw new Error("mail_business_missing");
  return {
    pedido: {
      id: order.id, numero: order.order_number, token: order.public_token, total: Number(order.total),
      medioPago: order.payment_method, nombre: order.contact_first_name, apellido: order.contact_last_name,
      email: order.contact_email, telefono: order.contact_phone,
      factura: { tipoDocumento: order.billing_document_type, numeroDocumento: order.billing_document_number,
        condicionFiscal: order.billing_tax_condition, razonSocial: order.billing_business_name },
      items: (items ?? []).map((item) => ({ nombre: item.product_name_snapshot,
        variante: item.variant_attribute_snapshot && item.variant_value_snapshot ? `${item.variant_attribute_snapshot}: ${item.variant_value_snapshot}` : null,
        cantidad: item.quantity, precioUnitario: Number(item.unit_price), subtotal: Number(item.subtotal) })),
    },
    config: {
      storeName: settings.store_name, branchName: settings.branch_name, address: settings.address,
      openingHours: settings.opening_hours, phone: settings.phone, whatsappNumber: settings.whatsapp_number,
      pickupText: settings.pickup_text, proofTemplate: settings.whatsapp_proof_template,
      shippingTemplate: settings.whatsapp_shipping_template, transferAlias: settings.transfer_alias,
      transferCbu: settings.transfer_cbu, transferHolder: settings.transfer_holder,
      transferBank: settings.transfer_bank, transferInstructions: settings.transfer_instructions,
      publicEmail: settings.email,
    },
  };
}
