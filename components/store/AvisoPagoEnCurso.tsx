import Link from "next/link";
import { armarUrlWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

type Props = {
  numeroWhatsApp: string | null;
  plantillaGeneral: string;
};

export function AvisoPagoEnCurso({ numeroWhatsApp, plantillaGeneral }: Props) {
  const url = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaGeneral(plantillaGeneral));
  return (
    <>
      Hay un pago en curso para este email. Revisá el mail de confirmación.{" "}
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
          Escribinos por WhatsApp para resolverlo.
        </a>
      ) : <Link href="/contacto" className="font-semibold underline">Contactanos para resolverlo.</Link>}
    </>
  );
}
