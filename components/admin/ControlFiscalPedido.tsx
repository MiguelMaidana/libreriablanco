"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cambiarFiscalAction } from "@/app/admin/(panel)/facturas/[pedidoId]/actions";
import { estados, zonaFiscal } from "@/lib/validations/control-fiscal";
import type { DetalleFiscal } from "@/services/control-fiscal";

export function ControlFiscalPedido({ pedido, detalle }: { pedido: string; detalle: DetalleFiscal | null }) {
  const [destino, elegir] = useState("counter");
  const [mensaje, informar] = useState("");
  const [guardando, iniciar] = useTransition();
  const router = useRouter();
  if (!detalle) return <p role="alert">No se pudo consultar el estado fiscal.</p>;
  const { estado, version, eventos, editable } = detalle;
  const revisar = estado === "review";
  const deshacer = estado === "counter" || estado === "unbilled";
  return <section aria-labelledby="estado-fiscal" className="grid gap-3 rounded-lg border border-border bg-card p-4">
    <h2 id="estado-fiscal" className="font-heading text-lg font-bold">Estado fiscal</h2>
    {revisar ? <div role="alert" className="rounded border-2 border-destructive p-3">
      <strong>{estados.review}</strong>
      <p>ARCA autorizó la factura después del registro manual. Revisá el historial y el comprobante antes de cerrar el caso. La resolución conserva el CAE y el registro original.</p>
    </div> : <p>{estado === "C" ? "Factura C emitida" : estados[estado]}</p>}
    {editable && <form key={version} className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      if (guardando) return;
      const nota = new FormData(event.currentTarget).get("nota") ?? "";
      informar("");
      iniciar(async () => {
        try {
          informar(await cambiarFiscalAction({ pedido, version, destino: revisar ? "resolve" : deshacer ? "pending" : destino, nota }));
          router.refresh();
        } catch {
          informar("No pudimos confirmar el cambio. Actualizá la página.");
        }
      });
    }}>
      {revisar && <label>Nota de resolución (obligatoria)
        <input name="nota" required pattern=".*\S.*" maxLength={250} disabled={guardando} className="block min-h-11 w-full rounded border px-2" />
      </label>}
      {!revisar && !deshacer && <>
        <label>Resolución fiscal
          <select className="block min-h-11 w-full rounded border px-2" value={destino} disabled={guardando} onChange={e => elegir(e.target.value)}>
            <option value="counter">{estados.counter}</option><option value="unbilled">{estados.unbilled}</option>
          </select>
        </label>
        <label>{destino === "counter" ? "Número de comprobante" : "Motivo"} (opcional)
          <input key={destino} name="nota" disabled={guardando} maxLength={destino === "counter" ? 64 : 250} className="block min-h-11 w-full rounded border px-2" />
        </label>
      </>}
      <button disabled={guardando} className="min-h-11 rounded bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60">
        {guardando ? "Guardando…" : revisar ? "Resolver revisión" : deshacer ? "Deshacer y volver a Pendiente" : "Registrar estado fiscal"}
      </button>
    </form>}
    <p role="status" className="empty:hidden">{mensaje}</p>
    {eventos.length > 0 && <details><summary className="cursor-pointer">Historial fiscal</summary>
      <ol>{eventos.map((e,i) => <li key={i} className="break-words border-b py-2">
        <time dateTime={e.fecha}>{new Date(e.fecha).toLocaleString("es-AR", { timeZone: zonaFiscal })}</time>
        {" · "}{e.actor || e.actorId} · {estados[e.anterior]} → {estados[e.estado]}{e.nota && " · " + e.nota}
      </li>)}</ol>
    </details>}
  </section>;
}
