import { BARRA_INFORMATIVA } from "@/lib/content/marca";
import { armarUrlWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

/**
 * Barra superior con el texto de la spec 78. La parte "Consultanos por WhatsApp" es enlace solo si hay
 * número válido; sin número queda como texto plano. En mobile se muestra la versión corta.
 */
export function BarraInformativa({ numeroWhatsApp, plantilla }: { numeroWhatsApp: string | null; plantilla?: string }) {
  const url = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaGeneral(plantilla));

  function Enlace({ texto }: { texto: string }) {
    return url ? (
      <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2 hover:no-underline">
        {texto}
      </a>
    ) : (
      <span className="font-semibold">{texto}</span>
    );
  }

  return (
    <div data-testid="barra-informativa" className="bg-accent text-accent-foreground">
      <p className="mx-auto max-w-7xl px-4 py-2 text-center text-xs sm:text-sm">
        <span className="sm:hidden">
          {BARRA_INFORMATIVA.corto.texto} <Enlace texto={BARRA_INFORMATIVA.corto.enlace} />
        </span>
        <span className="hidden sm:inline">
          {BARRA_INFORMATIVA.largo.texto} <Enlace texto={BARRA_INFORMATIVA.largo.enlace} />
        </span>
      </p>
    </div>
  );
}
