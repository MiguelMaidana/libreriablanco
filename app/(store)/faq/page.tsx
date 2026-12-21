import type { Metadata, ResolvingMetadata } from "next";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { AcordeonFaq } from "@/components/store/AcordeonFaq";
import { PREGUNTAS_FRECUENTES } from "@/lib/content/faq";
import { obtenerConfiguracion } from "@/services/configuracion";
import { esNumeroWhatsApp } from "@/utils/whatsapp";
import { imagenOpenGraphPadre, metadataPagina } from "@/lib/seo/metadatos";

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const config = await obtenerConfiguracion();
  return metadataPagina({ entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL }, ruta: "/faq", titulo: "Preguntas frecuentes", descripcion: "Respuestas sobre envíos, medios de pago, stock y listas de útiles de Librería Blanco.", imagenGenerica: await imagenOpenGraphPadre(parent), noindex: !config.ok });
}

export default async function FaqPage() {
  // El contenido es fijo, pero con la configuración no disponible se muestra el mensaje amigable (decisión del plan).
  const config = await obtenerConfiguracion();
  if (!config.ok) return <DatosNoDisponibles href="/faq" />;

  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Preguntas frecuentes</h1>
      <div className="mt-6">
        <AcordeonFaq items={PREGUNTAS_FRECUENTES} numeroWhatsApp={numeroWhatsApp} />
      </div>
    </div>
  );
}
