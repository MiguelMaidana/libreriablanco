"use client";

import { useRef, useState, useTransition } from "react";
import { ingresarAction } from "@/app/admin/(acceso)/login/actions";
import { CampoContrasena } from "@/components/admin/CampoContrasena";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { validarLogin } from "@/lib/validations/admin";

const ORDEN_CAMPOS = ["email", "contrasena"];

/** Formulario de ingreso: validación previa (UX) con el mismo esquema que el servidor, que valida otra vez. */
export function FormularioLogin({ mensajeInicial }: { mensajeInicial: string | null }) {
  const [enviando, iniciarEnvio] = useTransition();
  const [email, setEmail] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<string | null>(mensajeInicial);
  const resumen = useRef<HTMLDivElement>(null);

  function enfocarPrimerError(mapa: Record<string, string>) {
    const primero = ORDEN_CAMPOS.find((campo) => mapa[campo]);
    if (primero) document.getElementById(primero)?.focus();
    else resumen.current?.focus();
  }

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    setMensaje(null);

    const entrada = { email, contrasena };
    const previa = validarLogin(entrada);
    if (!previa.ok) {
      setErrores(previa.errores);
      enfocarPrimerError(previa.errores);
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        const resultado = await ingresarAction(entrada);
        if (resultado.tipo === "campos") {
          setErrores(resultado.errores);
          enfocarPrimerError(resultado.errores);
        } else if (resultado.tipo === "redirigir") {
          window.location.assign(resultado.destino);
        } else if (resultado.tipo === "error") {
          setMensaje(resultado.mensaje);
        }
      } catch {
        // El redirect de una Server Action lo resuelve Next sin lanzar; cualquier otra falla se muestra con texto amigable.
        setMensaje(MENSAJE_ERROR_GENERICO);
      }
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-5" aria-label="Ingresar al panel">
      {mensaje ? (
        <div ref={resumen} role="alert" tabIndex={-1} className="rounded-lg border border-accent-foreground bg-accent p-4 font-semibold text-accent-foreground">
          {mensaje}
        </div>
      ) : null}

      <CampoFormulario
        id="email"
        etiqueta="Email"
        tipo="email"
        inputMode="email"
        valor={email}
        onCambiar={setEmail}
        error={errores.email}
        autoComplete="username"
      />
      <CampoContrasena
        id="contrasena"
        etiqueta="Contraseña"
        valor={contrasena}
        onCambiar={setContrasena}
        error={errores.contrasena}
        autoComplete="current-password"
      />

      <button
        type="submit"
        disabled={enviando}
        className="rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
      >
        {enviando ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
