import type { ProductoTarjeta } from "@/types/catalogo";

export type BadgeTarjeta = "OFERTA" | "NUEVO";

export type ModeloTarjeta = {
  id: string;
  slug: string;
  nombre: string;
  marca: string | null;
  imagePath: string | null;
  categoria: string;
  icono: string | null;
  badge: BadgeTarjeta | null;
  precioVigente: number;
  precioAnterior: number | null;
  textoDisponibilidad: string | null;
  tieneVariantes: boolean;
  /** Se puede agregar 1 unidad desde la tarjeta: sin variantes y con disponibilidad. */
  agregable: boolean;
};

/**
 * Reglas de la tarjeta: un solo badge (OFERTA gana a NUEVO), precio anterior solo en oferta y
 * "Sin disponibilidad" solo cuando corresponde. Nunca expone SKU ni números de stock.
 */
export function modeloTarjeta(producto: ProductoTarjeta): ModeloTarjeta {
  let badge: BadgeTarjeta | null = null;
  if (producto.is_offer) badge = "OFERTA";
  else if (producto.is_new) badge = "NUEVO";

  return {
    id: producto.id,
    slug: producto.slug,
    nombre: producto.name,
    marca: producto.brand,
    imagePath: producto.image_path,
    categoria: producto.category_name,
    icono: producto.category_icon,
    badge,
    precioVigente: producto.effective_price,
    precioAnterior: producto.is_offer ? producto.price : null,
    textoDisponibilidad: producto.is_available ? null : "Sin disponibilidad",
    tieneVariantes: producto.has_variants,
    agregable: !producto.has_variants && producto.is_available,
  };
}
