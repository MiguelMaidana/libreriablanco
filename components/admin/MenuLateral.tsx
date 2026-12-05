"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

type ItemMenu = { clave: string; etiqueta: string; href: string };

/**
 * Menú lateral: fijo en desktop y colapsable en celular (botón con `aria-expanded` y `aria-controls`; se cierra al navegar y
 * con Escape). Solo recibe las secciones visibles ya calculadas en el servidor.
 */
export function MenuLateral({ items }: { items: ItemMenu[] }) {
  const pathname = usePathname();
  // Se guarda la ruta en la que se abrió: al navegar deja de coincidir y el menú se cierra sin efectos secundarios.
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn === pathname;
  const boton = useRef<HTMLButtonElement>(null);

  function alternar() {
    setAbiertoEn(abierto ? null : pathname);
  }

  function alPulsarTecla(evento: React.KeyboardEvent<HTMLDivElement>) {
    if (evento.key === "Escape" && abierto) {
      setAbiertoEn(null);
      boton.current?.focus();
    }
  }

  function esActivo(href: string): boolean {
    return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div onKeyDown={alPulsarTecla} className="border-b border-border bg-card md:min-h-screen md:border-b-0 md:border-r">
      <div className="flex items-center justify-between gap-3 p-4">
        <p className="font-heading text-lg font-bold">
          <span className="text-primary">Librería Blanco</span> <span className="text-sm font-normal text-muted-foreground">Panel</span>
        </p>
        <button
          ref={boton}
          type="button"
          onClick={alternar}
          aria-expanded={abierto}
          aria-controls="menu-admin"
          className="min-h-11 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:hidden"
        >
          {abierto ? "Cerrar menú" : "Menú"}
        </button>
      </div>
      <nav id="menu-admin" aria-label="Secciones del panel" className={`${abierto ? "block" : "hidden"} px-2 pb-4 md:block`}>
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const activo = esActivo(item.href);
            return (
              <li key={item.clave}>
                <Link
                  href={item.href}
                  aria-current={activo ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-lg px-3 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    activo ? "bg-accent text-accent-foreground" : "hover:bg-secondary"
                  }`}
                >
                  {item.etiqueta}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
