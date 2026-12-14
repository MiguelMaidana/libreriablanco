import { validarLineasCarrito } from "@/lib/validations/carrito";
import { validarCheckout } from "@/lib/validations/checkout";
import type {
  DatosCheckout,
  ItemPedido,
  PedidoConfirmado,
  ProductoCatalogo,
  ResultadoCheckout,
  VarianteCatalogo,
} from "@/types/pedidos";
import { calcularTotales, evaluarCarrito } from "@/utils/pedido";
import type { Resultado } from "@/utils/errores";

/** Lo que se le pide a la base para crear el pedido: todo ya validado y calculado a partir del catálogo. */
export type NuevoPedido = {
  datos: DatosCheckout;
  items: ItemPedido[];
  subtotal: number;
  total: number;
  paymentMethod?: "BANK_TRANSFER" | "MERCADO_PAGO";
};

/** Pedido creado (o ya existente para esa clave de solicitud): solo número, total y enlace. */
export type PedidoCreado = PedidoConfirmado & { token: string; yaExistia: boolean };

export type DependenciasPedidos = {
  /** `true` si el comercio tiene un número de WhatsApp válido (sin él la compra online no está disponible). */
  compraHabilitada: () => Promise<boolean>;
  compraPausada?: () => Promise<boolean>;
  /** Lee del catálogo público (criterio de la RLS) los productos y variantes de esos ids. */
  leerCatalogo: (
    ids: string[],
  ) => Promise<Resultado<{ productos: ProductoCatalogo[]; variantes: VarianteCatalogo[] }>>;
  /** Crea cliente, pedido e ítems en una sola transacción. Lanza si falla. Idempotente por `claveSolicitud`. */
  crearPedido: (pedido: NuevoPedido) => Promise<PedidoCreado>;
  registrarError: (contexto: string, error: unknown) => void;
};

const RESPUESTA_ERROR: ResultadoCheckout = { tipo: "error" };

/**
 * Confirma una compra. Orden: campo trampa -> validación de campos, clave de solicitud y líneas -> WhatsApp
 * configurado -> catálogo -> revalidación (si algo cambió, no crea nada y devuelve el carrito actualizado) -> totales
 * -> creación. La entrada es `unknown`: nada del navegador es fuente de verdad salvo producto, variante y cantidad;
 * nombre, SKU y precio salen del catálogo. Nunca lanza: todo error inesperado se registra y se responde `error`.
 */
export async function confirmarPedido(
  entrada: unknown,
  deps: DependenciasPedidos,
  paymentMethod: "BANK_TRANSFER" | "MERCADO_PAGO" = "BANK_TRANSFER",
): Promise<ResultadoCheckout> {
  try {
    const datos = validarCheckout(entrada, process.env.ARCA_CUIT?.trim());
    // Campo trampa lleno: no se crea nada y se responde el mismo error genérico (no revela el motivo).
    if (!datos.ok && datos.esBot) return RESPUESTA_ERROR;

    const lineasEntrada =
      typeof entrada === "object" && entrada !== null ? (entrada as Record<string, unknown>).lineas : undefined;
    const lineas = validarLineasCarrito(lineasEntrada);

    if (!datos.ok || !lineas.ok) {
      const errores: Record<string, string> = datos.ok ? {} : { ...datos.errores };
      if (!lineas.ok) errores.carrito = lineas.mensaje;
      return { tipo: "campos", errores };
    }

    if (deps.compraPausada && await deps.compraPausada()) return { tipo: "compra-pausada" };
    if (!(await deps.compraHabilitada())) return { tipo: "sin-whatsapp" };

    const ids = [...new Set(lineas.lineas.map((linea) => linea.productoId))];
    const catalogo = await deps.leerCatalogo(ids);
    if (!catalogo.ok) return RESPUESTA_ERROR;

    const evaluacion = evaluarCarrito(lineas.lineas, catalogo.data.productos, catalogo.data.variantes);
    if (evaluacion.cambios.length > 0) {
      return { tipo: "cambios", cambios: evaluacion.cambios, lineas: evaluacion.lineasActualizadas };
    }

    const { subtotal, total } = calcularTotales(evaluacion.items);
    const pedido = await deps.crearPedido({ datos: datos.datos, items: evaluacion.items, subtotal, total, paymentMethod });
    return { tipo: "ok", token: pedido.token };
  } catch (error) {
    if (error instanceof Error && error.message.includes("compra_pausada")) return { tipo: "compra-pausada" };
    deps.registrarError("pedidos.confirmar", error);
    return RESPUESTA_ERROR;
  }
}
