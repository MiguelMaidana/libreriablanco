import { PrecioNeto } from "@/components/store/PrecioNeto";
import type { Metadata, ResolvingMetadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { GaleriaProducto, type FotoGaleria } from "@/components/store/GaleriaProducto";
import { PanelCompra } from "@/components/store/PanelCompra";
import { obtenerImagenesProducto, obtenerProductoPorSlug, obtenerVariantes } from "@/services/catalogo";
import { obtenerConfiguracion } from "@/services/configuracion";
import type { Variante } from "@/types/catalogo";
import { formatearPrecio } from "@/utils/formato";
import { urlImagenProducto } from "@/utils/storage";
import { esNumeroWhatsApp } from "@/utils/whatsapp";
import { metadataPagina, descripcionProducto, imagenOpenGraphPadre } from "@/lib/seo/metadatos";
import { jsonLdBreadcrumb, jsonLdProducto } from "@/lib/seo/json-ld";
import { JsonLd } from "@/components/seo/JsonLd";
import { urlAbsolutaSeo } from "@/lib/seo/site-url";
import { cache } from "react";

const leerImagenes = cache(obtenerImagenesProducto);
const leerVariantes = cache(obtenerVariantes);

// Sin `loading.tsx` ni `Suspense` en esta ruta: un fallback inicia el streaming y el 404 pasaría a 200.

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const { slug } = await params;
  const [resultado, config] = await Promise.all([obtenerProductoPorSlug(slug), obtenerConfiguracion()]);
  if (!resultado.ok) return metadataPagina({ entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL }, ruta: `/producto/${encodeURIComponent(slug)}`, titulo: "Producto", descripcion: "Ficha de producto de Librería Blanco.", imagenGenerica: await imagenOpenGraphPadre(parent), noindex: true });
  if (!resultado.data) notFound();
  const producto = resultado.data;
  const [imagenes, variantes] = await Promise.all([
    leerImagenes(producto.id),
    producto.has_variants ? leerVariantes(producto.id) : Promise.resolve(null),
  ]);
  const imagen = imagenes.ok ? urlImagenProducto(imagenes.data[0]?.path ?? producto.image_path) : null;
  return metadataPagina({
    entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL },
    ruta: `/producto/${encodeURIComponent(producto.slug)}`,
    titulo: `${producto.name} — ${producto.category_name} | Librería Blanco`,
    tituloAbsoluto: true,
    descripcion: descripcionProducto(producto.name, producto.category_name, producto.description),
    imagen,
    imagenGenerica: imagen ? null : await imagenOpenGraphPadre(parent),
    noindex: !config.ok || !imagenes.ok || (variantes !== null && !variantes.ok),
  });
}

export default async function ProductoPage({ params }: Props) {
  const { slug } = await params;
  const [config, resultado] = await Promise.all([obtenerConfiguracion(), obtenerProductoPorSlug(slug)]);
  if (!resultado.ok || !config.ok) return <DatosNoDisponibles href={`/producto/${encodeURIComponent(slug)}`} />;
  const producto = resultado.data;
  if (!producto) notFound();

  let variantes: Variante[] = [];
  if (producto.has_variants) {
    const respuesta = await leerVariantes(producto.id);
    if (!respuesta.ok) return <DatosNoDisponibles href={`/producto/${encodeURIComponent(slug)}`} />;
    variantes = respuesta.data;
  }

  // Galería: las fotos de `product_images`; si no hay filas, la foto principal (`image_path`) como respaldo.
  const imagenes = await leerImagenes(producto.id);
  if (!imagenes.ok) return <DatosNoDisponibles href={`/producto/${encodeURIComponent(slug)}`} />;
  const fotos: FotoGaleria[] = [];
  const rutas = imagenes.data.length > 0 ? imagenes.data : producto.image_path ? [{ path: producto.image_path, alt_text: null, sort_order: 0 }] : [];
  for (const imagen of rutas) {
    const url = urlImagenProducto(imagen.path);
    if (url) fotos.push({ url, alt: imagen.alt_text?.trim() || producto.name });
  }

  const imagenPrincipal = fotos[0]?.url ?? null;
  const entornoSeo = { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL };
  const urlInicio = urlAbsolutaSeo(entornoSeo, "/") ?? "/";
  const urlTienda = urlAbsolutaSeo(entornoSeo, "/tienda") ?? "/tienda";
  const urlProducto = urlAbsolutaSeo(entornoSeo, `/producto/${encodeURIComponent(producto.slug)}`) ?? `/producto/${producto.slug}`;
  const datosProducto = jsonLdProducto(producto, imagenPrincipal, urlProducto);
  const migas = jsonLdBreadcrumb([
    { nombre: "Inicio", url: urlInicio },
    { nombre: "Tienda", url: urlTienda },
    { nombre: producto.category_name, url: urlAbsolutaSeo(entornoSeo, `/tienda?categoria=${encodeURIComponent(producto.category_slug)}`) ?? urlTienda },
    { nombre: producto.name, url: urlProducto },
  ]);

  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;
  const datosEditoriales = [
    { etiqueta: "Autor", valor: producto.author },
    { etiqueta: "Editorial", valor: producto.publisher },
    { etiqueta: "ISBN", valor: producto.isbn },
  ].filter((dato) => dato.valor);

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:py-8">
      <JsonLd datos={datosProducto} />
      <JsonLd datos={migas} />
      <Link href="/tienda" className="inline-block py-1 font-semibold text-primary hover:underline">
        ← Volver a la tienda
      </Link>

      <div className="mt-3 grid gap-5 sm:mt-6 sm:gap-8 md:grid-cols-2">
        <GaleriaProducto fotos={fotos} icono={producto.category_icon} />

        <div className="flex flex-col gap-3 sm:gap-4">
          {producto.brand ? (
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{producto.brand}</p>
          ) : null}
          <h1 className="font-heading text-2xl font-bold sm:text-3xl">{producto.name}</h1>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span data-testid="precio" className="text-3xl font-bold text-primary">
              {formatearPrecio(producto.effective_price)}
            </span>
            {producto.is_offer ? (
              <s data-testid="precio-anterior" className="text-lg text-muted-foreground">
                {formatearPrecio(producto.price)}
              </s>
            ) : null}
          </p>
          <PrecioNeto neto={producto.national_net_price}/>
          {producto.description ? <p className="text-muted-foreground">{producto.description}</p> : null}
          {datosEditoriales.length > 0 ? (
            <dl data-testid="datos-editoriales" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {datosEditoriales.map((dato) => (
                <div key={dato.etiqueta} className="contents">
                  <dt className="font-semibold">{dato.etiqueta}</dt>
                  <dd className="text-muted-foreground">{dato.valor}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          <PanelCompra
            productoId={producto.id}
            slug={producto.slug}
            precio={producto.effective_price}
            neto={producto.national_net_price}
            nombre={producto.name}
            variantes={variantes}
            disponible={producto.is_available}
            sku={producto.sku}
            numeroWhatsApp={numeroWhatsApp}
          />
        </div>
      </div>
    </div>
  );
}
