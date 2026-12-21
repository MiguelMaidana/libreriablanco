import type { Metadata } from "next";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { FormularioCheckout } from "@/components/store/FormularioCheckout";
import { obtenerConfiguracionCompra } from "@/services/configuracion-compra";
import { mercadoPagoDisponible } from "@/services/mercado-pago";
import { MENSAJE_COMPRA_NO_DISPONIBLE, MENSAJE_COMPRA_PAUSADA } from "@/lib/content/compra";
import { mensajeConsultaEnvio } from "@/utils/plantillas";
import { armarUrlWhatsApp } from "@/utils/whatsapp";

export const metadata: Metadata = {
  title: "Finalizar compra",
  description: "Completá tus datos, elegí cómo pagar y coordiná el retiro en el local.",
  robots: { index: false, follow: true },
};

export default async function CheckoutPage() {
  const config = await obtenerConfiguracionCompra();
  if (!config.ok) return <DatosNoDisponibles href="/checkout" />;

  const { compraHabilitada, compraPausada, numeroWhatsApp, shippingTemplate, phone, email, address, openingHours, pickupText } = config.data;
  const urlConsultaEnvio = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaEnvio(shippingTemplate));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Finalizar compra</h1>
      <div className="mt-6">
        <FormularioCheckout
          compraHabilitada={compraHabilitada}
          mercadoPagoHabilitado={mercadoPagoDisponible()}
          address={address}
          openingHours={openingHours}
          pickupText={pickupText}
          urlConsultaEnvio={urlConsultaEnvio}
          numeroWhatsApp={numeroWhatsApp}
          plantillaGeneral={config.data.whatsappGeneralTemplate}
          contacto={{ phone, email }}
          mensajeNoDisponible={compraPausada ? MENSAJE_COMPRA_PAUSADA : MENSAJE_COMPRA_NO_DISPONIBLE}
        />
      </div>
    </div>
  );
}
