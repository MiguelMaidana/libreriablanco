import type { Metadata } from "next";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { AcordeonFaq } from "@/components/store/AcordeonFaq";
import { PREGUNTAS_FRECUENTES } from "@/lib/content/faq";
import { obtenerConfiguracion } from "@/services/configuracion";
import { esNumeroWhatsApp } from "@/utils/whatsapp";

export const metadata: Metadata = {
  title: "Preguntas frecuentes",
  description: "Respuestas sobre envíos, medios de pago, stock y listas de útiles de Librería Blanco.",
};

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
