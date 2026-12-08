import { crearClienteAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { DatosArrepentimiento, PedidoConfirmado, ProductoCatalogo, VarianteCatalogo } from "@/types/pedidos";
import { registrarError, type Resultado } from "@/utils/errores";
import { esUuid } from "@/utils/texto";
import type { DependenciasArrepentimiento } from "./arrepentimiento";
import { obtenerConfiguracionCompra } from "./configuracion-compra";
import type { DependenciasPedidos, NuevoPedido, PedidoCreado } from "./pedidos";

/**
 * Acceso a datos de la compra. Junto con `lib/supabase/admin.ts` es el único módulo que usa el cliente con la
 * service role (escribe pedidos y solicitudes de arrepentimiento). Solo se importa desde Server Actions y páginas
 * de servidor, nunca desde un Client Component.
 */

const CODIGO_VIOLACION_UNICA = "23505";

/**
 * Lee productos y variantes con el cliente ANÓNIMO: el criterio de disponibilidad es exactamente el de la RLS pública
 * (producto publicado, activo y con categoría activa), sin reimplementarlo con la service role.
 */
export async function leerCatalogoParaCarrito(
  ids: string[],
): Promise<Resultado<{ productos: ProductoCatalogo[]; variantes: VarianteCatalogo[] }>> {
  try {
    const supabase = await createClient();
    const [productos, variantes] = await Promise.all([
      supabase.from("catalog_products").select("id,slug,name,sku,effective_price,is_available,has_variants").in("id", ids),
      supabase.from("product_variants").select("id,product_id,attribute_name,value,is_available").in("product_id", ids),
    ]);
    if (productos.error || variantes.error) {
      registrarError("compra-datos.catalogo", productos.error ?? variantes.error);
      return { ok: false };
    }
    return {
      ok: true,
      data: {
        productos: (productos.data ?? []) as ProductoCatalogo[],
        variantes: (variantes.data ?? []) as VarianteCatalogo[],
      },
    };
  } catch (error) {
    registrarError("compra-datos.catalogo", error);
    return { ok: false };
  }
}

type FilaPedidoCreado = { order_number: string; public_token: string; total: number | string; ya_existia: boolean };

/** Crea cliente, pedido e ítems con `create_order` (transacción única). Lanza ante cualquier error de la base. */
export async function crearPedidoEnBase(pedido: NuevoPedido): Promise<PedidoCreado> {
  const { datos, items, subtotal, total } = pedido;
  const admin = crearClienteAdmin();
  const argumentos = {
    p_client_request_id: datos.claveSolicitud,
    p_contact: {
      first_name: datos.nombre,
      last_name: datos.apellido,
      email: datos.email,
      phone: datos.telefono,
    },
    p_billing: datos.factura
      ? {
          document_type: datos.factura.tipoDocumento,
          document_number: datos.factura.numeroDocumento,
          tax_condition: datos.factura.condicionFiscal,
          business_name: datos.factura.razonSocial,
        }
      : null,
    p_items: items.map((item) => ({
      product_id: item.productoId,
      variant_id: item.varianteId,
      product_name: item.nombre,
      sku: item.sku,
      variant_attribute: item.atributo,
      variant_value: item.valorVariante,
      unit_price: item.precioUnitario,
      quantity: item.cantidad,
    })),
    p_subtotal: subtotal,
    p_total: total,
  };
  const { data, error } = pedido.paymentMethod === "MERCADO_PAGO"
    ? await admin.rpc("create_order", { ...argumentos, p_payment_method: "MERCADO_PAGO" })
    : await admin.rpc("create_order", argumentos);
  if (error) throw error;

  const filas = (data ?? []) as FilaPedidoCreado[];
  const fila = filas[0];
  if (!fila || !esUuid(fila.public_token)) throw new Error("create_order no devolvió el pedido");
  return { numeroPedido: fila.order_number, total: Number(fila.total), token: fila.public_token, yaExistia: fila.ya_existia };
}

/** Número y total del pedido de ese enlace. Nunca devuelve datos personales. `data: null` si no existe. */
export async function obtenerPedidoPorToken(token: string): Promise<Resultado<PedidoConfirmado | null>> {
  if (!esUuid(token)) return { ok: true, data: null };
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin
      .from("orders")
      .select("order_number,total")
      .eq("public_token", token.toLowerCase())
      .maybeSingle();
    if (error) {
      registrarError("compra-datos.pedido", error);
      return { ok: false };
    }
    if (!data) return { ok: true, data: null };
    const fila = data as { order_number: string; total: number | string };
    return { ok: true, data: { numeroPedido: fila.order_number, total: Number(fila.total) } };
  } catch (error) {
    registrarError("compra-datos.pedido", error);
    return { ok: false };
  }
}

/** Guarda la solicitud de arrepentimiento. `colision` si el código ya existía; lanza ante cualquier otro error. */
export async function guardarSolicitudArrepentimiento(
  codigo: string,
  datos: DatosArrepentimiento,
): Promise<"ok" | "colision"> {
  const admin = crearClienteAdmin();
  const { error } = await admin.from("withdrawal_requests").insert({
    confirmation_code: codigo,
    order_number_entered: datos.numeroPedido,
    email: datos.email,
    reason: datos.motivo,
  });
  if (!error) return "ok";
  if (error.code === CODIGO_VIOLACION_UNICA) return "colision";
  throw error;
}

async function compraHabilitada(): Promise<boolean> {
  const configuracion = await obtenerConfiguracionCompra();
  return configuracion.ok && configuracion.data.compraHabilitada;
}

async function compraPausada(): Promise<boolean> {
  const configuracion = await obtenerConfiguracionCompra();
  return configuracion.ok && configuracion.data.compraPausada;
}

async function numeroWhatsApp(): Promise<string | null> {
  const configuracion = await obtenerConfiguracionCompra();
  return configuracion.ok ? configuracion.data.numeroWhatsApp : null;
}

function aleatorioSeguro(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0] / 2 ** 32;
}

/** Dependencias reales de `confirmarPedido` y `registrarArrepentimiento`. */
export const depsReales: DependenciasPedidos & DependenciasArrepentimiento = {
  compraHabilitada,
  compraPausada,
  leerCatalogo: leerCatalogoParaCarrito,
  crearPedido: crearPedidoEnBase,
  guardar: guardarSolicitudArrepentimiento,
  aleatorio: aleatorioSeguro,
  numeroWhatsApp,
  registrarError,
};
