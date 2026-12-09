import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { BloqueListaUtiles } from "@/components/store/BloqueListaUtiles";
import { BloqueProductos } from "@/components/store/BloqueProductos";
import { FranjaBeneficios } from "@/components/store/FranjaBeneficios";
import { GrillaCategorias } from "@/components/store/GrillaCategorias";
import { Hero } from "@/components/store/Hero";
import { obtenerBloquesInicio, obtenerCategorias } from "@/services/catalogo";
import { obtenerConfiguracion } from "@/services/configuracion";
import { esNumeroWhatsApp } from "@/utils/whatsapp";
import Link from "next/link";

export default async function InicioPage() {
  const [config, categorias, bloques] = await Promise.all([
    obtenerConfiguracion(),
    obtenerCategorias(),
    obtenerBloquesInicio(),
  ]);

  // Todo o nada: si algo falla se reemplaza todo el cuerpo por el mensaje amigable.
  if (!config.ok || !categorias.ok || !bloques.ok) {
    return <><DatosNoDisponibles /><EnlaceArrepentimiento /></>;
  }

  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;

  return (
    <>
      <Hero config={config.data} />
      <FranjaBeneficios />
      <GrillaCategorias categorias={categorias.data} />
      <BloqueProductos id="titulo-destacados" titulo="Destacados" productos={bloques.data.destacados} verTodoHref="/tienda" />
      <BloqueProductos id="titulo-ofertas" titulo="🔥 Ofertas" productos={bloques.data.ofertas} resaltado />
      <BloqueProductos id="titulo-novedades" titulo="✨ Novedades" productos={bloques.data.novedades} />
      <BloqueListaUtiles numeroWhatsApp={numeroWhatsApp} />
      <EnlaceArrepentimiento />
    </>
  );
}

function EnlaceArrepentimiento() {
  return <p className="mx-auto my-8 max-w-7xl px-4 text-center"><Link href="/arrepentimiento" className="inline-flex min-h-11 items-center rounded-md border border-primary px-4 font-semibold text-primary underline">Botón de arrepentimiento</Link></p>;
}
