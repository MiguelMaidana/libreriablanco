import { IconoBilletera, IconoChat, IconoTienda } from "@/components/shared/Iconos";
import { BENEFICIOS, type IconoBeneficio } from "@/lib/content/marca";

function IconoDe({ icono }: { icono: IconoBeneficio }) {
  const clase = "h-6 w-6 shrink-0 sm:h-8 sm:w-8";
  if (icono === "tienda") return <IconoTienda className={clase} />;
  if (icono === "billetera") return <IconoBilletera className={clase} />;
  return <IconoChat className={clase} />;
}

/**
 * Franja con los 3 beneficios del MVP.
 * Mobile: una sola fila compacta sobre fondo claro (ícono + rótulo corto), para que el catálogo entre en la
 * primera pantalla. Desde `sm`: franja roja con título y detalle.
 */
export function FranjaBeneficios() {
  return (
    <section
      aria-label="Beneficios"
      className="border-b border-border bg-accent text-accent-foreground sm:border-0 sm:bg-primary sm:text-primary-foreground"
    >
      <ul className="mx-auto grid max-w-7xl grid-cols-3 gap-2 px-2 py-3 sm:gap-4 sm:px-4 sm:py-5">
        {BENEFICIOS.map((beneficio) => (
          <li
            key={beneficio.titulo}
            className="flex flex-col items-center gap-1 text-center sm:flex-row sm:gap-3 sm:text-left"
          >
            <IconoDe icono={beneficio.icono} />
            <div>
              <p className="font-heading text-xs font-semibold leading-tight sm:text-base">
                <span aria-hidden="true" className="sm:hidden">
                  {beneficio.corto}
                </span>
                <span className="sr-only sm:not-sr-only">{beneficio.titulo}</span>
              </p>
              <p className="sr-only text-sm sm:not-sr-only">{beneficio.detalle}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
