"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { crearRolAction, editarRolAction } from "@/app/admin/(panel)/roles/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { MatrizPermisos } from "@/components/admin/MatrizPermisos";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { LARGO_MAXIMO_NOMBRE_ROL, validarRol } from "@/lib/validations/admin";
import type { CodigoPermiso } from "@/types/admin";
import type { ActorSerializable } from "@/utils/admin-actor";

type Props = {
  modo: "crear" | "editar";
  rolId?: string;
  valorInicial: { nombre: string; permisos: CodigoPermiso[] };
  actor: ActorSerializable;
  /** Sin edición: se muestra el rol con sus casillas apagadas y sin botones de guardado. */
  soloLectura?: boolean;
};

/** Crear o editar un rol: nombre y matriz de permisos en una pantalla, con "Guardar cambios" y "Cancelar". */
export function FormularioRol({ modo, rolId, valorInicial, actor, soloLectura = false }: Props) {
  const router = useRouter();
  const [enviando, iniciarEnvio] = useTransition();
  const [nombre, setNombre] = useState(valorInicial.nombre);
  const [permisos, setPermisos] = useState<CodigoPermiso[]>(valorInicial.permisos);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);
  const resumen = useRef<HTMLDivElement>(null);

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando || soloLectura) return;
    setMensaje(null);

    const entrada = { nombre, permisos };
    const previa = validarRol(entrada);
    if (!previa.ok) {
      setErrores(previa.errores);
      if (previa.errores.nombre) document.getElementById("nombre")?.focus();
      else resumen.current?.focus();
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        const resultado = modo === "crear" ? await crearRolAction(entrada) : await editarRolAction(rolId, entrada);
        if (resultado.tipo === "ok") {
          if (modo === "crear") {
            router.push("/admin/roles?aviso=rol-creado");
          } else {
            setMensaje({ tipo: "exito", texto: resultado.mensaje ?? "Cambios guardados." });
            router.refresh();
          }
        } else if (resultado.tipo === "campos") {
          setErrores(resultado.errores);
          if (resultado.errores.nombre) document.getElementById("nombre")?.focus();
          else resumen.current?.focus();
        } else if (resultado.tipo === "redirigir") {
          window.location.assign(resultado.destino);
        } else {
          setMensaje({ tipo: "error", texto: resultado.mensaje });
        }
      } catch {
        setMensaje({ tipo: "error", texto: MENSAJE_ERROR_GENERICO });
      }
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex max-w-3xl flex-col gap-5" aria-label={modo === "crear" ? "Crear rol" : "Editar rol"}>
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      {errores.permisos || errores.general ? (
        <div ref={resumen} tabIndex={-1}>
          <AvisoAdmin tipo="error">{errores.permisos ?? errores.general}</AvisoAdmin>
        </div>
      ) : null}

      {soloLectura ? (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="font-semibold">Nombre:</span> {valorInicial.nombre}
        </p>
      ) : (
        <CampoFormulario
          id="nombre"
          etiqueta="Nombre del rol"
          valor={nombre}
          onCambiar={setNombre}
          error={errores.nombre}
          maxLength={LARGO_MAXIMO_NOMBRE_ROL + 40}
          autoComplete="off"
        />
      )}

      <div className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-bold">Permisos</h2>
        <MatrizPermisos valor={permisos} onCambiar={setPermisos} actor={actor} soloLectura={soloLectura} />
      </div>

      {soloLectura ? null : (
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={enviando}
            className="min-h-11 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            {enviando ? "Guardando…" : "Guardar cambios"}
          </button>
          <Link
            href="/admin/roles"
            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-6 py-3 font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Cancelar
          </Link>
        </div>
      )}
    </form>
  );
}
