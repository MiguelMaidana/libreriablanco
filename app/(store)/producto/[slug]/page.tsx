import { PrecioNeto } from "@/components/store/PrecioNeto";
import type { Metadata } from "next";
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

// Sin `loading.tsx` ni `Suspense` en esta ruta: un fallback inicia el streaming y el 404 pasaría a 200.

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const resultado = await obtenerProductoPorSlug(slug);
  if (resultado.ok) {
    if (!resultado.data) notFound();
    return {
      title: resultado.data.name,
      description: resultado.data.description ?? `${resultado.data.name} en Librería Blanco.`,
    };
  }
  return { title: "Producto" };
}

export default async function ProductoPage({ params }: Props) {
  const { slug } = await params;
  const [config, resultado] = await Promise.all([obtenerConfiguracion(), obtenerProductoPorSlug(slug)]);
  if (!resultado.ok || !config.ok) return <DatosNoDisponibles href={`/producto/${encodeURIComponent(slug)}`} />;
  const producto = resultado.data;
  if (!producto) notFound();

  let variantes: Variante[] = [];
  if (producto.has_variants) {
    const respuesta = await obtenerVariantes(producto.id);
    if (!respuesta.ok) return <DatosNoDisponibles href={`/producto/${encodeURIComponent(slug)}`} />;
    variantes = respuesta.data;
  }

  // Galería: las fotos de `product_images`; si no hay filas, la foto principal (`image_path`) como respaldo.
  const imagenes = await obtenerImagenesProducto(producto.id);
  if (!imagenes.ok) return <DatosNoDisponibles href={`/producto/${encodeURIComponent(slug)}`} />;
  const fotos: FotoGaleria[] = [];
  const rutas = imagenes.data.length > 0 ? imagenes.data : producto.image_path ? [{ path: producto.image_path, alt_text: null, sort_order: 0 }] : [];
  for (const imagen of rutas) {
    const url = urlImagenProducto(imagen.path);
    if (url) fotos.push({ url, alt: imagen.alt_text?.trim() || producto.name });
  }

  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;
  const datosEditoriales = [
    { etiqueta: "Autor", valor: producto.author },
    { etiqueta: "Editorial", valor: producto.publisher },
    { etiqueta: "ISBN", valor: producto.isbn },
  ].filter((dato) => dato.valor);

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:py-8">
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
