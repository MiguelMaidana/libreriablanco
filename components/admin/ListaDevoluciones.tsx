"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { marcarDevolucionHechaAction } from "@/app/admin/(panel)/devoluciones/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { formatearPrecio } from "@/utils/formato";

import type { DevolucionListaAdmin } from "@/types/admin-pedidos";

type Props = { estado: "PENDING" | "DONE"; items: DevolucionListaAdmin[]; total: number; pagina: number; totalPaginas: number; puedeGestionar: boolean };
const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

export function BotonCierre({ pendiente, referencia }: { pendiente: boolean; referencia: string }) {
  return <button type="submit" disabled={pendiente || !referencia.trim()} className={CLASE_ACCION}>Marcar como hecha</button>;
}

export function ListaDevoluciones({ estado, items, total, pagina, totalPaginas, puedeGestionar }: Props) {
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
  const hechas = estado === "DONE";
  const filtro = hechas ? "hechas" : "pendientes";
  const enlace = (numero: number) => "/admin/devoluciones?estado=" + filtro + "&pagina=" + numero;
  return (
    <main className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <h1 className="font-heading text-2xl font-bold">Devoluciones {filtro}</h1>
        <nav aria-label="Estado de devoluciones" className="flex gap-2">
          <Link href="/admin/devoluciones" aria-current={!hechas ? "page" : undefined} className={hechas ? CLASE_ACCION : CLASE_ACCION_PRIMARIA}>Pendientes</Link>
          <Link href="/admin/devoluciones?estado=hechas" aria-current={hechas ? "page" : undefined} className={hechas ? CLASE_ACCION_PRIMARIA : CLASE_ACCION}>Hechas</Link>
        </nav>
        <p className="text-sm text-muted-foreground">Total: {total}. {!hechas && "Las devoluciones de Mercado Pago pueden cerrarse al recibir confirmación completa."}</p>
      </header>
      {mensaje && <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin>}
      {items.length ? (
        <ul className="flex flex-col gap-3">
          {items.map(item => (
            <li key={item.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0 break-words">
                <Link href={"/admin/pedidos/" + item.pedidoId} className="font-semibold underline">Pedido {item.numero}</Link>
                <p>{item.cliente}</p>
                <p>{formatearPrecio(item.importe)} · {item.medioPago === "MERCADO_PAGO" ? "Mercado Pago" : "Transferencia"}</p>
                <p className="text-sm text-muted-foreground">Registrada {fecha.format(new Date(item.creadaEn))}</p>
              </div>
              {hechas ? (
                <div className="min-w-0 break-words md:max-w-[55%]">
                  <p>Completada: {item.completadaEn && fecha.format(new Date(item.completadaEn))} · {item.origen === "MERCADO_PAGO" ? "Mercado Pago" : item.completadaPor}</p>
                  <p className="break-all">Referencia: {item.referencia}</p>
                </div>
              ) : puedeGestionar && (
                <form onSubmit={event => { event.preventDefault(); completar(item.id); }} className="flex flex-col gap-2 md:max-w-sm">
                  <label htmlFor={"referencia-" + item.id} className="text-sm font-semibold">Referencia de devolución (obligatoria)</label>
                  <input id={"referencia-" + item.id} aria-describedby={"ayuda-" + item.id} required maxLength={200}
                    value={referencias[item.id] ?? ""} onChange={event => setReferencias({ ...referencias, [item.id]: event.target.value })}
                    className="min-w-0 rounded-md border border-input bg-background p-2" />
                  <p id={"ayuda-" + item.id} className="text-sm text-muted-foreground">
                    Ingresá el número de operación de la transferencia o de la devolución en Mercado Pago para habilitar el botón.
                  </p>
                  <BotonCierre pendiente={pendiente} referencia={referencias[item.id] ?? ""} />
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-border bg-card p-5">No hay devoluciones {filtro}.</p>}
      {totalPaginas > 1 && (
        <nav aria-label="Páginas de devoluciones" className="flex flex-wrap items-center gap-3">
          {pagina > 1 && <Link className={CLASE_ACCION} href={enlace(pagina - 1)}>Anterior</Link>}
          <span>Página {pagina} de {totalPaginas}</span>
          {pagina < totalPaginas && <Link className={CLASE_ACCION} href={enlace(pagina + 1)}>Siguiente</Link>}
        </nav>
      )}
    </main>
  );
}
