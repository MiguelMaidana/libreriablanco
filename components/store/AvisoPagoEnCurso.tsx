import Link from "next/link";
import type { PagoPendienteMercadoPago } from "@/types/mercado-pago";
import { armarUrlWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

type Props = {
  pago: PagoPendienteMercadoPago;
  numeroWhatsApp: string | null;
  plantillaGeneral: string;
};

export function AvisoPagoEnCurso({ pago, numeroWhatsApp, plantillaGeneral }: Props) {
  const { numeroPedido, token } = pago;
  const pedido = `/compra-exitosa?token=${token}`;
  if (pago.pedidoCancelado) {
    const url = armarUrlWhatsApp(numeroWhatsApp, `${mensajeConsultaGeneral(plantillaGeneral)}\nPedido ${numeroPedido}`);
    return (
      <>
        Hay un pago registrado para el pedido{" "}
        <Link href={pedido} className="font-semibold underline">{numeroPedido}</Link>, que fue cancelado.{" "}
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            Escribinos por WhatsApp para resolverlo.
          </a>
        ) : <Link href="/contacto" className="font-semibold underline">Contactanos para resolverlo.</Link>}
      </>
    );
  }
  return (
    <>
      Tenés un pago de Mercado Pago en curso para el pedido {numeroPedido}.{" "}
      <Link href={pedido} className="font-semibold underline">Retomalo desde tu pedido</Link>
      {" "}o esperá unos minutos.
    </>
  );
}
