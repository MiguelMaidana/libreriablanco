import type {
  CambioCarrito,
  ItemPedido,
  LineaCarrito,
  LineaEnvio,
  ProductoCatalogo,
  VarianteCatalogo,
} from "@/types/pedidos";
import { claveLinea } from "./carrito";

export type EvaluacionCarrito = {
  /** Ítems disponibles, con nombre, SKU, variante y precio vigentes (listos para el snapshot). */
  items: ItemPedido[];
  /** Todo lo que cambió respecto de lo que vio el comprador: si hay alguno, no se crea el pedido. */
  cambios: CambioCarrito[];
  /** Carrito actualizado: sin las líneas no disponibles y con precios y nombres vigentes. */
  lineasActualizadas: LineaCarrito[];
};

function aCentavos(precio: number): number {
  return Math.round(precio * 100);
}

/**
 * Revalida el carrito contra el catálogo público (RF-07, RF-07b). Función pura.
 * - Producto inexistente (o no visible: despublicado, inactivo, categoría inactiva) = no disponible.
 * - Con variantes: la variante elegida debe existir, pertenecer al producto y estar disponible (se ignora
 *   `products.is_available`); sin variantes: `is_available` del producto. Una variante en un producto sin variantes
 *   (o al revés) también cuenta como no disponible.
 * - El precio vigente es `effective_price`; se compara en centavos con el que vio el comprador.
 * Lanza si hay líneas repetidas (el carrito real nunca las genera y el esquema de entrada ya las rechaza).
 */
export function evaluarCarrito(
  lineas: readonly LineaEnvio[],
  catalogo: readonly ProductoCatalogo[],
  variantes: readonly VarianteCatalogo[],
): EvaluacionCarrito {
  const productos = new Map(catalogo.map((producto) => [producto.id, producto]));
  const vistas = new Set<string>();
  const items: ItemPedido[] = [];
  const cambios: CambioCarrito[] = [];
  const lineasActualizadas: LineaCarrito[] = [];

  for (const linea of lineas) {
    const clave = claveLinea(linea.productoId, linea.varianteId);
    if (vistas.has(clave)) throw new Error("evaluarCarrito: línea repetida");
    vistas.add(clave);

    const producto = productos.get(linea.productoId);
    if (!producto) {
      cambios.push({ tipo: "no-disponible", clave, nombre: null });
      continue;
    }

    let variante: VarianteCatalogo | null = null;
    let disponible: boolean;
    if (producto.has_variants) {
      variante =
        linea.varianteId === null
          ? null
          : (variantes.find((candidata) => candidata.id === linea.varianteId && candidata.product_id === producto.id) ??
            null);
      disponible = variante !== null && variante.is_available;
    } else {
      disponible = linea.varianteId === null && producto.is_available;
    }

    if (!disponible) {
      cambios.push({ tipo: "no-disponible", clave, nombre: producto.name });
      continue;
    }

    const precioVigente = producto.effective_price;
    if (aCentavos(precioVigente) !== aCentavos(linea.precioVisto)) {
      cambios.push({
        tipo: "precio",
        clave,
        nombre: producto.name,
        anterior: linea.precioVisto,
        actual: precioVigente,
      });
    }

    items.push({
      productoId: producto.id,
      varianteId: variante ? variante.id : null,
      nombre: producto.name,
      sku: producto.sku,
      atributo: variante ? variante.attribute_name : null,
      valorVariante: variante ? variante.value : null,
      precioUnitario: precioVigente,
      cantidad: linea.cantidad,
    });
    lineasActualizadas.push({
      productoId: producto.id,
      varianteId: variante ? variante.id : null,
      slug: producto.slug,
      nombre: producto.name,
      variante: variante ? `${variante.attribute_name}: ${variante.value}` : null,
      precio: precioVigente,
      cantidad: linea.cantidad,
    });
  }

  return { items, cambios, lineasActualizadas };
}

/** Subtotal y total (iguales: no hay envío ni descuentos) calculados en centavos enteros. */
export function calcularTotales(items: readonly ItemPedido[]): { subtotal: number; total: number } {
  const centavos = items.reduce((suma, item) => suma + aCentavos(item.precioUnitario) * item.cantidad, 0);
  const monto = centavos / 100;
  return { subtotal: monto, total: monto };
}
