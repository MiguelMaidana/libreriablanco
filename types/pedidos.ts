/**
 * Tipos de la compra como invitado: carrito, checkout, pedido y arrepentimiento.
 * Son puros (no dependen de Next ni de Supabase) para poder usarlos en el navegador, en el servidor y en las pruebas.
 */

export type TipoDocumento = "DNI" | "CUIT";

export type CondicionFiscal = "CONSUMIDOR_FINAL" | "MONOTRIBUTISTA" | "RESPONSABLE_INSCRIPTO" | "EXENTO";

/** Línea del carrito guardada en el navegador. Lo que se muestra sale de aquí; la verdad la decide el servidor. */
export type LineaCarrito = {
  productoId: string;
  varianteId: string | null;
  slug: string;
  nombre: string;
  /** Texto de la variante elegida (por ejemplo "Tipo: Rayado") o `null` si el producto no tiene variantes. */
  variante: string | null;
  /** Precio unitario que vio el comprador. */
  precio: number;
  cantidad: number;
};

/** Lo único que viaja al servidor por cada línea: el nombre, el SKU y el precio de verdad salen de la base. */
export type LineaEnvio = {
  productoId: string;
  varianteId: string | null;
  cantidad: number;
  precioVisto: number;
};

/** Datos de configuración que necesitan el carrito y el checkout (leídos de `settings`). */
export type ConfiguracionCompra = {
  compraHabilitada: boolean;
  compraPausada: boolean;
  whatsappGeneralTemplate: string;
  numeroWhatsApp: string | null;
  address: string | null;
  openingHours: string | null;
  phone: string | null;
  email: string | null;
  pickupText: string;
  proofTemplate: string;
  shippingTemplate: string;
};

/** Datos de transferencia configurados (cada uno puede faltar). */
export type DatosTransferencia = {
  alias: string | null;
  cbu: string | null;
  holder: string | null;
  bank: string | null;
  instructions: string | null;
};

export type DatosFactura = {
  tipoDocumento: TipoDocumento;
  numeroDocumento: string;
  condicionFiscal: CondicionFiscal | null;
  razonSocial: string | null;
};

/** Datos del checkout ya validados y limpios. */
export type DatosCheckout = {
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  claveSolicitud: string;
  factura: DatosFactura | null;
};

export type DatosArrepentimiento = {
  numeroPedido: string;
  email: string;
  motivo: string | null;
};

/** Qué cambió entre lo que vio el comprador y lo vigente en la base (RF-07b). */
export type CambioCarrito =
  | { tipo: "no-disponible"; clave: string; nombre: string | null }
  | { tipo: "precio"; clave: string; nombre: string; anterior: number; actual: number };

export type ResultadoCheckout =
  | { tipo: "ok"; token: string }
  | { tipo: "campos"; errores: Record<string, string> }
  | { tipo: "cambios"; cambios: CambioCarrito[]; lineas: LineaCarrito[] }
  | { tipo: "compra-pausada" }
  | { tipo: "sin-whatsapp" }
  | { tipo: "error" };

export type ResultadoArrepentimiento =
  | { tipo: "ok"; codigo: string; urlWhatsApp: string | null }
  | { tipo: "campos"; errores: Record<string, string> }
  | { tipo: "error" };

/** Producto del catálogo público (vista `catalog_products`), con lo que necesita la revalidación. */
export type ProductoCatalogo = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  effective_price: number;
  is_available: boolean;
  has_variants: boolean;
};

export type VarianteCatalogo = {
  id: string;
  product_id: string;
  attribute_name: string;
  value: string;
  is_available: boolean;
};

/** Ítem de pedido ya revalidado: todo sale del catálogo, nada del navegador salvo producto, variante y cantidad. */
export type ItemPedido = {
  productoId: string;
  varianteId: string | null;
  nombre: string;
  sku: string | null;
  atributo: string | null;
  valorVariante: string | null;
  precioUnitario: number;
  cantidad: number;
};

/** Lo único que muestra `/compra-exitosa` del pedido: nunca datos personales. */
export type PedidoConfirmado = {
  numeroPedido: string;
  total: number;
};
