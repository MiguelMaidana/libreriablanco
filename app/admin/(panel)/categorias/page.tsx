import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaCategorias } from "@/components/admin/ListaCategorias";
import { CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { MENSAJE_CATEGORIA_GUARDADA } from "@/lib/content/catalogo-admin";
import { listarCategoriasAdmin } from "@/services/admin-catalogo-datos";

export const metadata: Metadata = { title: "Categorías" };

export default async function PaginaCategorias({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  const contexto = await exigirPermiso("CATEGORIES", "VIEW");
  if (!contexto) return <SinPermiso />;

  const { aviso } = await searchParams;
  const categorias = await listarCategoriasAdmin();
  const puedeCrear = contexto.permisos.has("CATEGORIES:CREATE");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">Categorías</h1>
        {puedeCrear ? (
          <Link href="/admin/categorias/nuevo" className={CLASE_ACCION_PRIMARIA}>
            Agregar categoría
          </Link>
        ) : null}
      </div>
      {aviso === "categoria-guardada" ? <AvisoAdmin tipo="exito">{MENSAJE_CATEGORIA_GUARDADA}</AvisoAdmin> : null}
      {categorias.ok ? (
        <ListaCategorias categorias={categorias.data} permisos={contexto.permisos} />
      ) : (
        <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>
      )}
    </div>
  );
}
