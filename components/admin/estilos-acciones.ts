/**
 * Clases compartidas de las acciones de fila del panel (RF-41): misma altura (mínimo 44 px de alto táctil), mismo estilo,
 * misma alineación y mismo foco, sean botones o enlaces.
 */

const BASE =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60";

/** Acción neutra: Editar, Ver, Rehabilitar, Cancelar. */
export const CLASE_ACCION = `${BASE} border border-border bg-card hover:bg-secondary`;

/** Acción principal: la que confirma ("Sí, deshabilitar"). */
export const CLASE_ACCION_PRIMARIA = `${BASE} bg-primary text-primary-foreground hover:opacity-90`;

/** Contenedor de las acciones de una fila: en línea, alineadas y con el mismo espacio. */
export const CLASE_ACCIONES_FILA = "flex flex-wrap items-center gap-2";
