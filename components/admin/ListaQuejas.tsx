"use client";
import { useActionState } from "react";
import { reenviar, responder } from "@/app/admin/(panel)/quejas/actions";
import type { Queja, Recibo } from "@/types/legales";
import { fechaArgentina } from "@/utils/dias-habiles";

const horaArgentina = (fecha: string) =>
  new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(fecha));
const estados = {
  pending: "Pendiente",
  sending: "En proceso",
  failed: "Fallido",
  accepted: "Aceptado por el proveedor",
  uncertain: "Incierto",
};
export function EstadoRecibo({
  recibo,
  editar,
  accion,
}: {
  recibo?: Recibo | null;
  editar: boolean;
  accion: typeof reenviar;
}) {
  const [mensaje, enviar, ocupado] = useActionState(accion, "");
  if (!recibo) return <p>Solicitud anterior al registro de constancias por correo.</p>;
  const verificar = recibo.state === "sending" || recibo.state === "uncertain";
  return (
    <div className="my-2 text-sm">
      <p>
        Constancia por correo · {estados[recibo.state]} · {horaArgentina(recibo.updated_at)}
      </p>
      {editar && recibo.state !== "accepted" && (
        <form action={enviar} className="grid gap-2">
          <input type="hidden" name="id" value={recibo.id} />
          <input type="hidden" name="version" value={recibo.attempt} />
          {verificar && (
            <label>
              <input required type="checkbox" name="checked" /> Verifiqué que el proveedor no aceptó
              el envío.
            </label>
          )}
          {["sending", "pending"].includes(recibo.state) && (
            <p>Si pasan cinco minutos sin cambios, podés reintentar.</p>
          )}
          <button
            disabled={ocupado}
            className="min-h-11 justify-self-start font-semibold underline"
          >
            Reenviar constancia
          </button>
        </form>
      )}
      <p role="status">{mensaje}</p>
    </div>
  );
}

function Respuesta({ q }: { q: Queja }) {
  const [mensaje, accion, pendiente] = useActionState(responder, "");
  return (
    <form action={accion} className="grid gap-2">
      <input type="hidden" name="id" value={q.id} />
      <input type="hidden" name="version" value={q.version} />
      <label>
        Respuesta enviada por correo (hora argentina){" "}
        <input className="border p-2" type="datetime-local" step="1" name="at" required />
      </label>
      <button
        className="justify-self-start rounded bg-primary p-3 text-primary-foreground"
        disabled={pendiente}
      >
        Registrar respuesta
      </button>
      <p role="status">{mensaje}</p>
    </form>
  );
}
type Item = Queja & { plazo: { fecha: string; provisional: boolean } };
export function ListaQuejas({ items, editar }: { items: Item[]; editar: boolean }) {
  if (!items.length) return <p>No hay presentaciones.</p>;
  return items.map((q) => (
    <article
      key={q.id}
      className="space-y-2 rounded-xl border bg-card p-4 [overflow-wrap:anywhere]"
    >
      <h2 className="font-bold">
        {q.full_name} · {horaArgentina(q.created_at)}
      </h2>
      <p>
        {q.replied_at
          ? "Respondida el " + horaArgentina(q.replied_at)
          : q.plazo.fecha < fechaArgentina(new Date().toISOString())
            ? "Vencida"
            : "Pendiente"}{" "}
        · Vencimiento {q.plazo.fecha}
      </p>
      {q.plazo.provisional && (
        <strong>Fecha provisional. Revisá la cobertura del calendario en Configuración.</strong>
      )}
      <details>
        <summary className="cursor-pointer underline">Ver presentación</summary>
        <p>
          Documento {q.document} · {q.phone} · {q.email}
        </p>
        <p className="whitespace-pre-wrap py-3">{q.message}</p>
        {editar && !q.replied_at && <Respuesta q={q} />}
      </details>
      <EstadoRecibo recibo={q.legal_receipts} editar={editar} accion={reenviar} />
    </article>
  ));
}
