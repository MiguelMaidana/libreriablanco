import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { BloqueListaUtiles } from "@/components/store/BloqueListaUtiles";
import { BloqueProductos } from "@/components/store/BloqueProductos";
import { FranjaBeneficios } from "@/components/store/FranjaBeneficios";
import { GrillaCategorias } from "@/components/store/GrillaCategorias";
import { Hero } from "@/components/store/Hero";
import { obtenerBloquesInicio, obtenerCategorias } from "@/services/catalogo";
import { obtenerConfiguracion } from "@/services/configuracion";
import { esNumeroWhatsApp } from "@/utils/whatsapp";
import { imagenOpenGraphPadre, metadataPagina } from "@/lib/seo/metadatos";
import { jsonLdStore } from "@/lib/seo/json-ld";
import { JsonLd } from "@/components/seo/JsonLd";
import type { Metadata } from "next";
import type { ResolvingMetadata } from "next";
import { cache } from "react";

const leerCategorias = cache(obtenerCategorias);
const leerBloques = cache(obtenerBloquesInicio);

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const [config, categorias, bloques] = await Promise.all([obtenerConfiguracion(), leerCategorias(), leerBloques()]);
  return metadataPagina({
    entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL },
    ruta: "/",
    titulo: "Librería Blanco",
    tituloAbsoluto: true,
    descripcion: "Librería y papelería en Villa Lugano. Encontrá artículos escolares, libros, escritura, arte y más.",
    imagenGenerica: await imagenOpenGraphPadre(parent),
    noindex: !config.ok || !categorias.ok || !bloques.ok,
  });
}

export default async function InicioPage() {
  const [config, categorias, bloques] = await Promise.all([
    obtenerConfiguracion(),
    leerCategorias(),
    leerBloques(),
  ]);

  // Todo o nada: si algo falla se reemplaza todo el cuerpo por el mensaje amigable.
  if (!config.ok || !categorias.ok || !bloques.ok) {
    return <DatosNoDisponibles />;
  }

  const store = jsonLdStore(config.data);

  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;

  return (
    <>
      {store ? <JsonLd datos={store} /> : null}
      <Hero config={config.data} />
      <FranjaBeneficios />
      <GrillaCategorias categorias={categorias.data} />
      <BloqueProductos id="titulo-destacados" titulo="Destacados" productos={bloques.data.destacados} verTodoHref="/tienda" />
      <BloqueProductos id="titulo-ofertas" titulo="🔥 Ofertas" productos={bloques.data.ofertas} resaltado />
      <BloqueProductos id="titulo-novedades" titulo="✨ Novedades" productos={bloques.data.novedades} />
      <BloqueListaUtiles numeroWhatsApp={numeroWhatsApp} />
    </>
  );
}
