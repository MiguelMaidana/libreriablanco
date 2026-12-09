"use client";

import { IconoWhatsApp } from "@/components/shared/Iconos";
import { armarUrlWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

/**
 * Botón flotante de WhatsApp (abajo a la derecha) con el mensaje de consulta general. Sin número válido, no se renderiza.
 * En mobile se usa el acceso de la navegación inferior.
 */
export function WhatsAppFlotante({ numeroWhatsApp, plantilla }: { numeroWhatsApp: string | null; plantilla?: string }) {
  const url = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaGeneral(plantilla));
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Consultanos por WhatsApp"
      data-testid="whatsapp-flotante"
      className="fixed bottom-4 right-4 z-50 hidden h-14 w-14 items-center justify-center rounded-full bg-whatsapp text-foreground shadow-card-hover hover:opacity-90 md:flex"
    >
      <IconoWhatsApp className="h-7 w-7 sm:h-8 sm:w-8" />
    </a>
  );
}
