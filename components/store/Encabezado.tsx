import Link from "next/link";
import { BotonProximamente } from "@/components/shared/BotonProximamente";
import { IconoCarrito, IconoDiana } from "@/components/shared/Iconos";
import { NOMBRE_MARCA } from "@/lib/content/marca";
import { BuscadorEncabezado } from "./BuscadorEncabezado";
import { NavegacionPrincipal } from "./NavegacionPrincipal";

/** Encabezado común: logo, menú, búsqueda y carrito inactivo ("Próximamente", sin contador). */
export function Encabezado() {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-primary" aria-label={`${NOMBRE_MARCA}, ir al inicio`}>
          <IconoDiana className="h-8 w-8 md:h-9 md:w-9" />
          <span className="font-heading text-base font-bold text-foreground md:text-xl">{NOMBRE_MARCA}</span>
        </Link>

        <div className="order-3 w-full md:order-none md:w-auto">
          <NavegacionPrincipal />
        </div>

        <div className="flex items-center gap-1">
          <BuscadorEncabezado />
          <BotonProximamente
            accion="Carrito"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-foreground hover:bg-secondary"
          >
            <IconoCarrito />
          </BotonProximamente>
        </div>
      </div>
    </header>
  );
}
