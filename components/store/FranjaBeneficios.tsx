import { IconoBilletera, IconoChat, IconoTienda } from "@/components/shared/Iconos";
import { BENEFICIOS, type IconoBeneficio } from "@/lib/content/marca";

function IconoDe({ icono }: { icono: IconoBeneficio }) {
  const clase = "h-8 w-8 shrink-0";
  if (icono === "tienda") return <IconoTienda className={clase} />;
  if (icono === "billetera") return <IconoBilletera className={clase} />;
  return <IconoChat className={clase} />;
}

/** Franja roja con los 3 beneficios del MVP. */
export function FranjaBeneficios() {
  return (
    <section aria-label="Beneficios" className="bg-primary text-primary-foreground">
      <ul className="mx-auto grid max-w-7xl gap-4 px-4 py-5 sm:grid-cols-3">
        {BENEFICIOS.map((beneficio) => (
          <li key={beneficio.titulo} className="flex items-center gap-3">
            <IconoDe icono={beneficio.icono} />
            <div>
              <p className="font-heading font-semibold">{beneficio.titulo}</p>
              <p className="text-sm">{beneficio.detalle}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
