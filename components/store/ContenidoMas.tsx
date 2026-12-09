import Link from "next/link";
import { NOMBRE_MARCA } from "@/lib/content/marca";
import type { ConfiguracionTienda } from "@/types/catalogo";
import { hrefTelefono, urlHttpsSegura } from "@/utils/enlaces-seguros";

const ENLACES = [
  { href: "/contacto", texto: "Contacto" },
  { href: "/faq", texto: "Preguntas frecuentes" },
  { href: "/arrepentimiento", texto: "Botón de arrepentimiento" },
] as const;

export function ContenidoMas({ config, onNavigate }: { config: ConfiguracionTienda | null; onNavigate: () => void }) {
  const telefono = config?.phone ?? null;
  const hrefTel = hrefTelefono(telefono);
  const facebook = urlHttpsSegura(config?.facebook_url);
  const instagram = urlHttpsSegura(config?.instagram_url);

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <section aria-labelledby="mas-comercio">
        <h2 id="mas-comercio" className="font-heading font-bold">{config?.store_name ?? NOMBRE_MARCA}</h2>
        <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
          {config?.address ? <li>{config.address}</li> : null}
          {telefono ? <li>{hrefTel ? <a href={hrefTel} className="underline">{telefono}</a> : telefono}</li> : null}
          {config?.email ? <li><a href={`mailto:${config.email}`} className="underline">{config.email}</a></li> : null}
          {config?.opening_hours ? <li>{config.opening_hours}</li> : null}
        </ul>
      </section>
      <nav aria-label="Más opciones">
        <ul className="space-y-1">
          {ENLACES.map(({ href, texto }) => (
            <li key={href}>
              <Link href={href} onClick={onNavigate} className="inline-flex min-h-11 items-center py-2 font-semibold text-primary underline">{texto}</Link>
            </li>
          ))}
        </ul>
      </nav>
      {facebook || instagram ? (
        <nav aria-label="Redes sociales" className="sm:col-span-2">
          <h2 className="font-heading font-bold">Seguinos</h2>
          <ul className="mt-1 flex gap-4">
            {facebook ? <li><a href={facebook} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">Facebook</a></li> : null}
            {instagram ? <li><a href={instagram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">Instagram</a></li> : null}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
