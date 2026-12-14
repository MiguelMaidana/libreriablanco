import { ResumenFiscal, urlFiscal } from "@/components/admin/ResumenFiscal";
import { revisionesFiscales } from "@/services/control-fiscal";
import { estados, filtroFiscal, type Parametros } from "@/lib/validations/control-fiscal";
import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { listarFacturas, listarPedidosPendientesFacturacion } from "@/services/admin-facturas-datos";
import { formatearPrecio } from "@/utils/formato";

export const metadata: Metadata = { title: "Facturación" };

type Props = { searchParams: Promise<Parametros> };

function leerPagina(valor: string | string[] | undefined): number {
  const numero = Number(Array.isArray(valor) ? valor[0] : valor ?? "1");
  return Number.isSafeInteger(numero) && numero > 0 ? numero : 1;
}

export default async function FacturasPage({ searchParams }: Props) {
  const contexto = await exigirPermiso("INVOICES", "VIEW");
  if (!contexto) return <SinPermiso />;
  const parametros = await searchParams;
  const filtro = filtroFiscal(parametros);
  const revisiones = await revisionesFiscales();
  let facturas: Awaited<ReturnType<typeof listarFacturas>> = null;
  let pendientes: Awaited<ReturnType<typeof listarPedidosPendientesFacturacion>> = null;
  try {
    [facturas, pendientes] = await Promise.all([
      listarFacturas(),
      listarPedidosPendientesFacturacion(leerPagina(parametros.pendientesPagina)),
    ]);
  } catch {
    facturas = null;
    pendientes = null;
  }
  if (facturas === null || pendientes === null) return <AvisoAdmin tipo="error">No pudimos leer la información fiscal en este momento.</AvisoAdmin>;
  return <div className="flex flex-col gap-8"><div><h1 className="font-heading text-2xl font-bold">Facturación</h1><p className="mt-1 text-muted-foreground">Consulta privada de comprobantes y estado fiscal.</p></div>
    {!revisiones ? <AvisoAdmin tipo="error">No pudimos consultar las revisiones pendientes.</AvisoAdmin> :
      revisiones.length > 0 && <section aria-labelledby="doble-comprobante" className="rounded-lg border-2 border-destructive p-4">
        <h2 id="doble-comprobante" className="font-bold">{estados.review}</h2>
        <p>ARCA autorizó estos pedidos después del registro manual. Incluye todos los períodos.</p>
        <ul>{revisiones.map(p => <li key={p.id}><Link className="inline-flex min-h-11 items-center underline"
          href={"/admin/facturas/" + p.id}>Revisar pedido {p.numero}</Link></li>)}</ul>
      </section>}
    <ResumenFiscal filtro={filtro} pendientes={pendientes.pagina} />
    <section aria-labelledby="pendientes-de-facturar">
      <div className="mb-3"><h2 id="pendientes-de-facturar" className="font-heading text-xl font-bold">Pendientes de facturar</h2>
        <p className="mt-1 text-sm text-muted-foreground">Esta lista es informativa. Facturar es opcional y no se emiten comprobantes automáticamente.</p></div>
      {pendientes.items.length === 0 ? <p className="rounded-lg border border-border bg-card p-5 text-muted-foreground">No hay pedidos pendientes de facturar.</p> : <>
        <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full min-w-[620px] text-left text-sm"><caption className="sr-only">Pedidos pendientes de facturar</caption><thead><tr className="border-b border-border"><th className="p-3">Pedido</th><th className="p-3">Fecha de pago</th><th className="p-3">Total</th><th className="p-3">Tipo estimado</th><th className="p-3"><span className="sr-only">Acción</span></th></tr></thead><tbody>{pendientes.items.map((pedido) => <tr key={pedido.orderId} className="border-b border-border last:border-0"><td className="p-3 font-semibold">{pedido.orderNumber}</td><td className="p-3"><time dateTime={pedido.paymentConfirmedAt}>{new Date(pedido.paymentConfirmedAt).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}</time></td><td className="p-3">{formatearPrecio(pedido.total)}</td><td className="p-3">{pedido.tipoComprobante ?? "No calculable"}</td><td className="p-3"><Link className="inline-flex min-h-11 items-center font-semibold text-primary underline" href={`/admin/facturas/${pedido.orderId}`}>Previsualizar factura</Link></td></tr>)}</tbody></table></div>
        {pendientes.totalPaginas > 1 ? <nav aria-label="Paginación de pedidos pendientes" className="mt-4 flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Página {pendientes.pagina} de {pendientes.totalPaginas} · {pendientes.total} pedidos</span><div className="flex gap-2">{pendientes.pagina > 1 ? <Link className="inline-flex min-h-11 items-center rounded-lg border border-border px-3" href={urlFiscal(filtro, pendientes.pagina - 1) + "#pendientes-de-facturar"}>Anterior</Link> : null}{pendientes.pagina < pendientes.totalPaginas ? <Link className="inline-flex min-h-11 items-center rounded-lg border border-border px-3" href={urlFiscal(filtro, pendientes.pagina + 1) + "#pendientes-de-facturar"}>Siguiente</Link> : null}</div></nav> : null}
      </>}
    </section>
    <section aria-labelledby="comprobantes-emitidos"><h2 id="comprobantes-emitidos" className="mb-3 font-heading text-xl font-bold">Comprobantes emitidos</h2>
      {facturas.length === 0 ? <p className="rounded-lg border border-border bg-card p-5 text-muted-foreground">Todavía no se emitió ningún comprobante.</p> :
        <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full min-w-[640px] text-left text-sm"><caption className="sr-only">Comprobantes fiscales registrados</caption><thead><tr className="border-b border-border"><th className="p-3">Pedido</th><th className="p-3">Estado</th><th className="p-3">Comprobante</th><th className="p-3">Total</th><th className="p-3">CAE</th><th className="p-3"><span className="sr-only">Acción</span></th></tr></thead><tbody>{facturas.map((factura) => <tr key={factura.orderId} className="border-b border-border last:border-0"><td className="p-3 font-semibold">{factura.orderNumber}</td><td className="p-3">{factura.status.replaceAll("_", " ")}</td><td className="p-3">{factura.numero ? `${factura.tipo} ${String(factura.puntoVenta).padStart(5,"0")}-${String(factura.numero).padStart(8,"0")}` : "—"}</td><td className="p-3">{formatearPrecio(factura.total)}</td><td className="p-3">{factura.cae ?? "—"}</td><td className="p-3"><Link className="inline-flex min-h-11 items-center font-semibold text-primary underline" href={`/admin/facturas/${factura.orderId}`}>Abrir fiscal</Link></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
