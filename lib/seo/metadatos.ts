import type { Metadata, ResolvingMetadata } from "next";
import type { EntornoSeo } from "@/lib/seo/site-url";
import { urlAbsolutaSeo, urlCanonicaSeo } from "@/lib/seo/site-url";
import { leerParametrosTienda, type SearchParamsCrudos } from "@/utils/tienda-params";

export type EntradaMetadata = {
  entorno: EntornoSeo;
  ruta: string;
  titulo: string;
  descripcion: string;
  imagen?: string | null;
  imagenGenerica?: string | null;
  noindex?: boolean;
  tituloAbsoluto?: boolean;
  tipoOpenGraph?: "website" | "article";
};

export function metadataPagina(entrada: EntradaMetadata): Metadata {
  const canonical = urlCanonicaSeo(entrada.entorno, entrada.ruta);
  const imagePath = entrada.imagen ?? entrada.imagenGenerica;
  const image = imagePath ? urlAbsolutaSeo(entrada.entorno, imagePath) : null;
  const index = entrada.entorno.vercelEnv === "production" && Boolean(canonical) && !entrada.noindex;
  return {
    title: entrada.tituloAbsoluto ? { absolute: entrada.titulo } : entrada.titulo,
    description: entrada.descripcion,
    ...(canonical ? { alternates: { canonical } } : {}),
    ...(canonical ? {
      openGraph: {
        type: entrada.tipoOpenGraph ?? "website",
        locale: "es_AR",
        siteName: "Librería Blanco",
        title: entrada.titulo,
        description: entrada.descripcion,
        url: canonical,
        ...(image ? { images: [{ url: image, width: 1200, height: 630, alt: "Librería Blanco" }] } : {}),
      },
      twitter: {
        card: "summary_large_image",
        title: entrada.titulo,
        description: entrada.descripcion,
        ...(image ? { images: [image] } : {}),
      },
    } : {}),
    robots: { index, follow: index },
  };
}

export async function imagenOpenGraphPadre(parent: ResolvingMetadata): Promise<string | null> {
  const images = (await parent).openGraph?.images;
  const first = images?.[0];
  if (typeof first === "string" || first instanceof URL) return String(first);
  return first?.url ? String(first.url) : null;
}

export function descripcionProducto(nombre: string, categoria: string, descripcion: string | null): string {
  const texto = descripcion?.trim();
  return texto || `${nombre} de ${categoria} en Librería Blanco.`;
}

export function metadataTienda(entrada: {
  entorno: EntornoSeo;
  crudos: SearchParamsCrudos;
  categorias: readonly { slug: string; name: string }[];
  categoriasDisponibles?: boolean;
  noindex?: boolean;
  imagenGenerica?: string | null;
}): { metadata: Metadata; categoria: { slug: string; name: string } | null } {
  const params = leerParametrosTienda(entrada.crudos, entrada.categorias.map((categoria) => categoria.slug));
  const categoria = entrada.categorias.find((item) => item.slug === params.categoria) ?? null;
  const ruta = categoria ? `/tienda?categoria=${encodeURIComponent(categoria.slug)}` : "/tienda";
  const hayFiltrosNoIndexables = entrada.crudos.q !== undefined || entrada.crudos.orden !== undefined || entrada.crudos.pagina !== undefined;
  const categoriaDesconocida = entrada.crudos.categoria !== undefined && categoria === null;
  const titulo = categoria?.name ?? "Tienda";
  return {
    metadata: metadataPagina({
      entorno: entrada.entorno,
      ruta,
      titulo,
      descripcion: categoria ? `Productos de ${categoria.name} en Librería Blanco.` : "Catálogo de Librería Blanco: cuadernos, escritura, papelería, arte, mochilas, agendas y libros.",
      imagenGenerica: entrada.imagenGenerica,
      noindex: entrada.noindex || entrada.categoriasDisponibles === false || hayFiltrosNoIndexables || categoriaDesconocida,
    }),
    categoria,
  };
}
