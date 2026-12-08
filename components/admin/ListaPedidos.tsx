import Link from "next/link";
import type { EstadoPedidoAdmin, PedidoAdmin } from "@/types/admin-pedidos";
import { formatearPrecio } from "@/utils/formato";

type Props = {
  pedidos: PedidoAdmin[];
  total: number;
  consulta: string;
  estado: string;
  desde: string;
  hasta: string;
  pagina: number;
  puedeVerClientes: boolean;
};

const ETIQUETA_ESTADO: Record<EstadoPedidoAdmin, string> = {
  NEW: "Nuevo",
  CONFIRMED: "Confirmado",
  COMPLETED: "Finalizado",
  CANCELLED: "Cancelado",
};

function fecha(valor: string): string {
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(valor));
}

function hrefPagina(props: Props, pagina: number): string {
  const parametros = new URLSearchParams();
  if (props.consulta) parametros.set("consulta", props.consulta);
  if (props.estado !== "todos") parametros.set("estado", props.estado);
  if (props.desde) parametros.set("desde", props.desde);
  if (props.hasta) parametros.set("hasta", props.hasta);
  parametros.set("pagina", String(pagina));
  return `/admin/pedidos?${parametros.toString()}`;
}

function Cliente({ pedido, puedeVerClientes }: { pedido: PedidoAdmin; puedeVerClientes: boolean }) {
  const nombre = `${pedido.nombreCliente} ${pedido.apellidoCliente}`.trim();
  return puedeVerClientes ? (
    <Link href={`/admin/clientes?consulta=${encodeURIComponent(pedido.email)}`} className="underline underline-offset-2">{nombre || pedido.email}</Link>
  ) : <span>{nombre || pedido.email}</span>;
}

function ResumenPedido({ pedido, puedeVerClientes }: { pedido: PedidoAdmin; puedeVerClientes: boolean }) {
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card" data-testid="pedido">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`/admin/pedidos/${pedido.id}`} className="font-semibold underline underline-offset-2">Pedido {pedido.numero}</Link>
        <span className="rounded-full bg-muted px-2.5 py-1 text-sm font-semibold">{ETIQUETA_ESTADO[pedido.estado]}</span>
      </div>
      <Cliente pedido={pedido} puedeVerClientes={puedeVerClientes} />
      <p className="text-sm text-muted-foreground">{fecha(pedido.creadoEn)}</p>
      <p className="font-semibold">{formatearPrecio(pedido.total)}</p>
    </li>
  );
}

export function ListaPedidos(props: Props) {
  const paginas = Math.max(1, Math.ceil(props.total / 20));
  return (
    <>
      <form method="get" className="grid gap-4 rounded-lg border border-border bg-card p-4 md:grid-cols-2 xl:grid-cols-5" aria-label="Filtros de pedidos">
        <label className="flex flex-col gap-1 text-sm font-semibold xl:col-span-2">
          Buscar pedido, cliente o teléfono del pedido
          <input name="consulta" defaultValue={props.consulta} maxLength={120} className="min-h-11 rounded-md border border-input bg-background px-3 text-base" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Estado
          <select name="estado" defaultValue={props.estado} className="min-h-11 rounded-md border border-input bg-background px-3 text-base">
            <option value="todos">Todos</option>
            <option value="NEW">Nuevo</option>
            <option value="CONFIRMED">Confirmado</option>
            <option value="COMPLETED">Finalizado</option>
            <option value="CANCELLED">Cancelado</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Desde
          <input type="date" name="desde" defaultValue={props.desde} className="min-h-11 rounded-md border border-input bg-background px-3 text-base" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Hasta
          <input type="date" name="hasta" defaultValue={props.hasta} className="min-h-11 rounded-md border border-input bg-background px-3 text-base" />
        </label>
        <input type="hidden" name="pagina" value="1" />
        <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground">Aplicar filtros</button>
      </form>

      <p className="text-sm text-muted-foreground" aria-live="polite">{props.total === 1 ? "1 pedido" : `${props.total} pedidos`}</p>
      {props.pedidos.length === 0 ? (
        <p className="rounded-lg border border-border bg-card p-5 text-muted-foreground">No encontramos pedidos con esos filtros.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-3 md:hidden" aria-label="Pedidos">
            {props.pedidos.map((pedido) => <ResumenPedido key={pedido.id} pedido={pedido} puedeVerClientes={props.puedeVerClientes} />)}
          </ul>
          <div className="relative hidden min-w-0 max-w-full overflow-x-auto md:block" role="region" aria-label="Tabla de pedidos con desplazamiento horizontal" tabIndex={0}>
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">Pedidos</caption>
              <thead><tr className="border-b border-border text-sm text-muted-foreground"><th scope="col" className="py-2 pr-4">Pedido</th><th scope="col" className="py-2 pr-4">Fecha</th><th scope="col" className="py-2 pr-4">Cliente</th><th scope="col" className="py-2 pr-4">Estado</th><th scope="col" className="py-2 text-right">Total</th></tr></thead>
              <tbody>
                {props.pedidos.map((pedido) => (
                  <tr key={pedido.id} className="border-b border-border">
                    <th scope="row" className="py-3 pr-4 font-semibold"><Link href={`/admin/pedidos/${pedido.id}`} className="underline underline-offset-2">{pedido.numero}</Link></th>
                    <td className="py-3 pr-4">{fecha(pedido.creadoEn)}</td>
                    <td className="py-3 pr-4"><Cliente pedido={pedido} puedeVerClientes={props.puedeVerClientes} /></td>
                    <td className="py-3 pr-4">{ETIQUETA_ESTADO[pedido.estado]}</td>
                    <td className="py-3 text-right">{formatearPrecio(pedido.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {paginas > 1 ? (
        <nav aria-label="Paginación de pedidos" className="flex flex-wrap items-center gap-2">
          {props.pagina > 1 ? <Link rel="prev" href={hrefPagina(props, props.pagina - 1)} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Anterior</Link> : null}
          <span aria-current="page" className="px-2">Página {props.pagina} de {paginas}</span>
          {props.pagina < paginas ? <Link rel="next" href={hrefPagina(props, props.pagina + 1)} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Siguiente</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
