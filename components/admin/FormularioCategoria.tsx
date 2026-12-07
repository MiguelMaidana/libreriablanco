"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { crearCategoriaAction, editarCategoriaAction } from "@/app/admin/(panel)/categorias/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { LARGOS_CATALOGO } from "@/lib/content/catalogo-admin";
import { validarCategoria } from "@/lib/validations/catalogo-admin";

type Props = {
  modo: "crear" | "editar";
  categoriaId?: string;
  valorInicial: { nombre: string; icono: string };
  /** Sin edición: solo se muestran los datos. */
  soloLectura?: boolean;
};

/** Alta y edición de una categoría: nombre y emoji opcional. */
export function FormularioCategoria({ modo, categoriaId, valorInicial, soloLectura = false }: Props) {
  const router = useRouter();
  const [enviando, iniciarEnvio] = useTransition();
  const [nombre, setNombre] = useState(valorInicial.nombre);
  const [icono, setIcono] = useState(valorInicial.icono);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando || soloLectura) return;
    setMensaje(null);

    const entrada = { nombre, icono };
    const previa = validarCategoria(entrada);
    if (!previa.ok) {
      setErrores(previa.errores);
      document.getElementById(previa.errores.nombre ? "nombre" : "icono")?.focus();
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        const resultado = modo === "crear" ? await crearCategoriaAction(entrada) : await editarCategoriaAction(categoriaId, entrada);
        if (resultado.tipo === "ok") {
          router.push("/admin/categorias?aviso=categoria-guardada");
        } else if (resultado.tipo === "campos") {
          setErrores(resultado.errores);
          document.getElementById(resultado.errores.nombre ? "nombre" : "icono")?.focus();
        } else if (resultado.tipo === "redirigir") {
          window.location.assign(resultado.destino);
        } else if (resultado.tipo === "error") {
          setMensaje({ tipo: "error", texto: resultado.mensaje });
        }
      } catch {
        setMensaje({ tipo: "error", texto: MENSAJE_ERROR_GENERICO });
      }
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex max-w-xl flex-col gap-5" aria-label={modo === "crear" ? "Crear categoría" : "Editar categoría"}>
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      {errores.general ? <AvisoAdmin tipo="error">{errores.general}</AvisoAdmin> : null}

      {soloLectura ? (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="font-semibold">Nombre:</span> {valorInicial.icono} {valorInicial.nombre}
        </p>
      ) : (
        <>
          <CampoFormulario
            id="nombre"
            etiqueta="Nombre de la categoría"
            valor={nombre}
            onCambiar={setNombre}
            error={errores.nombre}
            maxLength={LARGOS_CATALOGO.categoria + 40}
            autoComplete="off"
          />
          <CampoFormulario
            id="icono"
            etiqueta="Emoji"
            ayuda="Es opcional: aparece junto al nombre en la tienda cuando el producto no tiene foto."
            opcional
            valor={icono}
            onCambiar={setIcono}
            error={errores.icono}
            maxLength={LARGOS_CATALOGO.emoji + 10}
            autoComplete="off"
          />
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={enviando} className={CLASE_ACCION_PRIMARIA}>
              {enviando ? "Guardando…" : "Guardar categoría"}
            </button>
            <Link href="/admin/categorias" className={CLASE_ACCION}>
              Cancelar
            </Link>
          </div>
        </>
      )}
    </form>
  );
}
