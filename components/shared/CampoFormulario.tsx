type PropsBase = {
  id: string;
  etiqueta: string;
  valor: string;
  onCambiar: (valor: string) => void;
  /** Mensaje de error del campo (se anuncia con `role="alert"` y se enlaza con `aria-describedby`). */
  error?: string;
  /** Texto de ayuda visible bajo la etiqueta. */
  ayuda?: string;
  /** Agrega "(opcional)" a la etiqueta. */
  opcional?: boolean;
  autoComplete?: string;
};

type PropsCampo = PropsBase & {
  tipo?: "text" | "email" | "tel" | "password";
  inputMode?: "text" | "email" | "tel" | "numeric";
  maxLength?: number;
  /** Con `true` se muestra un `textarea`. */
  multilinea?: boolean;
};

const CLASE_CONTROL =
  "min-h-11 w-full rounded-md border bg-card px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";

function claseControl(error: string | undefined): string {
  return `${CLASE_CONTROL} ${error ? "border-accent-foreground" : "border-input"}`;
}

function Etiqueta({ id, etiqueta, opcional, ayuda }: Pick<PropsBase, "id" | "etiqueta" | "opcional" | "ayuda">) {
  return (
    <>
      <label htmlFor={id} className="text-sm font-semibold">
        {etiqueta}
        {opcional ? <span className="font-normal text-muted-foreground"> (opcional)</span> : null}
      </label>
      {ayuda ? (
        <p id={`${id}-ayuda`} className="text-sm text-muted-foreground">
          {ayuda}
        </p>
      ) : null}
    </>
  );
}

function MensajeError({ id, error }: { id: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} role="alert" className="text-sm font-semibold text-accent-foreground">
      {error}
    </p>
  );
}

function describedBy(id: string, error: string | undefined, ayuda: string | undefined): string | undefined {
  const ids = [ayuda ? `${id}-ayuda` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** Campo de texto con etiqueta visible y error enlazado (`aria-describedby`, `aria-invalid`, `role="alert"`). */
export function CampoFormulario({
  id,
  etiqueta,
  valor,
  onCambiar,
  error,
  ayuda,
  opcional,
  autoComplete,
  tipo = "text",
  inputMode,
  maxLength,
  multilinea,
}: PropsCampo) {
  const comunes = {
    id,
    name: id,
    value: valor,
    autoComplete,
    maxLength,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy(id, error, ayuda),
    className: claseControl(error),
  } as const;

  return (
    <div className="flex flex-col gap-1">
      <Etiqueta id={id} etiqueta={etiqueta} opcional={opcional} ayuda={ayuda} />
      {multilinea ? (
        <textarea {...comunes} rows={4} onChange={(evento) => onCambiar(evento.target.value)} />
      ) : (
        <input {...comunes} type={tipo} inputMode={inputMode} onChange={(evento) => onCambiar(evento.target.value)} />
      )}
      <MensajeError id={id} error={error} />
    </div>
  );
}

type PropsSelect = PropsBase & {
  opciones: ReadonlyArray<{ valor: string; texto: string }>;
};

/** Lista desplegable con la misma etiqueta y manejo de errores que `CampoFormulario`. */
export function CampoSelect({ id, etiqueta, valor, onCambiar, error, ayuda, opcional, autoComplete, opciones }: PropsSelect) {
  return (
    <div className="flex flex-col gap-1">
      <Etiqueta id={id} etiqueta={etiqueta} opcional={opcional} ayuda={ayuda} />
      <select
        id={id}
        name={id}
        value={valor}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, ayuda)}
        className={claseControl(error)}
        onChange={(evento) => onCambiar(evento.target.value)}
      >
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.texto}
          </option>
        ))}
      </select>
      <MensajeError id={id} error={error} />
    </div>
  );
}
