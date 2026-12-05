/**
 * Aviso de éxito o de error del panel. Nunca solo con color: lleva ícono y texto. El éxito usa `bg-muted` (sin colores
 * nuevos) con `role="status"`; el error usa los tokens de acento con `role="alert"`.
 */
export function AvisoAdmin({ tipo, children }: { tipo: "exito" | "error"; children: React.ReactNode }) {
  if (tipo === "exito") {
    return (
      <div role="status" className="flex items-start gap-3 rounded-lg border border-border bg-muted p-4 font-semibold">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="mt-0.5 h-5 w-5 shrink-0">
          <path d="m5 12 5 5 9-10" />
        </svg>
        <div>{children}</div>
      </div>
    );
  }
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-accent-foreground bg-accent p-4 font-semibold text-accent-foreground">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="mt-0.5 h-5 w-5 shrink-0">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16.5v.01" />
      </svg>
      <div>{children}</div>
    </div>
  );
}
