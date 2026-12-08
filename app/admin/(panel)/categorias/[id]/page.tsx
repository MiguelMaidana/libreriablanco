import type { Metadata } from "next";
import { AccionesCategoria } from "@/components/admin/AccionesCategoria";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { FormularioCategoria } from "@/components/admin/FormularioCategoria";
import { MensajePagina, SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { obtenerCategoriaAdmin } from "@/services/admin-catalogo-datos";
import { accionesSobreCategoria } from "@/utils/catalogo-admin-reglas";
import { esUuid } from "@/utils/texto";

export const metadata: Metadata = { title: "Categoría" };

export default async function PaginaCategoria({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPermiso("CATEGORIES", "VIEW");
  if (!contexto) return <SinPermiso />;

  const { id } = await params;
  const resultado = esUuid(id) ? await obtenerCategoriaAdmin(id) : { ok: true as const, data: null };
  if (!resultado.ok) return <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>;
  if (!resultado.data) return <MensajePagina titulo="No encontramos esa categoría" detalle="Puede que ya no exista." />;

  const categoria = resultado.data;
  const acciones = accionesSobreCategoria(contexto.permisos, categoria);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">{categoria.nombre}</h1>
        <p className="font-semibold">{categoria.activa ? "Activa" : "Deshabilitada"}</p>
      </div>
      {!acciones.editar ? <p className="text-muted-foreground">Podés ver esta categoría, pero no modificarla.</p> : null}
      <FormularioCategoria
        key={`${categoria.id}-${categoria.nombre}-${categoria.icono ?? ""}`}
        modo="editar"
        categoriaId={categoria.id}
        valorInicial={{ nombre: categoria.nombre, icono: categoria.icono ?? "" }}
        soloLectura={!acciones.editar}
      />
      <section aria-labelledby="estado-categoria" className="flex flex-col gap-2">
        <h2 id="estado-categoria" className="sr-only">
          Estado de la categoría
        </h2>
        <p className="text-sm text-muted-foreground">Productos en esta categoría: {categoria.productos}</p>
        <AccionesCategoria
          categoriaId={categoria.id}
          nombre={categoria.nombre}
          productos={categoria.productos}
          productosVisibles={categoria.productosVisibles}
          acciones={{ ...acciones, mover: false }}
          alEliminar="/admin/categorias"
        />
      </section>
    </div>
  );
}
