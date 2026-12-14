import { recibosDeRetiro } from "@/services/legales-datos";
import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaArrepentimientos } from "@/components/admin/ListaArrepentimientos";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarArrepentimientos } from "@/services/admin-pedidos";

export const metadata: Metadata = { title: "Solicitudes de arrepentimiento" };

type Parametros = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<Parametros> };

function valorUnico(valor: string | string[] | undefined): string { return Array.isArray(valor) ? valor[0] ?? "" : valor ?? ""; }

export default async function PaginaArrepentimientos({ searchParams }: Props) {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const parametros = await searchParams;
  const estadoSolicitado = valorUnico(parametros.estado);
  const estadosPermitidos = ["PENDING", "ATTENDED", "todos"] as const;
  const estado = estadosPermitidos.includes(estadoSolicitado as (typeof estadosPermitidos)[number]) ? estadoSolicitado as (typeof estadosPermitidos)[number] : "PENDING";
  const consulta = valorUnico(parametros.consulta).trim().slice(0, 120);
  const numeroPagina = Number(valorUnico(parametros.pagina));
  const pagina = Number.isSafeInteger(numeroPagina) && numeroPagina > 0 ? numeroPagina : 1;
  const resultado = await cargarArrepentimientos({ estado, consulta, pagina });
  const recibos=resultado.ok?await recibosDeRetiro(resultado.data.items.map(s=>s.id)).catch(()=>null):{};
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold">Solicitudes de arrepentimiento</h1>
      {resultado.ok ? <ListaArrepentimientos recibos={recibos} solicitudes={resultado.data.items} total={resultado.data.total} totalPaginas={resultado.data.totalPaginas} pagina={resultado.data.pagina} estado={estado} consulta={consulta} puedeAtender={contexto.permisos.has("ORDERS:EDIT")} /> : <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>}
    </div>
  );
}
