import Link from "next/link";
import type { ClienteAdmin } from "@/types/admin-pedidos";
import { formatearPrecio } from "@/utils/formato";

type Props = { items: ClienteAdmin[]; total: number; consulta: string; pagina: number };

function fecha(valor: string | null): string {
  if (!valor) return "Sin compras con fecha registrada";
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(valor));
}

function hrefPagina(consulta: string, pagina: number): string {
  const parametros = new URLSearchParams();
  if (consulta) parametros.set("consulta", consulta);
  parametros.set("pagina", String(pagina));
  return `/admin/clientes?${parametros.toString()}`;
}

export function ListaClientes({ items, total, consulta, pagina }: Props) {
  const paginas = Math.max(1, Math.ceil(total / 20));
  return (
    <>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4" aria-label="Buscar clientes">
        <label htmlFor="consulta-clientes" className="flex min-w-60 flex-1 flex-col gap-1 text-sm font-semibold">Nombre, apellido, teléfono o email</label>
        <input id="consulta-clientes" name="consulta" defaultValue={consulta} maxLength={120} className="min-h-11 min-w-60 flex-1 rounded-md border border-input bg-background px-3 text-base" />
        <input type="hidden" name="pagina" value="1" />
        <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground">Buscar</button>
      </form>
      <p className="text-sm text-muted-foreground" aria-live="polite">{total === 1 ? "1 cliente" : `${total} clientes`}</p>
      {items.length === 0 ? <p className="rounded-lg border border-border bg-card p-5 text-muted-foreground">No encontramos clientes con esa búsqueda.</p> : (
        <>
          <ul className="flex flex-col gap-3 md:hidden" aria-label="Clientes">
            {items.map((cliente) => (
              <li key={cliente.id} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-card">
                <Link href={`/admin/clientes/${cliente.id}`} className="font-semibold underline underline-offset-2">{cliente.nombre} {cliente.apellido}</Link>
                <a href={`mailto:${cliente.email}`} className="break-all underline underline-offset-2">{cliente.email}</a>
                <p>{cliente.telefono}</p>
                <p>{cliente.cantidadPedidos} {cliente.cantidadPedidos === 1 ? "pedido" : "pedidos"} · {formatearPrecio(cliente.totalHistorico)}</p>
                {cliente.historicoSinFecha ? <p className="text-sm text-muted-foreground">Hay pedidos históricos sin fecha de pago.</p> : null}
                <p className="text-sm text-muted-foreground">Última compra: {fecha(cliente.ultimaCompra)}</p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Clientes y resumen de compras</caption>
              <thead><tr className="border-b border-border text-sm text-muted-foreground"><th scope="col" className="py-2 pr-4">Cliente</th><th scope="col" className="py-2 pr-4">Email</th><th scope="col" className="py-2 pr-4">Teléfono</th><th scope="col" className="py-2 pr-4">Pedidos</th><th scope="col" className="py-2 pr-4">Total histórico</th><th scope="col" className="py-2">Última compra</th></tr></thead>
              <tbody>{items.map((cliente) => (
                <tr key={cliente.id} className="border-b border-border align-top">
                  <th scope="row" className="py-3 pr-4 font-semibold"><Link href={`/admin/clientes/${cliente.id}`} className="underline underline-offset-2">{cliente.nombre} {cliente.apellido}</Link></th>
                  <td className="break-all py-3 pr-4"><a href={`mailto:${cliente.email}`} className="underline underline-offset-2">{cliente.email}</a></td>
                  <td className="py-3 pr-4">{cliente.telefono}</td>
                  <td className="py-3 pr-4">{cliente.cantidadPedidos}{cliente.historicoSinFecha ? <span className="block text-sm text-muted-foreground">Incluye historial sin fecha</span> : null}</td>
                  <td className="py-3 pr-4">{formatearPrecio(cliente.totalHistorico)}</td>
                  <td className="py-3">{fecha(cliente.ultimaCompra)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
      {paginas > 1 ? <nav aria-label="Paginación de clientes" className="flex flex-wrap items-center gap-3">
        {pagina > 1 ? <Link rel="prev" href={hrefPagina(consulta, pagina - 1)} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Anterior</Link> : null}
        <span>Página {pagina} de {paginas}</span>
        {pagina < paginas ? <Link rel="next" href={hrefPagina(consulta, pagina + 1)} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Siguiente</Link> : null}
      </nav> : null}
    </>
  );
}
