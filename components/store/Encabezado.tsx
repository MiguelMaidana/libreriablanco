import Link from "next/link";
import { IconoDiana } from "@/components/shared/Iconos";
import { NOMBRE_MARCA } from "@/lib/content/marca";
import { BotonCarrito } from "./BotonCarrito";
import { BuscadorEncabezado } from "./BuscadorEncabezado";
import { NavegacionPrincipal } from "./NavegacionPrincipal";

/** Encabezado común: logo, menú, búsqueda y carrito con contador de unidades. */
export function Encabezado() {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-primary" aria-label={`${NOMBRE_MARCA}, ir al inicio`}>
          <IconoDiana className="h-8 w-8 md:h-9 md:w-9" />
          <span className="font-heading text-base font-bold text-foreground md:text-xl">{NOMBRE_MARCA}</span>
        </Link>

        <div className="order-3 hidden w-full md:order-none md:block md:w-auto">
          <NavegacionPrincipal />
        </div>

        <div className="flex items-center gap-1">
          <BuscadorEncabezado />
          <BotonCarrito />
        </div>
      </div>
    </header>
  );
}
