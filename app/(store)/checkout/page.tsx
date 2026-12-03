import type { Metadata } from "next";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { FormularioCheckout } from "@/components/store/FormularioCheckout";
import { obtenerConfiguracionCompra } from "@/services/configuracion-compra";
import { mensajeConsultaEnvio } from "@/utils/plantillas";
import { armarUrlWhatsApp } from "@/utils/whatsapp";

export const metadata: Metadata = {
  title: "Finalizar compra",
  description: "Completá tus datos para confirmar el pedido. Pagás por transferencia y retirás en el local.",
};

export default async function CheckoutPage() {
  const config = await obtenerConfiguracionCompra();
  if (!config.ok) return <DatosNoDisponibles href="/checkout" />;

  const { compraHabilitada, numeroWhatsApp, shippingTemplate, phone, email, address, openingHours, pickupText } = config.data;
  const urlConsultaEnvio = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaEnvio(shippingTemplate));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Finalizar compra</h1>
      <div className="mt-6">
        <FormularioCheckout
          compraHabilitada={compraHabilitada}
          address={address}
          openingHours={openingHours}
          pickupText={pickupText}
          urlConsultaEnvio={urlConsultaEnvio}
          contacto={{ phone, email }}
        />
      </div>
    </div>
  );
}
