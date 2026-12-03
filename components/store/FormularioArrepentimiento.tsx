"use client";

import { useRef, useState, useTransition } from "react";
import { registrarArrepentimientoAction } from "@/app/(store)/arrepentimiento/actions";
import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { CampoTrampa } from "@/components/shared/CampoTrampa";
import { MENSAJE_ERROR_AMIGABLE } from "@/lib/content/compra";
import { CAMPO_TRAMPA, LARGOS_MAXIMOS } from "@/lib/validations/campos";
import { validarArrepentimiento } from "@/lib/validations/arrepentimiento";

type Constancia = { codigo: string; urlWhatsApp: string | null };

const ORDEN_CAMPOS = ["numeroPedido", "email", "motivo"];

/** Formulario del botón de arrepentimiento: guarda la solicitud y muestra el código de constancia. */
export function FormularioArrepentimiento() {
  const [enviando, iniciarEnvio] = useTransition();
  const [numeroPedido, setNumeroPedido] = useState("");
  const [email, setEmail] = useState("");
  const [motivo, setMotivo] = useState("");
  const [trampa, setTrampa] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensajeGeneral, setMensajeGeneral] = useState<string | null>(null);
  const [constancia, setConstancia] = useState<Constancia | null>(null);
  const resumen = useRef<HTMLDivElement>(null);

  function enfocarPrimerError(mapa: Record<string, string>) {
    const primero = ORDEN_CAMPOS.find((campo) => mapa[campo]);
    if (primero) document.getElementById(primero)?.focus();
    else resumen.current?.focus();
  }

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    setMensajeGeneral(null);

    const entrada = { numeroPedido, email, motivo, [CAMPO_TRAMPA]: trampa };
    // La validación del navegador es solo UX: el servidor valida otra vez.
    const previa = validarArrepentimiento(entrada);
    if (!previa.ok && !previa.esBot) {
      setErrores(previa.errores);
      enfocarPrimerError(previa.errores);
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        const resultado = await registrarArrepentimientoAction(entrada);
        if (resultado.tipo === "ok") {
          setConstancia({ codigo: resultado.codigo, urlWhatsApp: resultado.urlWhatsApp });
        } else if (resultado.tipo === "campos") {
          setErrores(resultado.errores);
          if (resultado.errores.general) setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
          enfocarPrimerError(resultado.errores);
        } else {
          setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
        }
      } catch {
        setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
      }
    });
  }

  if (constancia) {
    return (
      <section aria-labelledby="titulo-constancia" className="rounded-lg border border-border bg-card p-6 shadow-card">
        <h2 id="titulo-constancia" className="font-heading text-xl font-bold">
          Recibimos tu solicitud
        </h2>
        <p className="mt-2 text-muted-foreground">Guardá este código: es tu constancia.</p>
        <p data-testid="codigo-constancia" className="mt-3 select-all rounded-md bg-secondary px-4 py-3 text-center font-mono text-2xl font-bold tracking-widest">
          {constancia.codigo}
        </p>
        {constancia.urlWhatsApp ? (
          <div className="mt-4">
            <BotonWhatsApp url={constancia.urlWhatsApp}>Avisarnos por WhatsApp</BotonWhatsApp>
          </div>
        ) : null}
      </section>
    );
  }

  const hayErroresDeCampos = Object.keys(errores).some((campo) => ORDEN_CAMPOS.includes(campo));

  return (
    <form onSubmit={enviar} noValidate className="relative flex flex-col gap-5">
      {hayErroresDeCampos || mensajeGeneral ? (
        <div ref={resumen} role="alert" tabIndex={-1} className="rounded-lg border border-accent-foreground bg-accent p-4 font-semibold text-accent-foreground">
          {mensajeGeneral ?? "Revisá los datos marcados e intentá nuevamente."}
        </div>
      ) : null}

      <CampoFormulario
        id="numeroPedido"
        etiqueta="Número de pedido"
        ayuda="Por ejemplo, LB-1001."
        valor={numeroPedido}
        onCambiar={setNumeroPedido}
        error={errores.numeroPedido}
      />
      <CampoFormulario
        id="email"
        etiqueta="Email con el que compraste"
        tipo="email"
        inputMode="email"
        valor={email}
        onCambiar={setEmail}
        error={errores.email}
        autoComplete="email"
      />
      <CampoFormulario
        id="motivo"
        etiqueta="Motivo"
        opcional
        multilinea
        maxLength={LARGOS_MAXIMOS.motivo + 100}
        valor={motivo}
        onCambiar={setMotivo}
        error={errores.motivo}
      />

      <CampoTrampa valor={trampa} onCambiar={setTrampa} />

      <button
        type="submit"
        disabled={enviando}
        className="self-start rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {enviando ? "Enviando…" : "Enviar solicitud"}
      </button>
    </form>
  );
}
