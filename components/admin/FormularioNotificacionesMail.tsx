"use client";

import { useState, useTransition } from "react";
import { guardarNotificacionesMailAction } from "@/app/admin/(panel)/configuracion/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import type { ConfiguracionNotificacionesMail } from "@/types/notificaciones-mail";

type Props = { inicial: ConfiguracionNotificacionesMail; puedeEditar: boolean };

export function FormularioNotificacionesMail({ inicial, puedeEditar }: Props) {
  const [datos, setDatos] = useState(inicial);
  const [guardados, setGuardados] = useState(inicial);
  const [pendiente, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const sucio = JSON.stringify(datos) !== JSON.stringify(guardados);

  function guardar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensaje(null);
    iniciar(async () => {
      const resultado = await guardarNotificacionesMailAction(datos);
      if (!resultado.ok) { setMensaje({ ok: false, texto: resultado.mensaje }); return; }
      const siguiente = { ...datos, version: resultado.version };
      setDatos(siguiente);
      setGuardados(siguiente);
      setMensaje({ ok: true, texto: resultado.mensaje });
    });
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card md:p-5" aria-labelledby="titulo-notificaciones-mail">
      <h2 id="titulo-notificaciones-mail" className="font-heading text-lg font-bold">Notificaciones por email</h2>
      <p className="text-sm text-muted-foreground">La casilla de avisos es privada. Si queda vacía, se usa el email público del comercio.</p>
      {mensaje ? <AvisoAdmin tipo={mensaje.ok ? "exito" : "error"}>{mensaje.texto}</AvisoAdmin> : null}
      <fieldset disabled={!puedeEditar || pendiente} className="flex flex-col gap-4 border-0 p-0">
        <CampoFormulario id="mail-notification-email" etiqueta="Casilla privada para avisos de pedidos" tipo="email" valor={datos.notificationEmail ?? ""}
          opcional ayuda="Vacía: usa el email público de contacto. No se muestra en la tienda."
          onCambiar={(notificationEmail) => setDatos((actual) => ({ ...actual, notificationEmail: notificationEmail || null }))} />
        <CampoFormulario id="mail-sender-email" etiqueta="Remitente" tipo="email" valor={datos.senderEmail}
          ayuda="El dominio debe estar verificado en Resend para enviar al cliente."
          onCambiar={(senderEmail) => setDatos((actual) => ({ ...actual, senderEmail }))} />
        <label htmlFor="mail-customer-enabled" className="flex min-h-11 items-center gap-3 font-semibold">
          <input id="mail-customer-enabled" type="checkbox" checked={datos.customerEmailEnabled}
            onChange={(evento) => setDatos((actual) => ({ ...actual, customerEmailEnabled: evento.target.checked }))} className="size-5" />
          Enviar resumen e instrucciones de compra al cliente
        </label>
        <p className="text-sm text-muted-foreground">Empieza apagado. Activá este envío solo después de verificar el dominio y remitente en Resend.</p>
      </fieldset>
      {puedeEditar ? <button type="submit" disabled={pendiente || !sucio} className={`${CLASE_ACCION_PRIMARIA} self-start`}>{pendiente ? "Guardando…" : "Guardar notificaciones"}</button> : null}
    </form>
  );
}
