import { IconoWhatsApp } from "./Iconos";

type Props = {
  /** URL `wa.me` ya armada; con `null` (sin número válido) no se renderiza nada. */
  url: string | null;
  children: React.ReactNode;
  className?: string;
};

/** Enlace estilizado a WhatsApp: verde de la marca de WhatsApp con texto oscuro (el blanco no tiene contraste). */
export function BotonWhatsApp({ url, children, className }: Props) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-whatsapp px-5 py-2.5 font-semibold text-foreground hover:opacity-90 ${className ?? ""}`}
    >
      <IconoWhatsApp />
      {children}
    </a>
  );
}
