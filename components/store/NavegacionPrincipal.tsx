"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", texto: "Inicio" },
  { href: "/tienda", texto: "Tienda" },
  { href: "/contacto", texto: "Contacto" },
  { href: "/faq", texto: "Preguntas frecuentes" },
] as const;

/** Menú principal: el ítem activo va en rojo. "Tienda" también se pinta activa en `/producto/*`. */
export function NavegacionPrincipal() {
  const pathname = usePathname();

  return (
    <nav aria-label="Principal">
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-semibold md:text-base">
        {ITEMS.map((item) => {
          const exacto = pathname === item.href;
          const activo = exacto || (item.href === "/tienda" && pathname.startsWith("/producto/"));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={exacto ? "page" : undefined}
                className={activo ? "text-primary" : "text-foreground hover:text-primary"}
              >
                {item.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
