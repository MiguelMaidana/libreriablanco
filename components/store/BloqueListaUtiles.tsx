import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import { LISTA_UTILES } from "@/lib/content/marca";
import { armarUrlWhatsApp, mensajeListaUtiles } from "@/utils/whatsapp";

/** "¿Tenés la lista de útiles?" con botón de WhatsApp. Sin número válido no hay a dónde mandarla: no se muestra. */
export function BloqueListaUtiles({ numeroWhatsApp }: { numeroWhatsApp: string | null }) {
  const url = armarUrlWhatsApp(numeroWhatsApp, mensajeListaUtiles());
  if (!url) return null;

  return (
    <section aria-labelledby="titulo-lista-utiles" className="mx-auto max-w-7xl px-4 py-10">
      <div className="flex flex-col items-start gap-4 rounded-lg border border-border bg-card p-6 shadow-card md:flex-row md:items-center md:justify-between">
        <div>
          <h2 id="titulo-lista-utiles" className="font-heading text-2xl font-bold">
            {LISTA_UTILES.titulo}
          </h2>
          <p className="mt-1 text-muted-foreground">{LISTA_UTILES.texto}</p>
        </div>
        <BotonWhatsApp url={url}>{LISTA_UTILES.boton}</BotonWhatsApp>
      </div>
    </section>
  );
}
