"use client";

import { useRef, useState, useTransition } from "react";
import { cambiarContrasenaAction } from "@/app/admin/(acceso)/cambiar-contrasena/actions";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO, mensajeCambioContrasena } from "@/lib/content/admin";
import { validarCambioContrasena } from "@/lib/validations/admin";

const ORDEN_CAMPOS = ["nueva", "repeticion"];

/**
 * Cambio obligatorio de contraseña. Recuerda si el servidor respondió `cambio-no-registrado` (la contraseña nueva ya quedó
 * guardada pero no se pudo terminar el cambio): si después reenvía la misma, Auth responde `same_password` y el texto tiene
 * que explicar eso, no hablar de "la temporal".
 */
export function FormularioCambioContrasena() {
  const [enviando, iniciarEnvio] = useTransition();
  const [nueva, setNueva] = useState("");
  const [repeticion, setRepeticion] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [huboCambioSinRegistrar, setHuboCambioSinRegistrar] = useState(false);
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

    const entrada = { nueva, repeticion };
    const previa = validarCambioContrasena(entrada);
    if (!previa.ok) {
      setErrores(previa.errores);
      enfocarPrimerError(previa.errores);
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        const resultado = await cambiarContrasenaAction(entrada);
        if (resultado.tipo === "campos") {
          setErrores(resultado.errores);
          enfocarPrimerError(resultado.errores);
        } else if (resultado.tipo === "redirigir") {
          window.location.assign(resultado.destino);
        } else if (resultado.tipo === "error") {
          if (resultado.codigo === "cambio-no-registrado") setHuboCambioSinRegistrar(true);
          if (resultado.codigo === "same_password") {
            setErrores({ nueva: mensajeCambioContrasena("same_password", huboCambioSinRegistrar) });
            document.getElementById("nueva")?.focus();
          } else {
            setMensaje(resultado.mensaje);
          }
        }
        // En éxito la acción redirige al inicio con el aviso.
      } catch {
        setMensaje(MENSAJE_ERROR_GENERICO);
      }
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-5" aria-label="Elegir una nueva contraseña">
      {mensaje ? (
        <div ref={resumen} role="alert" tabIndex={-1} className="rounded-lg border border-accent-foreground bg-accent p-4 font-semibold text-accent-foreground">
          {mensaje}
        </div>
      ) : null}

      <CampoFormulario
        id="nueva"
        etiqueta="Nueva contraseña"
        ayuda="Al menos 8 caracteres y distinta de la temporal."
        tipo="password"
        valor={nueva}
        onCambiar={setNueva}
        error={errores.nueva}
        autoComplete="new-password"
      />
      <CampoFormulario
        id="repeticion"
        etiqueta="Repetí la nueva contraseña"
        tipo="password"
        valor={repeticion}
        onCambiar={setRepeticion}
        error={errores.repeticion}
        autoComplete="new-password"
      />

      <button
        type="submit"
        disabled={enviando}
        className="rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Guardar contraseña"}
      </button>
    </form>
  );
}
