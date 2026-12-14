import Link from "next/link";
import { identidadPublica } from "@/services/legales-datos";
import { obtenerConfiguracion } from "@/services/configuracion";
import { esNumeroWhatsApp } from "@/utils/whatsapp";
import { AvisoCarrito } from "./AvisoCarrito";
import { BarraInformativa } from "./BarraInformativa";
import { Encabezado } from "./Encabezado";
import { PieDePagina } from "./PieDePagina";
import { WhatsAppFlotante } from "./WhatsAppFlotante";
import { NavegacionInferior } from "./NavegacionInferior";

/**
 * Estructura común del portal público: barra, encabezado, contenido, footer, botón flotante y aviso del carrito.
 * La usan el layout del grupo `(store)` y el 404 global. Nunca lanza: si la configuración no está disponible,
 * la barra, el encabezado y el footer se muestran con lo fijo de marca y sin enlaces de WhatsApp ni contacto.
 */
export async function EstructuraTienda({ children }: Readonly<{ children: React.ReactNode }>) {
  const [resultado,legal] = await Promise.all([obtenerConfiguracion(),identidadPublica()]);
  const config = resultado.ok ? resultado.data : null;
  const numeroWhatsApp = esNumeroWhatsApp(config?.whatsapp_number) ? config.whatsapp_number : null;

  return (
    <>
      <Link data-testid="revocacion-inicial" href="/arrepentimiento" className="flex min-h-11 items-center justify-center bg-primary px-2 text-center text-sm font-bold text-primary-foreground underline">BOTÓN DE ARREPENTIMIENTO</Link>
      <BarraInformativa numeroWhatsApp={numeroWhatsApp} plantilla={config?.whatsapp_general_template} />
      <Encabezado />
      <main className="store-main">{children}</main>
      <PieDePagina legal={legal} config={config} />
      <WhatsAppFlotante numeroWhatsApp={numeroWhatsApp} plantilla={config?.whatsapp_general_template} />
      <NavegacionInferior config={config} />
      <AvisoCarrito />
    </>
  );
}
