"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Link from "next/link";
import { EstadoRecibo } from "./ListaQuejas";
import type { Recibo } from "@/types/legales";
import { reenviarRetiro, atenderArrepentimientoAction } from "@/app/admin/(panel)/arrepentimientos/actions";
import { DialogoConfirmacion } from "./DialogoConfirmacion";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION } from "@/components/admin/estilos-acciones";
import type { SolicitudAdmin } from "@/types/admin-pedidos";

type SolicitudConPedido = SolicitudAdmin;
type Props = { recibos:Record<string,Recibo>|null; solicitudes: SolicitudConPedido[]; puedeAtender: boolean; estado: string; consulta: string; pagina: number; total: number; totalPaginas: number };

function etiquetaCotejo(solicitud: SolicitudAdmin): string {
  if (solicitud.cotejo === "coincide") return "Pedido y email coinciden";
  if (solicitud.cotejo === "discrepante") return "El pedido existe, pero el email no coincide";
  return "No encontramos el número de pedido ingresado";
}

export function ListaArrepentimientos(props: Props) {
  const { solicitudes, puedeAtender } = props;
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);
  const [notas, setNotas] = useState<Record<string, string>>({});

  const [seleccion, setSeleccion] = useState<SolicitudAdmin | null>(null);
  const vinculaPedido = seleccion?.cotejo === "coincide" && Boolean(seleccion.pedidoId);

  function atender(solicitud: SolicitudAdmin) {
    setSeleccion(null);
    setMensaje(null);
    iniciar(async () => {
      const resultado = await atenderArrepentimientoAction({ solicitudId: solicitud.id, pedidoId: vinculaPedido ? solicitud.pedidoId : null, notaInterna: notas[solicitud.id] ?? "" });
      if (!resultado.ok) {
        setMensaje({ tipo: "error", texto: resultado.mensaje });
        return;
      }
      setMensaje({ tipo: "exito", texto: resultado.mensaje ?? "La solicitud quedó atendida." });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {seleccion && <DialogoConfirmacion
        titulo={"¿Marcar como atendida la solicitud " + seleccion.codigo + "?"}
        descripcion={vinculaPedido
          ? "Se asociará al pedido " + seleccion.numeroPedidoIngresado + " porque coinciden el número y el email."
          : "No hay un cotejo válido. Se marcará como atendida sin asociarla a un pedido."}
        onCancelar={() => setSeleccion(null)}
        onConfirmar={() => atender(seleccion)}
      />}
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      <form method="get" className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filtros de arrepentimientos">
        <label className="flex flex-col gap-1 text-sm font-semibold">Estado<select name="estado" defaultValue={props.estado} className="min-h-11 rounded-md border border-input bg-background px-3 text-base"><option value="PENDING">Pendientes</option><option value="ATTENDED">Atendidas</option><option value="todos">Todas</option></select></label>
        <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">Buscar por código, número de pedido o email<input name="consulta" defaultValue={props.consulta} maxLength={120} className="min-h-11 rounded-md border border-input bg-background px-3 text-base" /></label>
        <input type="hidden" name="pagina" value="1" />
        <button type="submit" className="min-h-11 self-end rounded-lg bg-primary px-4 font-semibold text-primary-foreground">Aplicar filtros</button>
      </form>
      <p className="text-sm text-muted-foreground" aria-live="polite">{props.total === 1 ? "1 solicitud" : `${props.total} solicitudes`}</p>
      {solicitudes.length === 0 ? <p className="rounded-lg border border-border bg-card p-5 text-muted-foreground">No hay solicitudes de arrepentimiento.</p> : (
        <ul className="flex flex-col gap-4" aria-label="Solicitudes">
          {solicitudes.map((solicitud) => (
            <li key={solicitud.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold">Constancia {solicitud.codigo}</h2>
                {props.recibos ? <EstadoRecibo recibo={props.recibos[solicitud.id]} editar={puedeAtender} accion={reenviarRetiro}/> : <p>Estado de correo no disponible.</p>}
                <span className="rounded-full bg-muted px-2.5 py-1 text-sm font-semibold">{solicitud.estado === "PENDING" ? "Pendiente" : "Atendida"}</span>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div><dt className="text-sm font-semibold text-muted-foreground">Pedido indicado</dt><dd>{solicitud.numeroPedidoIngresado}</dd></div>
                <div><dt className="text-sm font-semibold text-muted-foreground">Email de la solicitud</dt><dd className="break-all">{solicitud.email}</dd></div>
                <div><dt className="text-sm font-semibold text-muted-foreground">Cotejo privado</dt><dd>{etiquetaCotejo(solicitud)}</dd></div>
                {solicitud.pedidoRevisionId ? <div><dt className="text-sm font-semibold text-muted-foreground">Revisión del pedido</dt><dd><Link className="underline underline-offset-2" href={`/admin/pedidos/${solicitud.pedidoRevisionId}${solicitud.estado === "PENDING" && solicitud.cotejo === "coincide" ? `?arrepentimiento=${encodeURIComponent(solicitud.id)}` : ""}`}>Abrir pedido {solicitud.numeroPedidoIngresado}</Link>{solicitud.estado === "PENDING" && solicitud.cotejo === "coincide" ? <span className="block text-sm text-muted-foreground">El motivo «Arrepentimiento del cliente» quedará preseleccionado al iniciar una cancelación.</span> : null}</dd></div> : null}
                <div><dt className="text-sm font-semibold text-muted-foreground">Recibida</dt><dd>{new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(solicitud.creadoEn))}</dd></div>
                {solicitud.estado === "ATTENDED" ? <><div><dt className="text-sm font-semibold text-muted-foreground">Atendida por</dt><dd>{solicitud.atendidoPor ?? "Responsable no disponible"}</dd></div><div><dt className="text-sm font-semibold text-muted-foreground">Fecha de atención</dt><dd>{solicitud.atendidoEn ? new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(solicitud.atendidoEn)) : "Sin fecha registrada"}</dd></div></> : null}
              </dl>
              {solicitud.motivo ? <p><span className="font-semibold">Motivo:</span> {solicitud.motivo}</p> : <p className="text-sm text-muted-foreground">La persona no agregó un motivo.</p>}
              {solicitud.notaInterna ? <p><span className="font-semibold">Nota interna:</span> {solicitud.notaInterna}</p> : null}
              {puedeAtender && solicitud.estado === "PENDING" ? <form onSubmit={(evento) => { evento.preventDefault(); setSeleccion(solicitud); }} className="flex flex-col gap-3">
                <label htmlFor={`nota-${solicitud.id}`} className="text-sm font-semibold">Nota interna (opcional)</label>
                <textarea id={`nota-${solicitud.id}`} value={notas[solicitud.id] ?? ""} maxLength={1000} rows={3} onChange={(evento) => setNotas((actual) => ({ ...actual, [solicitud.id]: evento.target.value }))} className="w-full rounded-md border border-input bg-background p-3 text-base" />
                <p className="text-sm text-muted-foreground">Hasta 1000 caracteres. La nota no se puede modificar luego.</p>
                <button type="submit" disabled={pendiente} className={`${CLASE_ACCION} self-start`}>Marcar como atendida</button>
              </form> : null}
            </li>
          ))}
        </ul>
      )}
      {!puedeAtender ? <p className="text-sm text-muted-foreground">Podés consultar las solicitudes, pero no atenderlas.</p> : null}
      {props.totalPaginas > 1 ? <nav aria-label="Paginación de arrepentimientos" className="flex flex-wrap items-center gap-3">{props.pagina > 1 ? <Link rel="prev" href={`/admin/arrepentimientos?estado=${encodeURIComponent(props.estado)}&consulta=${encodeURIComponent(props.consulta)}&pagina=${props.pagina - 1}`} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Anterior</Link> : null}<span>Página {props.pagina} de {props.totalPaginas}</span>{props.pagina < props.totalPaginas ? <Link rel="next" href={`/admin/arrepentimientos?estado=${encodeURIComponent(props.estado)}&consulta=${encodeURIComponent(props.consulta)}&pagina=${props.pagina + 1}`} className="min-h-11 rounded-lg border border-border px-4 py-2 font-semibold">Siguiente</Link> : null}</nav> : null}
    </div>
  );
}
