"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { crearUsuarioAction, editarUsuarioAction } from "@/app/admin/(panel)/usuarios/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CampoContrasena } from "@/components/admin/CampoContrasena";
import { CampoFormulario, CampoSelect } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { validarUsuarioEdicion, validarUsuarioNuevo } from "@/lib/validations/admin";

type OpcionRol = { id: string; nombre: string };

type Props = {
  modo: "alta" | "edicion";
  usuarioId?: string;
  valorInicial: { nombre: string; email: string; rolId: string };
  /** Solo los roles que el actor puede asignar (R11 punto 3). En edición se incluye el rol actual del usuario. */
  roles: OpcionRol[];
  /** En edición: si el actor puede cambiar el rol (no sobre uno mismo). */
  puedeCambiarRol?: boolean;
};

const ORDEN_CAMPOS = ["nombre", "email", "rolId", "contrasenaTemporal"];

/** Alta y edición de un usuario. El email solo se escribe en el alta; en edición se muestra y no se edita. */
export function FormularioUsuario({ modo, usuarioId, valorInicial, roles, puedeCambiarRol = true }: Props) {
  const router = useRouter();
  const [enviando, iniciarEnvio] = useTransition();
  const [nombre, setNombre] = useState(valorInicial.nombre);
  const [email, setEmail] = useState(valorInicial.email);
  const [rolId, setRolId] = useState(valorInicial.rolId || roles[0]?.id || "");
  const [contrasenaTemporal, setContrasenaTemporal] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);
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

    const entrada = modo === "alta" ? { nombre, email, rolId, contrasenaTemporal } : { nombre, rolId };
    const previa = modo === "alta" ? validarUsuarioNuevo(entrada) : validarUsuarioEdicion(entrada);
    if (!previa.ok) {
      setErrores(previa.errores);
      enfocarPrimerError(previa.errores);
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        const resultado = modo === "alta" ? await crearUsuarioAction(entrada) : await editarUsuarioAction(usuarioId, entrada);
        if (resultado.tipo === "ok") {
          setMensaje({ tipo: "exito", texto: resultado.mensaje ?? "Listo." });
          if (modo === "alta") {
            // La contraseña temporal no se conserva en pantalla: ya se le pasó a la persona por fuera del sistema.
            setNombre("");
            setEmail("");
            setContrasenaTemporal("");
          }
          router.refresh();
        } else if (resultado.tipo === "campos") {
          setErrores(resultado.errores);
          enfocarPrimerError(resultado.errores);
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

  const opcionesRol = roles.map((rol) => ({ valor: rol.id, texto: rol.nombre }));
  const hayErroresDeCampos = Object.keys(errores).some((campo) => ORDEN_CAMPOS.includes(campo));

  return (
    <form onSubmit={enviar} noValidate className="flex max-w-xl flex-col gap-5" aria-label={modo === "alta" ? "Crear usuario" : "Editar usuario"}>
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      {hayErroresDeCampos ? (
        <div ref={resumen} tabIndex={-1}>
          <AvisoAdmin tipo="error">Revisá los datos marcados e intentá nuevamente.</AvisoAdmin>
        </div>
      ) : null}

      <CampoFormulario id="nombre" etiqueta="Nombre" valor={nombre} onCambiar={setNombre} error={errores.nombre} autoComplete="off" />

      {modo === "alta" ? (
        <CampoFormulario
          id="email"
          etiqueta="Email"
          tipo="email"
          inputMode="email"
          valor={email}
          onCambiar={setEmail}
          error={errores.email}
          autoComplete="off"
        />
      ) : (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="font-semibold">Email:</span> {valorInicial.email} <span className="text-muted-foreground">(no se puede cambiar)</span>
        </p>
      )}

      {modo === "edicion" && !puedeCambiarRol ? (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="font-semibold">Rol:</span> {roles.find((rol) => rol.id === valorInicial.rolId)?.nombre ?? "—"}{" "}
          <span className="text-muted-foreground">(no podés cambiar tu propio rol)</span>
        </p>
      ) : (
        <CampoSelect id="rolId" etiqueta="Rol" valor={rolId} onCambiar={setRolId} error={errores.rolId} opciones={opcionesRol} />
      )}

      {modo === "alta" ? (
        <CampoContrasena
          id="contrasenaTemporal"
          etiqueta="Contraseña temporal"
          ayuda="Al menos 8 caracteres. La persona la va a tener que cambiar al ingresar."
          valor={contrasenaTemporal}
          onCambiar={setContrasenaTemporal}
          error={errores.contrasenaTemporal}
          autoComplete="off"
        />
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={enviando}
          className="min-h-11 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          {enviando ? "Guardando…" : modo === "alta" ? "Crear usuario" : "Guardar cambios"}
        </button>
        <Link
          href="/admin/usuarios"
          className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-6 py-3 font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {modo === "alta" ? "Volver a usuarios" : "Cancelar"}
        </Link>
      </div>
    </form>
  );
}
