"use client";

import { useState } from "react";
import { CLASE_ACCION } from "@/components/admin/estilos-acciones";
import { generarCsv } from "@/utils/csv";
import type { ErrorFilaPlanilla, FilaPlanillaPrevia, VistaPreviaPlanilla as Vista } from "@/types/catalogo-admin";

function Seccion({ titulo, cantidad, children }: { titulo: string; cantidad: number; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-2">
      <h3 className="font-heading text-lg font-bold">
        {titulo} ({cantidad})
      </h3>
      {children}
    </section>
  );
}

function Filas({ filas, conCambios }: { filas: FilaPlanillaPrevia[]; conCambios: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {filas.map((fila) => (
        <li key={fila.linea} className="rounded-lg border border-border bg-card p-3" data-testid={conCambios ? "fila-actualizacion" : "fila-alta"}>
          <p className="break-words font-semibold">
            Fila {fila.linea} · {fila.sku} · {fila.nombre}
          </p>
          {conCambios ? (
            <ul className="mt-1 list-disc pl-5 text-sm">
              {fila.cambios.map((cambio) => (
                <li key={cambio.campo}>
                  {cambio.campo}: {cambio.antes} → {cambio.despues}
                </li>
              ))}
            </ul>
          ) : null}
          {fila.advertencias.map((advertencia) => (
            <p key={advertencia} className="mt-1 text-sm font-semibold text-accent-foreground">
              ⚠ {advertencia}
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}

/** Texto de las filas con error (una por línea, separado por tabulaciones) para pegar en una planilla o en un mensaje. */
function textoErrores(errores: ErrorFilaPlanilla[]): string {
  return errores.map((error) => `${error.linea}\t${error.sku}\t${error.motivo}`).join("\n");
}

export function ListaErroresPlanilla({ errores }: { errores: ErrorFilaPlanilla[] }) {
  const [copiado, setCopiado] = useState(false);
  if (errores.length === 0) return null;

  function descargar() {
    const csv = generarCsv([["fila", "sku", "motivo"], ...errores.map((error) => [String(error.linea), error.sku, error.motivo])], { conBom: true });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "filas-con-error.csv";
    enlace.click();
    URL.revokeObjectURL(url);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoErrores(errores));
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <Seccion titulo="Filas con error" cantidad={errores.length}>
      <ul className="flex flex-col gap-2" data-testid="errores-planilla">
        {errores.map((error) => (
          <li key={`${error.linea}-${error.sku}`} className="rounded-lg border border-accent-foreground bg-accent p-3 text-accent-foreground" data-testid="fila-error">
            <p className="break-words font-semibold">
              Fila {error.linea}
              {error.sku ? ` · ${error.sku}` : ""}
            </p>
            <p className="text-sm">{error.motivo}</p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={descargar} className={CLASE_ACCION}>
          Descargar filas con error
        </button>
        <button type="button" onClick={() => void copiar()} className={CLASE_ACCION}>
          Copiar filas con error
        </button>
        {copiado ? (
          <span role="status" className="text-sm font-semibold">
            Copiado.
          </span>
        ) : null}
      </div>
    </Seccion>
  );
}

/** Vista previa de la planilla: altas, actualizaciones con sus cambios, filas sin cambios, errores por fila y advertencias. */
export function VistaPreviaPlanilla({ vista }: { vista: Vista }) {
  return (
    <div className="flex flex-col gap-5" data-testid="vista-previa-planilla">
      <p className="font-semibold" role="status">
        {vista.altas.length} {vista.altas.length === 1 ? "alta" : "altas"} · {vista.actualizaciones.length}{" "}
        {vista.actualizaciones.length === 1 ? "actualización" : "actualizaciones"} · {vista.sinCambios} sin cambios · {vista.errores.length}{" "}
        {vista.errores.length === 1 ? "fila con error" : "filas con error"}
      </p>
      {vista.altas.length > 0 ? (
        <Seccion titulo="Productos nuevos" cantidad={vista.altas.length}>
          <Filas filas={vista.altas} conCambios={false} />
        </Seccion>
      ) : null}
      {vista.actualizaciones.length > 0 ? (
        <Seccion titulo="Productos que se actualizan" cantidad={vista.actualizaciones.length}>
          <Filas filas={vista.actualizaciones} conCambios />
        </Seccion>
      ) : null}
      <ListaErroresPlanilla errores={vista.errores} />
    </div>
  );
}
