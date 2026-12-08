import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaClientes } from "@/components/admin/ListaClientes";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarClientes } from "@/services/admin-pedidos";

export const metadata: Metadata = { title: "Clientes" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
function valorUnico(valor: string | string[] | undefined): string { return Array.isArray(valor) ? valor[0] ?? "" : valor ?? ""; }

export default async function PaginaClientes({ searchParams }: Props) {
  const contexto = await exigirPermiso("CUSTOMERS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const parametros = await searchParams;
  const consulta = valorUnico(parametros.consulta).slice(0, 120);
  const paginaSolicitada = Number(valorUnico(parametros.pagina));
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0 ? paginaSolicitada : 1;
  const resultado = await cargarClientes(consulta, pagina);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold">Clientes</h1>
      {resultado.ok ? <ListaClientes items={resultado.data.items} total={resultado.data.total} consulta={consulta} pagina={pagina} /> : <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>}
    </div>
  );
}
