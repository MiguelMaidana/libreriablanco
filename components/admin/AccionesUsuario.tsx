"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { asignarContrasenaTemporalAction, cambiarEstadoUsuarioAction } from "@/app/admin/(panel)/usuarios/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { BotonConfirmar } from "@/components/admin/BotonConfirmar";
import { CampoFormulario, CampoSelect } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { validarAsignacionTemporal } from "@/lib/validations/admin";
import type { AccionesUsuario as AccionesUsuarioPermitidas, ResultadoAdmin } from "@/types/admin";

type Props = {
  usuarioId: string;
  nombre: string;
  acciones: AccionesUsuarioPermitidas;
  /** Si el rol actual del usuario está activo (si no, al rehabilitar hay que elegir un rol activo, RF-23). */
  rolActivo: boolean;
  /** Roles activos que el actor puede asignar. */
  rolesActivos: { id: string; nombre: string }[];
};

const CLASE_BOTON =
  "min-h-11 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Acciones sobre un usuario: asignar nueva contraseña temporal, deshabilitar (con confirmación) y rehabilitar (eligiendo un
 * rol activo si su rol está deshabilitado). Solo ofrece lo que `accionesSobreUsuario` habilita.
 */
export function AccionesUsuario({ usuarioId, nombre, acciones, rolActivo, rolesActivos }: Props) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ResultadoAdmin | null>(null);
  const [abrirTemporal, setAbrirTemporal] = useState(false);
  const [contrasena, setContrasena] = useState("");
  const [errorContrasena, setErrorContrasena] = useState<string | undefined>();
  const [rolParaRehabilitar, setRolParaRehabilitar] = useState(rolesActivos[0]?.id ?? "");

  if (!acciones.asignarTemporal && !acciones.deshabilitar && !acciones.rehabilitar) return null;

  function ejecutar(accion: () => Promise<ResultadoAdmin>, alExito?: () => void) {
    setResultado(null);
    iniciar(async () => {
      try {
        const respuesta = await accion();
        if (respuesta.tipo === "redirigir") {
          window.location.assign(respuesta.destino);
          return;
        }
        setResultado(respuesta);
        if (respuesta.tipo === "ok") {
          alExito?.();
          router.refresh();
        }
      } catch {
        setResultado({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
      }
    });
  }

  function guardarTemporal(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (pendiente) return;
    const previa = validarAsignacionTemporal({ contrasena });
    if (!previa.ok) {
      setErrorContrasena(previa.errores.contrasena ?? previa.errores.general);
      document.getElementById("contrasenaTemporalNueva")?.focus();
      return;
    }
    setErrorContrasena(undefined);
    ejecutar(
      () => asignarContrasenaTemporalAction(usuarioId, { contrasena }),
      () => {
        setContrasena("");
        setAbrirTemporal(false);
      },
    );
  }

  const necesitaElegirRol = !rolActivo;

  return (
    <section aria-label={`Acciones sobre ${nombre}`} className="flex max-w-xl flex-col gap-4" data-testid={`acciones-usuario-${usuarioId}`}>
      {resultado?.tipo === "ok" ? <AvisoAdmin tipo="exito">{resultado.mensaje}</AvisoAdmin> : null}
      {resultado?.tipo === "error" ? <AvisoAdmin tipo="error">{resultado.mensaje}</AvisoAdmin> : null}
      {resultado?.tipo === "campos" ? <AvisoAdmin tipo="error">{Object.values(resultado.errores)[0] ?? MENSAJE_ERROR_GENERICO}</AvisoAdmin> : null}

      <div className="flex flex-wrap items-center gap-2">
        {acciones.asignarTemporal ? (
          <button type="button" onClick={() => setAbrirTemporal((abierto) => !abierto)} aria-expanded={abrirTemporal} className={CLASE_BOTON}>
            Asignar nueva contraseña temporal
          </button>
        ) : null}
        {acciones.deshabilitar ? (
          <BotonConfirmar
            etiqueta="Deshabilitar"
            etiquetaConfirmar="Sí, deshabilitar"
            deshabilitado={pendiente}
            onConfirmar={() => ejecutar(() => cambiarEstadoUsuarioAction(usuarioId, { activo: false }))}
          />
        ) : null}
        {acciones.rehabilitar && !necesitaElegirRol ? (
          <button type="button" disabled={pendiente} onClick={() => ejecutar(() => cambiarEstadoUsuarioAction(usuarioId, { activo: true }))} className={CLASE_BOTON}>
            Rehabilitar
          </button>
        ) : null}
      </div>

      {acciones.asignarTemporal && abrirTemporal ? (
        <form onSubmit={guardarTemporal} noValidate className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4" aria-label="Asignar nueva contraseña temporal">
          <CampoFormulario
            id="contrasenaTemporalNueva"
            etiqueta="Nueva contraseña temporal"
            ayuda="Al menos 8 caracteres. Después pasásela a la persona por fuera del sistema."
            valor={contrasena}
            onCambiar={setContrasena}
            error={errorContrasena}
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={pendiente}
            className="min-h-11 self-start rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pendiente ? "Guardando…" : "Guardar contraseña temporal"}
          </button>
        </form>
      ) : null}

      {acciones.rehabilitar && necesitaElegirRol ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <p className="text-sm">El rol de este usuario está deshabilitado. Elegí un rol activo para rehabilitarlo.</p>
          {rolesActivos.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay roles activos que puedas asignar.</p>
          ) : (
            <>
              <CampoSelect
                id="rolParaRehabilitar"
                etiqueta="Rol"
                valor={rolParaRehabilitar}
                onCambiar={setRolParaRehabilitar}
                opciones={rolesActivos.map((rol) => ({ valor: rol.id, texto: rol.nombre }))}
              />
              <button
                type="button"
                disabled={pendiente}
                onClick={() => ejecutar(() => cambiarEstadoUsuarioAction(usuarioId, { activo: true, rolId: rolParaRehabilitar }))}
                className="min-h-11 self-start rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
              >
                Rehabilitar con este rol
              </button>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
