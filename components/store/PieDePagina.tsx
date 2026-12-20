import type { Identidad } from "@/types/legales";
import { enlacesLegales } from "@/lib/content/legales";
import Link from "next/link";
import { NOMBRE_MARCA, TEXTO_FOOTER } from "@/lib/content/marca";
import type { ConfiguracionTienda } from "@/types/catalogo";
import { hrefTelefono, urlHttpsSegura } from "@/utils/enlaces-seguros";

const ENLACES = [
  { href: "/", texto: "Inicio" },
  { href: "/tienda", texto: "Tienda" },
  { href: "/contacto", texto: "Contacto" },
  { href: "/faq", texto: "Preguntas frecuentes" },
  { href: "/arrepentimiento", texto: "BOTÓN DE ARREPENTIMIENTO" },
] as const;

// inline-block + py-1.5: área de toque cómoda en mobile sin cambiar el aspecto.
const CLASE_ENLACE = "inline-block py-1.5 text-background/80 hover:text-background hover:underline";

/**
 * Footer común. Cada dato nulo (o sin formato válido) no genera enlace ni fila vacía.
 * Con la configuración no disponible (`config = null`) conserva la marca y los enlaces legales.
 */
export function PieDePagina({ config,legal }: { legal?:Identidad|null; config: ConfiguracionTienda | null }) {
  const anio = new Date().getFullYear();
  const telefono = config?.phone ?? null;
  const hrefTel = hrefTelefono(telefono);
  const facebook = urlHttpsSegura(config?.facebook_url);
  const instagram = urlHttpsSegura(config?.instagram_url);
  const direccionChilavert = config?.chilavert_address?.trim() || null;
  const nombreChilavert = config?.chilavert_branch_name?.trim() || null;
  // Chilavert solo se publica con nombre y dirección; nunca se presenta como retiro.
  const mostrarChilavert = Boolean(nombreChilavert && direccionChilavert);
  const hayContacto = Boolean(config?.address || telefono || config?.opening_hours || mostrarChilavert);
  const hayRedes = Boolean(facebook || instagram);

  return (
    <footer className="pie-legal mt-16 bg-foreground text-background">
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
              {config?.address ? (
                <li>
                  <span className="block font-medium text-background">{config.branch_name} · sucursal central</span>
                  {config.address}
                </li>
              ) : null}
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
              {mostrarChilavert ? (
                <li>
                  <span className="block font-medium text-background">{nombreChilavert}</span>
                  {direccionChilavert}
                </li>
              ) : null}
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

      <section aria-label="Información legal" className="mx-auto grid max-w-7xl gap-4 px-5 py-6 text-sm [overflow-wrap:anywhere] md:grid-cols-3">
        <div>
          {legal && <p>{legal.business_name} · CUIT {legal.tax_id}<br/>{legal.address}</p>}
          {config?.email && <p>{config.email}</p>}
          {legal?.fiscal_url ? <a className="inline-block py-2" href={legal.fiscal_url} rel="noreferrer">
            <img src="https://www.afip.gob.ar/images/f960/DATAWEB.jpg" width="80" height="110" alt="Data Fiscal 960/D"/>
          </a> : legal && <p>Data Fiscal (ejemplo)</p>}
        </div>
        <div className="grid content-start gap-3 underline">
          <Link href="/terminos-y-condiciones">Términos y condiciones</Link>
          <Link href="/privacidad">Política de privacidad</Link>
          <Link href="/libro-de-quejas">libro de quejas on-line</Link>
        </div>
        <div className="grid content-start gap-4 font-semibold underline">
          <a href={enlacesLegales.federal}>Defensa de las y los Consumidores. Para reclamos Ingrese aquí</a>
          <a href={enlacesLegales.ciudad}>Dirección General de Defensa y Protección al Consumidor<br/>Para consultas y/o denuncias Ingrese aquí</a>
        </div>
      </section>
      <p className="border-t border-background/20 px-4 py-4 text-center text-xs text-background/80">
        {config
          ? `© ${anio} ${config.store_name} — ${config.branch_name}. Todos los derechos reservados.`
          : `© ${anio} ${NOMBRE_MARCA}. Todos los derechos reservados.`}
      </p>
    </footer>
  );
}
