import { BarraInformativa } from "@/components/store/BarraInformativa";
import { Encabezado } from "@/components/store/Encabezado";
import { PieDePagina } from "@/components/store/PieDePagina";
import { WhatsAppFlotante } from "@/components/store/WhatsAppFlotante";
import { obtenerConfiguracion } from "@/services/configuracion";
import { esNumeroWhatsApp } from "@/utils/whatsapp";

// La tienda se renderiza por petición: los datos salen de Supabase y un cambio debe verse de inmediato.
// Así `pnpm build` nunca consulta la base ni intenta prerenderizar (y los servicios no capturan la señal de
// "uso dinámico" de Next al leer cookies).
export const dynamic = "force-dynamic";

/**
 * Estructura común del portal público. Nunca lanza: si la configuración no está disponible,
 * la barra, el encabezado y el footer se muestran con lo fijo de marca y sin enlaces de WhatsApp ni contacto.
 */
export default async function StoreLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const resultado = await obtenerConfiguracion();
  const config = resultado.ok ? resultado.data : null;
  const numeroWhatsApp = esNumeroWhatsApp(config?.whatsapp_number) ? config.whatsapp_number : null;

  return (
    <>
      <BarraInformativa numeroWhatsApp={numeroWhatsApp} />
      <Encabezado />
      <main>{children}</main>
      <PieDePagina config={config} />
      <WhatsAppFlotante numeroWhatsApp={numeroWhatsApp} />
    </>
  );
}
