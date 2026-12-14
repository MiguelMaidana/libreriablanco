import Link from "next/link";
import { claves, estados, zonaFiscal, type Filtro } from "@/lib/validations/control-fiscal";
import { resumenFiscal } from "@/services/control-fiscal";
import { formatearPrecio } from "@/utils/formato";

export function urlFiscal(f: Filtro | null, pendientes: number, pagina = f?.paginaFiscal ?? 1) {
  const q = new URLSearchParams();
  if (f) {
    q.set("desde", f.desde);
    q.set("hasta", f.hasta);
    if (f.estadoFiscal) q.set("estadoFiscal", f.estadoFiscal);
    if (pagina > 1) q.set("paginaFiscal", String(pagina));
  }
  if (pendientes > 1) q.set("pendientesPagina", String(pendientes));
  return "/admin/facturas?" + q;
}

export async function ResumenFiscal({ filtro, pendientes }: { filtro: Filtro | null; pendientes: number }) {
  if (!filtro) return <p role="alert">Revisá las fechas y el filtro. <Link href="/admin/facturas" className="underline">Volver al mes actual</Link></p>;
  const datos = await resumenFiscal(filtro);
  const campo = "block min-h-11 w-full rounded border bg-card px-2";
  return <section id="control-fiscal" aria-labelledby="titulo-control" className="grid min-w-0 gap-4">
    <h2 id="titulo-control" className="font-heading text-xl font-bold">Control fiscal por fecha de cobro</h2>
    <p>Estado actual de pedidos cobrados y no cancelados. Horario de Argentina.</p>
    <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label>Desde<input type="date" name="desde" required defaultValue={filtro.desde} className={campo} /></label>
      <label>Hasta<input type="date" name="hasta" required defaultValue={filtro.hasta} className={campo} /></label>
      <label>Estado fiscal<select name="estadoFiscal" defaultValue={filtro.estadoFiscal} className={campo}>
        <option value="">Todos</option>{claves.map(k => <option key={k} value={k}>{estados[k]}</option>)}
      </select></label>
      <button className="min-h-11 self-end rounded bg-primary font-semibold text-primary-foreground">Filtrar pedidos</button>
    </form>
    {!datos || typeof datos === "string" ? <p role="alert">{datos ?? "No pudimos leer el resumen fiscal."}</p> : <>
      <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{datos.grupos.map(g =>
        <div key={g.estado} className="rounded border bg-card p-3">
          <dt>{estados[g.estado]}</dt><dd className="font-semibold">{g.cantidad} · {formatearPrecio(g.importe)}</dd>
        </div>)}</dl>
      {datos.filas.length === 0 ? <p>No hay cobros para este filtro.</p> :
        <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left">
          <caption className="sr-only">Pedidos por fecha de cobro</caption>
          <thead><tr>{["Pedido","Cobro","Estado fiscal","Total"].map(t => <th key={t} scope="col" className="p-2">{t}</th>)}</tr></thead>
          <tbody>{datos.filas.map(i => <tr key={i.id} className="border-t">
            <td className="p-2"><Link className="inline-flex min-h-11 items-center text-primary underline" href={"/admin/facturas/"+i.id}>{i.numero}</Link></td>
            <td className="p-2">{new Date(i.fecha).toLocaleDateString("es-AR",{timeZone: zonaFiscal})}</td>
            <td className="p-2">{estados[i.estado]}</td><td className="p-2">{formatearPrecio(i.total)}</td>
          </tr>)}</tbody>
        </table></div>}
      {datos.total > 25 && <nav aria-label="Páginas del control fiscal" className="flex flex-wrap justify-between gap-3">
        <span>Página {datos.pagina} de {Math.ceil(datos.total/25)} · {datos.total} pedidos</span>
        {datos.pagina>1 && <Link className="underline" href={urlFiscal(filtro, pendientes, datos.pagina-1)+"#control-fiscal"}>Anterior</Link>}
        {datos.pagina*25<datos.total && <Link className="underline" href={urlFiscal(filtro, pendientes, datos.pagina+1)+"#control-fiscal"}>Siguiente</Link>}
      </nav>}
    </>}
  </section>;
}
