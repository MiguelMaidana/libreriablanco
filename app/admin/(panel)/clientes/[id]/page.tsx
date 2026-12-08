import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { FormularioCliente } from "@/components/admin/FormularioCliente";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarCliente } from "@/services/admin-pedidos";
import { esUuid } from "@/utils/texto";
import { formatearPrecio } from "@/utils/formato";

export const metadata: Metadata = { title: "Ficha del cliente" };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaCliente({ params, searchParams }: Props) {
  const contexto = await exigirPermiso("CUSTOMERS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const { id } = await params;
  const query = await searchParams;
  const paginaSolicitada = Number(Array.isArray(query.pagina) ? query.pagina[0] : query.pagina);
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0 ? paginaSolicitada : 1;
  if (!esUuid(id)) return <AvisoAdmin tipo="error">No encontramos al cliente. Puede que ya no exista.</AvisoAdmin>;
  const resultado = await cargarCliente(id, pagina);
  if (!resultado.ok) return <AvisoAdmin tipo="error">{resultado.codigo === "no_encontrado" ? "No encontramos al cliente. Puede que ya no exista." : MENSAJE_ERROR_GENERICO}</AvisoAdmin>;
  const cliente = resultado.data;
  const puedeEditar = contexto.permisos.has("CUSTOMERS:EDIT");
  const pedidos = resultado.pedidosResumen;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Link href="/admin/clientes" className="self-start rounded-lg border border-border px-4 py-2 font-semibold">Volver a clientes</Link>
      <h1 className="break-words font-heading text-2xl font-bold">{cliente.nombre} {cliente.apellido}</h1>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section aria-label="Datos y edición del cliente" className="flex min-w-0 flex-col gap-4">
          <FormularioCliente
            cliente={{ id: cliente.id, nombre: cliente.nombre, apellido: cliente.apellido, email: cliente.email, telefono: cliente.telefono, version: cliente.version, documentType: cliente.documentType ?? null, documentNumber: cliente.documentNumber ?? null, taxCondition: cliente.taxCondition ?? null, businessName: cliente.businessName ?? null }}
            puedeEditar={puedeEditar}
          />
          {puedeEditar ? (
            <section className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-card md:p-5">
              <h2 className="font-heading text-lg font-bold">Datos fiscales registrados</h2>
              <p className="break-words">Tipo de documento: {cliente.documentType ?? "Sin informar"}</p>
              <p className="break-words">Número de documento: {cliente.documentNumber ?? "Sin informar"}</p>
              <p className="break-words">Condición fiscal: {cliente.taxCondition ?? "Sin informar"}</p>
              <p className="break-words">Razón social: {cliente.businessName ?? "Sin informar"}</p>
            </section>
          ) : null}
        </section>
        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card md:p-5" aria-labelledby="resumen-cliente">
            <h2 id="resumen-cliente" className="font-heading text-lg font-bold">Resumen de compras</h2>
            <p className="break-words">Compras confirmadas: {cliente.cantidadPedidos} · total: {new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(cliente.totalHistorico)}</p>
            <p className="text-sm text-muted-foreground">Los pedidos nuevos o cancelados no suman al resumen.</p>
            {cliente.historicoSinFecha ? <p className="text-sm text-muted-foreground">Hay pedidos históricos sin fecha de pago; no se incluyen en el cálculo de última compra.</p> : null}
            <p>Última compra: {cliente.ultimaCompra ? new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(cliente.ultimaCompra)) : "Sin compras con fecha registrada"}</p>
          </section>
          <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card md:p-5" aria-labelledby="pedidos-cliente">
            <h2 id="pedidos-cliente" className="font-heading text-lg font-bold">Pedidos</h2>
            {pedidos.items.length ? <ul className="flex min-w-0 flex-col gap-3" aria-label="Pedidos del cliente">{pedidos.items.map((pedido) => <li key={pedido.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4"><div className="min-w-0">{resultado.puedeVerPedidos ? <Link href={`/admin/pedidos/${pedido.id}`} className="break-words font-semibold underline underline-offset-2">Pedido {pedido.numero}</Link> : <span className="break-words font-semibold">Pedido {pedido.numero}</span>}<p className="text-sm text-muted-foreground">{etiquetaEstado(pedido.estado)} · {new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(pedido.creadoEn))}</p></div><p className="shrink-0 font-semibold">{formatearPrecio(pedido.importe)}</p></li>)}</ul> : <p className="text-muted-foreground">Este cliente todavía no tiene pedidos.</p>}
            {pedidos.totalPaginas > 1 ? <nav aria-label="Paginación del historial de pedidos" className="flex flex-wrap items-center gap-3">{pedidos.pagina > 1 ? <Link rel="prev" href={`/admin/clientes/${cliente.id}?pagina=${pedidos.pagina - 1}`} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Anterior</Link> : null}<span>Página {pedidos.pagina} de {pedidos.totalPaginas}</span>{pedidos.pagina < pedidos.totalPaginas ? <Link rel="next" href={`/admin/clientes/${cliente.id}?pagina=${pedidos.pagina + 1}`} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Siguiente</Link> : null}</nav> : null}
          </section>
        </div>
      </div>
    </div>
  );
}

function etiquetaEstado(estado: "NEW" | "CONFIRMED" | "COMPLETED" | "CANCELLED"): string {
  return { NEW: "Nuevo", CONFIRMED: "Confirmado", COMPLETED: "Finalizado", CANCELLED: "Cancelado" }[estado];
}
