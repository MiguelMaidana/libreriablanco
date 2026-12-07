"use client";

import { CLASE_ACCION } from "@/components/admin/estilos-acciones";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { LARGOS_CATALOGO, MAXIMO_VARIANTES } from "@/lib/content/catalogo-admin";
import type { VarianteAdmin } from "@/types/catalogo-admin";

type Props = {
  atributo: string;
  variantes: VarianteAdmin[];
  onAtributo: (valor: string) => void;
  onVariantes: (variantes: VarianteAdmin[]) => void;
  errores: { atributo?: string; variantes?: string };
  soloLectura?: boolean;
};

/**
 * Variantes de un producto: un solo atributo (por ejemplo "Color") y sus valores, cada uno con su disponibilidad y su orden.
 * Los valores no se repiten (sin distinguir mayúsculas ni espacios). Las variantes con `id` se actualizan en el lugar.
 */
export function SeccionVariantes({ atributo, variantes, onAtributo, onVariantes, errores, soloLectura = false }: Props) {
  function cambiar(indice: number, cambio: Partial<VarianteAdmin>) {
    onVariantes(variantes.map((variante, posicion) => (posicion === indice ? { ...variante, ...cambio } : variante)));
  }

  function mover(indice: number, desplazamiento: -1 | 1) {
    const destino = indice + desplazamiento;
    if (destino < 0 || destino >= variantes.length) return;
    const copia = [...variantes];
    const [movida] = copia.splice(indice, 1);
    copia.splice(destino, 0, movida);
    onVariantes(copia);
  }

  if (soloLectura) {
    return variantes.length === 0 ? (
      <p className="text-muted-foreground">Este producto no tiene variantes.</p>
    ) : (
      <div className="flex flex-col gap-2">
        <p className="font-semibold">{atributo}</p>
        <ul className="list-disc pl-5">
          {variantes.map((variante, indice) => (
            <li key={variante.id ?? indice}>
              {variante.valor} · {variante.disponible ? "Disponible" : "No disponible"}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {variantes.length === 0 ? (
        <p className="text-muted-foreground">Sin variantes. Agregá una si el producto se vende en distintos colores, tamaños o tipos.</p>
      ) : (
        <CampoFormulario
          id="atributo"
          etiqueta="Nombre de la variante"
          ayuda="Por ejemplo: Color, Tamaño o Tipo."
          valor={atributo}
          onCambiar={onAtributo}
          error={errores.atributo}
          maxLength={LARGOS_CATALOGO.atributo + 40}
          autoComplete="off"
        />
      )}

      {variantes.length > 0 ? (
        <ul className="flex flex-col gap-3" aria-label="Valores de la variante">
          {variantes.map((variante, indice) => (
            <li key={variante.id ?? `nueva-${indice}`} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3" data-testid="variante">
              <CampoFormulario
                id={`variante-valor-${indice}`}
                etiqueta={`Valor ${indice + 1}`}
                valor={variante.valor}
                onCambiar={(valor) => cambiar(indice, { valor })}
                maxLength={LARGOS_CATALOGO.valorVariante + 40}
                autoComplete="off"
              />
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={variante.disponible}
                  onChange={(evento) => cambiar(indice, { disponible: evento.target.checked })}
                  className="size-5"
                />
                Disponible
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => mover(indice, -1)} disabled={indice === 0} aria-label={`Subir el valor ${indice + 1}`} className={CLASE_ACCION}>
                  Subir
                </button>
                <button
                  type="button"
                  onClick={() => mover(indice, 1)}
                  disabled={indice === variantes.length - 1}
                  aria-label={`Bajar el valor ${indice + 1}`}
                  className={CLASE_ACCION}
                >
                  Bajar
                </button>
                <button
                  type="button"
                  onClick={() => onVariantes(variantes.filter((_, posicion) => posicion !== indice))}
                  aria-label={`Quitar el valor ${indice + 1}`}
                  className={CLASE_ACCION}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {errores.variantes ? (
        <p role="alert" className="text-sm font-semibold text-accent-foreground">
          {errores.variantes}
        </p>
      ) : null}

      <button
        type="button"
        disabled={variantes.length >= MAXIMO_VARIANTES}
        onClick={() => onVariantes([...variantes, { id: null, valor: "", disponible: true }])}
        className={`${CLASE_ACCION} self-start`}
      >
        Agregar variante
      </button>
    </div>
  );
}
