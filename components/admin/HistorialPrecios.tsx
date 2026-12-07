import type { CampoHistorial, EntradaHistorial } from "@/types/catalogo-admin";
import { formatearPrecio } from "@/utils/formato";

const ETIQUETA_CAMPO: Record<CampoHistorial, string> = { PRICE: "Precio", PROMO_PRICE: "Oferta", COST: "Costo" };

const FORMATO_FECHA = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

function valor(importe: number | null, campo: CampoHistorial): string {
  if (importe === null) return campo === "PROMO_PRICE" ? "Sin oferta" : "—";
  return formatearPrecio(importe);
}

/** Historial de precio, oferta y costo (RF-20): quién, cuándo, qué campo, antes y después. Solo con Precios -> Ver. */
export function HistorialPrecios({ entradas }: { entradas: EntradaHistorial[] }) {
  return (
    <details className="rounded-lg border border-border bg-card p-4" data-testid="historial-precios">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        Historial de precios ({entradas.length})
      </summary>
      {entradas.length === 0 ? (
        <p className="mt-2 text-muted-foreground">Todavía no hay cambios de precio.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Historial de precios</caption>
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className="py-2 pr-4 font-semibold">Fecha</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Persona</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Campo</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Antes</th>
                <th scope="col" className="py-2 font-semibold">Después</th>
              </tr>
            </thead>
            <tbody>
              {entradas.map((entrada) => (
                <tr key={entrada.id} className="border-b border-border">
                  <td className="py-2 pr-4">{FORMATO_FECHA.format(new Date(entrada.fecha))}</td>
                  <td className="py-2 pr-4">{entrada.persona}</td>
                  <td className="py-2 pr-4">{ETIQUETA_CAMPO[entrada.campo]}</td>
                  <td className="py-2 pr-4">{valor(entrada.antes, entrada.campo)}</td>
                  <td className="py-2">{valor(entrada.despues, entrada.campo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
