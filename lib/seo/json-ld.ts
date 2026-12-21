import type { ConfiguracionTienda, ProductoDetalle } from "@/types/catalogo";

const SCHEMA = "https://schema.org";

export function jsonLdProducto(producto: ProductoDetalle, imagen: string | null, url = `/producto/${producto.slug}`) {
  return {
    "@context": SCHEMA,
    "@type": "Product",
    name: producto.name,
    description: producto.description?.trim() || `${producto.name} de ${producto.category_name} en Librería Blanco.`,
    ...(imagen ? { image: imagen } : {}),
    offers: {
      "@type": "Offer",
      priceCurrency: "ARS",
      price: producto.effective_price,
      availability: `${SCHEMA}/${producto.is_available ? "InStock" : "OutOfStock"}`,
      url,
    },
  };
}

export function jsonLdBreadcrumb(items: Array<{ nombre: string; url: string }>) {
  return {
    "@context": SCHEMA,
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.nombre,
      item: item.url,
    })),
  };
}

export function jsonLdStore(config: Pick<ConfiguracionTienda, "store_name" | "address" | "phone">) {
  const address = config.address?.trim();
  const telephone = config.phone?.trim();
  if (!address && !telephone) return null;
  return {
    "@context": SCHEMA,
    "@type": "Store",
    name: config.store_name,
    ...(address ? { address: { "@type": "PostalAddress", streetAddress: address, addressCountry: "AR" } } : {}),
    ...(telephone ? { telephone } : {}),
  };
}

export function serializarJsonLd(valor: unknown): string {
  return JSON.stringify(valor).replace(/</g, "\\u003c");
}
