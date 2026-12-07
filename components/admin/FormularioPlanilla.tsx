"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { aplicarPlanillaAction, previsualizarPlanillaAction } from "@/app/admin/(panel)/productos/planilla/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { ListaErroresPlanilla, VistaPreviaPlanilla } from "@/components/admin/VistaPreviaPlanilla";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { LIMITE_BYTES_PLANILLA, TEXTOS_PLANILLA } from "@/lib/content/catalogo-admin";
import type { ErrorFilaPlanilla, VistaPreviaPlanilla as Vista } from "@/types/catalogo-admin";

type Aplicada = { altas: number; actualizaciones: number; errores: ErrorFilaPlanilla[] };

/**
 * Carga masiva por planilla: descargar la plantilla, elegir el archivo, ver la vista previa y confirmar. La vista previa no
 * escribe nada; "Confirmar" vuelve a leer el archivo en el servidor y recalcula todo.
 */
export function FormularioPlanilla() {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState<Vista | null>(null);
  const [aplicada, setAplicada] = useState<Aplicada | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  function alElegir(evento: React.ChangeEvent<HTMLInputElement>) {
    const elegido = evento.target.files?.[0] ?? null;
    setVista(null);
    setAplicada(null);
    setMensaje(null);
    if (elegido && elegido.size > LIMITE_BYTES_PLANILLA) {
      setArchivo(null);
      setMensaje(TEXTOS_PLANILLA.demasiadoGrande);
      evento.target.value = "";
      return;
    }
    setArchivo(elegido);
  }

  function datos(): FormData | null {
    if (!archivo) {
      setMensaje(TEXTOS_PLANILLA.sinArchivo);
      entrada.current?.focus();
      return null;
    }
    const formulario = new FormData();
    formulario.append("archivo", archivo);
    return formulario;
  }

  function previsualizar() {
    if (pendiente) return;
    const formulario = datos();
    if (!formulario) return;
    setMensaje(null);
    setAplicada(null);
    iniciar(async () => {
      try {
        const resultado = await previsualizarPlanillaAction(formulario);
        if (resultado.tipo === "previa") setVista(resultado.previa);
        else if (resultado.tipo === "redirigir") window.location.assign(resultado.destino);
        else {
          setVista(null);
          setMensaje("mensaje" in resultado && resultado.mensaje ? resultado.mensaje : MENSAJE_ERROR_GENERICO);
        }
      } catch {
        setMensaje(MENSAJE_ERROR_GENERICO);
      }
    });
  }

  function confirmar() {
    if (pendiente) return;
    const formulario = datos();
    if (!formulario) return;
    setMensaje(null);
    iniciar(async () => {
      try {
        const resultado = await aplicarPlanillaAction(formulario);
        if (resultado.tipo === "aplicada") {
          setAplicada({ altas: resultado.altas, actualizaciones: resultado.actualizaciones, errores: resultado.errores });
          setVista(null);
          setArchivo(null);
          if (entrada.current) entrada.current.value = "";
          router.refresh();
        } else if (resultado.tipo === "redirigir") window.location.assign(resultado.destino);
        else setMensaje("mensaje" in resultado && resultado.mensaje ? resultado.mensaje : MENSAJE_ERROR_GENERICO);
      } catch {
        setMensaje(MENSAJE_ERROR_GENERICO);
      }
    });
  }

  const hayParaAplicar = vista !== null && vista.altas.length + vista.actualizaciones.length > 0;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section aria-labelledby="planilla-paso-1" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card">
        <h2 id="planilla-paso-1" className="font-heading text-lg font-bold">
          1. Descargá la plantilla
        </h2>
        <p className="text-muted-foreground">
          Completala en Excel o en una planilla de cálculo y guardala como CSV. Para actualizar un producto, usá el mismo SKU: las celdas vacías no cambian nada.
          Para sacar una oferta, escribí «sin oferta».
        </p>
        <a href="/admin/productos/planilla/plantilla" download className={`${CLASE_ACCION} self-start`}>
          Descargar plantilla
        </a>
      </section>

      <section aria-labelledby="planilla-paso-2" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card">
        <h2 id="planilla-paso-2" className="font-heading text-lg font-bold">
          2. Elegí el archivo
        </h2>
        <p className="text-sm text-muted-foreground">{TEXTOS_PLANILLA.limites}</p>
        <div className="flex flex-col gap-1">
          <label htmlFor="archivo-planilla" className="text-sm font-semibold">
            Archivo CSV
          </label>
          <input
            ref={entrada}
            id="archivo-planilla"
            name="archivo"
            type="file"
            accept=".csv,text/csv"
            onChange={alElegir}
            className="min-h-11 w-full rounded-md border border-input bg-card px-3 py-2"
          />
        </div>
        {mensaje ? <AvisoAdmin tipo="error">{mensaje}</AvisoAdmin> : null}
        <button type="button" disabled={pendiente} onClick={previsualizar} className={`${CLASE_ACCION_PRIMARIA} self-start`}>
          {pendiente && !aplicada ? "Revisando…" : "Ver vista previa"}
        </button>
      </section>

      {vista ? (
        <section aria-labelledby="planilla-paso-3" className="flex flex-col gap-4">
          <h2 id="planilla-paso-3" className="font-heading text-lg font-bold">
            3. Revisá y confirmá
          </h2>
          <VistaPreviaPlanilla vista={vista} />
          {hayParaAplicar ? (
            <button type="button" disabled={pendiente} onClick={confirmar} className={`${CLASE_ACCION_PRIMARIA} self-start`}>
              {pendiente ? "Cargando…" : "Confirmar y cargar"}
            </button>
          ) : (
            <p className="text-muted-foreground">No hay filas para cargar. Corregí el archivo y volvé a subirlo.</p>
          )}
        </section>
      ) : null}

      {aplicada ? (
        <section aria-label="Resultado de la carga" className="flex flex-col gap-4" data-testid="resultado-planilla">
          <AvisoAdmin tipo="exito">
            Listo: {aplicada.altas} {aplicada.altas === 1 ? "producto nuevo" : "productos nuevos"} y {aplicada.actualizaciones}{" "}
            {aplicada.actualizaciones === 1 ? "actualizado" : "actualizados"}
            {aplicada.errores.length > 0 ? `. ${aplicada.errores.length} ${aplicada.errores.length === 1 ? "fila no se cargó" : "filas no se cargaron"}.` : "."}
          </AvisoAdmin>
          <ListaErroresPlanilla errores={aplicada.errores} />
        </section>
      ) : null}
    </div>
  );
}
