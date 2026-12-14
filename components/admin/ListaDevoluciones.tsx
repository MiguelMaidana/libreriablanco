"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { marcarDevolucionHechaAction } from "@/app/admin/(panel)/devoluciones/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION } from "@/components/admin/estilos-acciones";
import { formatearPrecio } from "@/utils/formato";

type Devolucion = { id: string; pedidoId: string; numero: string; cliente: string; importe: number; medioPago: "BANK_TRANSFER" | "MERCADO_PAGO"; creadaEn: string };
type Props = { items: Devolucion[]; total: number; pagina: number; totalPaginas: number; puedeGestionar: boolean };
const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: "America/Argentina/Buenos_Aires" });

export function ListaDevoluciones({ items, total, pagina, totalPaginas, puedeGestionar }: Props) {
  const router = useRouter();
  const [referencias, setReferencias] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  function completar(id: string) {
    setMensaje(null);
    iniciar(async () => {
      const resultado = await marcarDevolucionHechaAction({ id, referencia: referencias[id] ?? "" });
      if (!resultado.ok) { setMensaje({ tipo: "error", texto: resultado.mensaje }); return; }
      setMensaje({ tipo: "exito", texto: resultado.mensaje ?? "Devolución registrada." });
      router.refresh();
    });
  }
  return <main className="flex flex-col gap-5"><header><h1 className="font-heading text-2xl font-bold">Devoluciones pendientes</h1><p className="text-sm text-muted-foreground">{total} pendiente(s). Las devoluciones de Mercado Pago pueden cerrarse al recibir confirmación completa.</p></header>
    {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
    {items.length ? <ul className="flex flex-col gap-3">{items.map((item) => <li key={item.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:flex-row md:items-center md:justify-between"><div className="flex flex-col gap-1"><Link href={`/admin/pedidos/${item.pedidoId}`} className="font-semibold underline">Pedido {item.numero}</Link><p>{item.cliente}</p><p>{formatearPrecio(item.importe)} · {item.medioPago === "MERCADO_PAGO" ? "Mercado Pago" : "Transferencia"}</p><p className="text-sm text-muted-foreground">Registrada {fecha.format(new Date(item.creadaEn))}</p></div>{puedeGestionar ? <form onSubmit={(event) => { event.preventDefault(); completar(item.id); }} className="flex flex-col gap-2 md:min-w-72"><label htmlFor={`referencia-${item.id}`} className="text-sm font-semibold">Referencia de devolución</label><input id={`referencia-${item.id}`} required maxLength={200} value={referencias[item.id] ?? ""} onChange={(event) => setReferencias({ ...referencias, [item.id]: event.target.value })} className="rounded-md border border-input bg-background p-2"/><button disabled={pendiente || !referencias[item.id]?.trim()} className={CLASE_ACCION}>Marcar como hecha</button></form> : null}</li>)}</ul> : <p className="rounded-lg border border-border bg-card p-5">No hay devoluciones pendientes.</p>}
    {totalPaginas > 1 ? <nav aria-label="Páginas de devoluciones" className="flex gap-3">{pagina > 1 ? <Link className={CLASE_ACCION} href={`/admin/devoluciones?pagina=${pagina - 1}`}>Anterior</Link> : null}<span>Página {pagina} de {totalPaginas}</span>{pagina < totalPaginas ? <Link className={CLASE_ACCION} href={`/admin/devoluciones?pagina=${pagina + 1}`}>Siguiente</Link> : null}</nav> : null}
  </main>;
}
