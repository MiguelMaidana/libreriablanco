import type { Metadata } from "next";
import Link from "next/link";
import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { FiltrosTienda } from "@/components/store/FiltrosTienda";
import { Paginacion } from "@/components/store/Paginacion";
import { TarjetaProducto } from "@/components/store/TarjetaProducto";
import { buscarProductos, obtenerCategorias } from "@/services/catalogo";
import { obtenerConfiguracion } from "@/services/configuracion";
import { textoCantidadProductos } from "@/utils/formato";
import { leerParametrosTienda, type SearchParamsCrudos } from "@/utils/tienda-params";
import { armarUrlWhatsApp, esNumeroWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

export const metadata: Metadata = {
  title: "Tienda",
  description: "Catálogo de Librería Blanco: cuadernos, escritura, papelería, arte, mochilas, agendas y libros.",
};

export default async function TiendaPage({ searchParams }: { searchParams: Promise<SearchParamsCrudos> }) {
  const crudos = await searchParams;
  const [config, categorias] = await Promise.all([obtenerConfiguracion(), obtenerCategorias()]);
  if (!config.ok || !categorias.ok) return <DatosNoDisponibles href="/tienda" />;

  const params = leerParametrosTienda(
    crudos,
    categorias.data.map((categoria) => categoria.slug),
  );
  const resultado = await buscarProductos(params);
  if (!resultado.ok) return <DatosNoDisponibles href="/tienda" />;

  const { productos, total, pagina, totalPaginas } = resultado.data;
  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;
  const urlWhatsApp = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaGeneral(config.data.whatsapp_general_template));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Tienda</h1>

      <div className="mt-5">
        <FiltrosTienda params={params} categorias={categorias.data} />
      </div>

      <p data-testid="contador" aria-live="polite" className="mt-6 font-semibold text-muted-foreground">
        {textoCantidadProductos(total)}
      </p>

      {productos.length > 0 ? (
        <>
          <h2 className="sr-only">Productos</h2>
          <ul className="mt-4 grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
            {productos.map((producto) => (
              <li key={producto.id}>
                <TarjetaProducto producto={producto} />
              </li>
            ))}
          </ul>
          <Paginacion actual={pagina} total={totalPaginas} params={params} />
        </>
      ) : (
        <section aria-labelledby="titulo-sin-resultados" className="mt-6 rounded-lg border border-border bg-card p-8 text-center shadow-card">
          <h2 id="titulo-sin-resultados" className="font-heading text-xl font-bold">
            {params.q ? `No encontramos productos para «${params.q}»` : "No encontramos productos con esos filtros"}
          </h2>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/tienda" className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90">
              Ver todos los productos
            </Link>
            <BotonWhatsApp url={urlWhatsApp}>Consultanos por WhatsApp</BotonWhatsApp>
          </div>
        </section>
      )}
    </div>
  );
}
