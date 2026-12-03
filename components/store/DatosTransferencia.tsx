import { MENSAJE_TRANSFERENCIA_POR_WHATSAPP } from "@/lib/content/compra";
import type { DatosTransferencia as Datos } from "@/types/pedidos";
import { filasTransferencia } from "@/utils/transferencia";

/** Datos de transferencia configurados; sin ninguno, avisa que se envían por WhatsApp. */
export function DatosTransferencia({ datos }: { datos: Datos }) {
  const filas = filasTransferencia(datos);

  return (
    <section aria-labelledby="titulo-transferencia" className="rounded-lg border border-border bg-card p-4 shadow-card">
      <h2 id="titulo-transferencia" className="font-heading text-lg font-bold">
        Datos para la transferencia
      </h2>
      {filas ? (
        <dl data-testid="datos-transferencia" className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr] sm:gap-x-4">
          {filas.map((fila) => (
            <div key={fila.etiqueta} className="contents">
              <dt className="font-semibold">{fila.etiqueta}</dt>
              <dd className="break-words text-muted-foreground">{fila.valor}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p data-testid="transferencia-por-whatsapp" className="mt-3 text-muted-foreground">
          {MENSAJE_TRANSFERENCIA_POR_WHATSAPP}
        </p>
      )}
    </section>
  );
}
