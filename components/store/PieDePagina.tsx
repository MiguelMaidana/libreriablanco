import Link from "next/link";
import { NOMBRE_MARCA, TEXTO_FOOTER } from "@/lib/content/marca";
import type { ConfiguracionTienda } from "@/types/catalogo";
import { hrefTelefono, urlHttpsSegura } from "@/utils/enlaces-seguros";

const ENLACES = [
  { href: "/", texto: "Inicio" },
  { href: "/tienda", texto: "Tienda" },
  { href: "/contacto", texto: "Contacto" },
  { href: "/faq", texto: "Preguntas frecuentes" },
  { href: "/arrepentimiento", texto: "Botón de arrepentimiento" },
] as const;

// inline-block + py-1.5: área de toque cómoda en mobile sin cambiar el aspecto.
const CLASE_ENLACE = "inline-block py-1.5 text-background/80 hover:text-background hover:underline";

/**
 * Footer común. Cada dato nulo (o sin formato válido) no genera enlace ni fila vacía.
 * Con la configuración no disponible (`config = null`) muestra solo lo fijo de marca.
 */
export function PieDePagina({ config }: { config: ConfiguracionTienda | null }) {
  const anio = new Date().getFullYear();
  const telefono = config?.phone ?? null;
  const hrefTel = hrefTelefono(telefono);
  const facebook = urlHttpsSegura(config?.facebook_url);
  const instagram = urlHttpsSegura(config?.instagram_url);
  const hayContacto = Boolean(config?.address || telefono || config?.opening_hours);
  const hayRedes = Boolean(facebook || instagram);

  return (
    <footer className="mt-16 hidden bg-foreground text-background md:block">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="font-heading text-lg font-bold">{config?.store_name ?? NOMBRE_MARCA}</p>
          {config?.branch_name ? <p className="text-sm text-background/80">{config.branch_name}</p> : null}
          <p className="mt-3 text-sm text-background/80">{TEXTO_FOOTER}</p>
        </div>

        <nav aria-label="Navegación del pie de página">
          <p className="font-heading font-semibold">Navegación</p>
          <ul className="mt-2 space-y-0.5 text-sm">
            {ENLACES.map((enlace) => (
              <li key={enlace.href}>
                <Link href={enlace.href} className={CLASE_ENLACE}>
                  {enlace.texto}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {hayContacto ? (
          <div>
            <p className="font-heading font-semibold">Contacto</p>
            <ul className="mt-3 space-y-2 text-sm text-background/80">
              {config?.address ? <li>{config.address}</li> : null}
              {telefono ? (
                <li>
                  {hrefTel ? (
                    <a href={hrefTel} className={CLASE_ENLACE}>
                      {telefono}
                    </a>
                  ) : (
                    telefono
                  )}
                </li>
              ) : null}
              {config?.opening_hours ? <li>{config.opening_hours}</li> : null}
            </ul>
          </div>
        ) : null}

        {hayRedes ? (
          <div>
            <p className="font-heading font-semibold">Seguinos</p>
            <ul className="mt-2 space-y-0.5 text-sm">
              {facebook ? (
                <li>
                  <a href={facebook} target="_blank" rel="noopener noreferrer" className={CLASE_ENLACE}>
                    Facebook
                  </a>
                </li>
              ) : null}
              {instagram ? (
                <li>
                  <a href={instagram} target="_blank" rel="noopener noreferrer" className={CLASE_ENLACE}>
                    Instagram
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="border-t border-background/20 px-4 py-4 text-center text-xs text-background/80">
        {config
          ? `© ${anio} ${config.store_name} — ${config.branch_name}. Todos los derechos reservados.`
          : `© ${anio} ${NOMBRE_MARCA}. Todos los derechos reservados.`}
      </p>
    </footer>
  );
}
