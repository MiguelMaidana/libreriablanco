import type { PreguntaFrecuente } from "@/lib/content/faq";
import { armarUrlWhatsApp } from "@/utils/whatsapp";

/** Acordeón con `<details>/<summary>` nativos (operable con teclado y sin JavaScript). */
export function AcordeonFaq({ items, numeroWhatsApp }: { items: readonly PreguntaFrecuente[]; numeroWhatsApp: string | null }) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((item) => {
        const url = item.consultaWhatsApp ? armarUrlWhatsApp(numeroWhatsApp, item.mensajeWhatsApp) : null;
        return (
          <details key={item.pregunta} className="rounded-lg border border-border bg-card shadow-card">
            <summary className="cursor-pointer select-none px-4 py-3 font-semibold">{item.pregunta}</summary>
            <div className="px-4 pb-4 text-muted-foreground">
              <p>{item.respuesta}</p>
              {url ? (
                <p className="mt-2">
                  <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                    Consultanos por WhatsApp
                  </a>
                </p>
              ) : null}
            </div>
          </details>
        );
      })}
    </div>
  );
}
