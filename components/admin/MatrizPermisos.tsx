"use client";

import { etiquetaAccionPermiso, ETIQUETAS_MODULOS } from "@/lib/content/admin";
import type { CodigoPermiso } from "@/types/admin";
import { actorDesdeSerializable, type ActorSerializable } from "@/utils/admin-actor";
import { puedeMarcar } from "@/utils/admin-reglas";
import { ACCIONES, codigoPermiso, MODULOS, normalizarPermisos } from "@/utils/permisos";

type Props = {
  /** Casillas marcadas. */
  valor: readonly CodigoPermiso[];
  onCambiar?: (permisos: CodigoPermiso[]) => void;
  actor: ActorSerializable;
  /** Solo lectura: todas las casillas deshabilitadas (rol del sistema, propio o que excede al actor). */
  soloLectura?: boolean;
};

/**
 * Matriz de permisos: un `fieldset` por módulo con una casilla (con `label`) por acción, en una columna en celular. Marcar
 * Crear, Editar o Eliminar marca también Ver; desmarcar Ver desmarca el resto del módulo. Las casillas que el actor no
 * posee quedan deshabilitadas (la autoridad es la base, que vuelve a verificar).
 */
export function MatrizPermisos({ valor, onCambiar, actor, soloLectura = false }: Props) {
  const permisosActor = actorDesdeSerializable(actor);
  const marcados = new Set<string>(valor);
  let hayCasillasSinPermiso = false;

  function alternar(modulo: (typeof MODULOS)[number], accion: (typeof ACCIONES)[number], marcar: boolean) {
    if (!onCambiar) return;
    const siguiente = new Set<string>(marcados);
    const codigo = codigoPermiso(modulo, accion);
    if (marcar) {
      siguiente.add(codigo);
    } else {
      siguiente.delete(codigo);
      // Sin Ver no hay Crear, Editar ni Eliminar en ese módulo.
      if (accion === "VIEW") for (const otra of ACCIONES) siguiente.delete(codigoPermiso(modulo, otra));
    }
    onCambiar([...normalizarPermisos(siguiente)].sort());
  }

  return (
    <div className="flex flex-col gap-3">
      {MODULOS.map((modulo) => (
        <fieldset key={modulo} className="rounded-lg border border-border bg-card p-4" disabled={soloLectura}>
          <legend className="px-1 font-semibold">{ETIQUETAS_MODULOS[modulo]}</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {(modulo === "COMPLAINTS" ? (["VIEW","EDIT"] as const) : modulo === "INVOICES" ? (["VIEW", "CREATE"] as const) : ACCIONES.filter((accion) => accion !== "REFUND" || modulo === "ORDERS")).map((accion) => {
              const codigo = codigoPermiso(modulo, accion);
              const permitida = puedeMarcar(permisosActor, codigo);
              const deshabilitada = soloLectura || (!permitida && !marcados.has(codigo));
              if (!soloLectura && !permitida) hayCasillasSinPermiso = true;
              const id = `permiso-${modulo}-${accion}`;
              return (
                <label key={accion} htmlFor={id} className="flex min-h-11 items-center gap-2">
                  <input
                    id={id}
                    type="checkbox"
                    name="permisos"
                    value={codigo}
                    checked={marcados.has(codigo)}
                    disabled={deshabilitada}
                    onChange={(evento) => alternar(modulo, accion, evento.target.checked)}
                    className="h-5 w-5 accent-[hsl(var(--primary))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  />
                  <span>{etiquetaAccionPermiso(modulo, accion)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {hayCasillasSinPermiso ? (
        <p className="text-sm text-muted-foreground">Las casillas apagadas son permisos que vos no tenés, por eso no los podés dar.</p>
      ) : null}
    </div>
  );
}
