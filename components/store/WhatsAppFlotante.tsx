"use client";

import { usePathname } from "next/navigation";
import { IconoWhatsApp } from "@/components/shared/Iconos";
import { armarUrlWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

/**
 * Botón flotante de WhatsApp (abajo a la derecha) con el mensaje de consulta general. Sin número válido, no se renderiza.
 * Mobile: más chico, y oculto en el checkout (ahí ya hay un enlace de consulta y el botón tapa el formulario).
 */
export function WhatsAppFlotante({ numeroWhatsApp, plantilla }: { numeroWhatsApp: string | null; plantilla?: string }) {
  const pathname = usePathname();
  const url = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaGeneral(plantilla));
  if (!url) return null;

  const visibilidad = pathname === "/checkout" ? "hidden sm:flex" : "flex";

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Consultanos por WhatsApp"
      data-testid="whatsapp-flotante"
      className={`fixed bottom-3 right-3 z-50 ${visibilidad} h-12 w-12 items-center justify-center rounded-full bg-whatsapp text-foreground shadow-card-hover hover:opacity-90 sm:bottom-4 sm:right-4 sm:h-14 sm:w-14`}
    >
      <IconoWhatsApp className="h-7 w-7 sm:h-8 sm:w-8" />
    </a>
  );
}
