/**
 * Tipos del catálogo público. Reflejan las columnas de la vista `catalog_products` y de las tablas
 * `categories`, `product_variants` y `settings` (nombres en snake_case en inglés, como la base).
 */

export type OrdenTienda = "destacados" | "precio-asc" | "precio-desc" | "nombre" | "novedades";

export type Categoria = {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
};

/** Lo que necesita una tarjeta de producto. Nunca incluye SKU, costo ni stock numérico. */
export type ProductoTarjeta = {
  national_net_price?: number;
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  image_path: string | null;
  price: number;
  promo_price: number | null;
  effective_price: number;
  is_offer: boolean;
  is_new: boolean;
  is_available: boolean;
  has_variants: boolean;
  category_name: string;
  category_icon: string | null;
};

export type ProductoDetalle = ProductoTarjeta & {
  description: string | null;
  sku: string | null;
  category_slug: string;
  author: string | null;
  publisher: string | null;
  isbn: string | null;
};

/** Foto de la galería de un producto (`product_images`). `alt_text` es opcional: sin él se usa el nombre del producto. */
export type ImagenProducto = {
  path: string;
  alt_text: string | null;
  sort_order: number;
};

export type Variante = {
  id: string;
  attribute_name: string;
  value: string;
  is_available: boolean;
  sort_order: number;
};

/** Fila única de `settings`: todo su contenido es público. */
export type ConfiguracionTienda = {
  store_name: string;
  branch_name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  opening_hours: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  whatsapp_number: string | null;
  chilavert_branch_name: string | null;
  chilavert_address: string | null;
  chilavert_phone: string | null;
  chilavert_opening_hours: string | null;
  chilavert_whatsapp_number: string | null;
  murguiondo_maps_url: string | null;
  chilavert_maps_url: string | null;
  whatsapp_general_template: string;
  hero_title: string;
  hero_subtitle: string;
  hero_button_text: string;
  hero_button_href: string;
};
