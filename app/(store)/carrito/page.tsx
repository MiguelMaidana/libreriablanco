import type { Metadata } from "next";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { ContenidoCarrito } from "@/components/store/ContenidoCarrito";
import { obtenerConfiguracionCompra } from "@/services/configuracion-compra";
import { mensajeConsultaEnvio } from "@/utils/plantillas";
import { armarUrlWhatsApp } from "@/utils/whatsapp";

export const metadata: Metadata = {
  title: "Carrito",
  description: "Revisá los productos de tu carrito antes de finalizar la compra.",
  robots: { index: false, follow: true },
};

export default async function CarritoPage() {
  const config = await obtenerConfiguracionCompra();
  if (!config.ok) return <DatosNoDisponibles href="/carrito" />;

  const { compraHabilitada, compraPausada, numeroWhatsApp, shippingTemplate, phone, email } = config.data;
  const urlConsultaEnvio = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaEnvio(shippingTemplate));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Tu carrito</h1>
      <div className="mt-6">
        <ContenidoCarrito
          compraHabilitada={compraHabilitada}
          urlConsultaEnvio={urlConsultaEnvio}
          contacto={{ phone, email }}
          compraPausada={compraPausada}
        />
      </div>
    </div>
  );
}
