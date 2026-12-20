import type { Metadata } from "next";
import Link from "next/link";
import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { DatosTransferencia } from "@/components/store/DatosTransferencia";
import { EstadoPagoMercadoPago } from "./EstadoPagoMercadoPago";
import { obtenerConfiguracionCompra, obtenerDatosTransferencia } from "@/services/configuracion-compra";
import { obtenerPedidoPorToken } from "@/services/compra-datos";
import { obtenerEstadoPagoMercadoPago } from "@/services/mercado-pago";
import { formatearPrecio } from "@/utils/formato";
import { mensajeComprobante, mensajeConsultaEnvio } from "@/utils/plantillas";
import { armarUrlWhatsApp } from "@/utils/whatsapp";

export const metadata: Metadata = {
  title: "Pedido recibido",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type SearchParamsCrudos = Record<string, string | string[] | undefined>;

function primerValor(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

function PedidoNoEncontrado() {
  return (
    <section
      data-testid="pedido-no-encontrado"
      className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center"
    >
      <h1 className="font-heading text-2xl font-bold">No encontramos ese pedido</h1>
      <p className="text-muted-foreground">
        El enlace puede estar incompleto o ser incorrecto. Si hiciste una compra, buscá el enlace que se mostró al confirmarla.
      </p>
      <Link href="/tienda" className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90">
        Ir a la tienda
      </Link>
    </section>
  );
}

export default async function CompraExitosaPage({ searchParams }: { searchParams: Promise<SearchParamsCrudos> }) {
  const crudos = await searchParams;
  const token = primerValor(crudos.token).trim();

  const [config, pedido, estadoPago] = await Promise.all([
    obtenerConfiguracionCompra(),
    obtenerPedidoPorToken(token),
    obtenerEstadoPagoMercadoPago(token),
  ]);

  if (!config.ok || !pedido.ok) return <DatosNoDisponibles href="/tienda" />;
  if (!pedido.data) return <PedidoNoEncontrado />;
  if (!estadoPago) return <DatosNoDisponibles href="/tienda" />;

  const { numeroPedido, total } = pedido.data;
  const { numeroWhatsApp, proofTemplate, shippingTemplate, address, openingHours, pickupText } = config.data;
  const urlConsultaEnvio = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaEnvio(shippingTemplate, numeroPedido));

  if (estadoPago?.paymentMethod === "MERCADO_PAGO") {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
        <EstadoPagoMercadoPago inicial={estadoPago} />
        <section aria-labelledby="titulo-retiro" className="rounded-lg border border-border bg-card p-4">
          <h2 id="titulo-retiro" className="font-heading text-lg font-bold">Retiro en Sucursal Murguiondo</h2>
          <p className="mt-2">Retiro en Sucursal Murguiondo{address?.trim() ? ` — ${address.trim()}` : ""}</p>
          {openingHours ? <p className="text-muted-foreground">{openingHours}</p> : null}
          <p className="mt-2 text-muted-foreground">
            Retirás en el local una vez aprobado el pago. Te avisamos por WhatsApp cuándo podés acercarte.
          </p>
          {urlConsultaEnvio ? (
            <p className="mt-2">
              ¿Necesitás envío?{" "}
              <a href={urlConsultaEnvio} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
                Consultanos por WhatsApp
              </a>
              .
            </p>
          ) : null}
        </section>
      </div>
    );
  }

  if (estadoPago.paymentMethod !== "BANK_TRANSFER") return <DatosNoDisponibles href="/tienda" />;
  if (estadoPago.orderStatus !== "NEW") {
    const cancelado = estadoPago.orderStatus === "CANCELLED";
    if (!cancelado && estadoPago.orderStatus !== "CONFIRMED" && estadoPago.orderStatus !== "COMPLETED") {
      return <DatosNoDisponibles href="/tienda" />;
    }
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-heading text-3xl font-bold">{cancelado ? "Pedido cancelado" : "Pago confirmado"}</h1>
        <p className="mt-2">Número de pedido: <strong data-testid="numero-pedido">{numeroPedido}</strong></p>
      </div>
    );
  }

  const urlComprobante = armarUrlWhatsApp(numeroWhatsApp, mensajeComprobante(proofTemplate, numeroPedido, total));
  const transferencia = await obtenerDatosTransferencia();
  if (!transferencia.ok) return <DatosNoDisponibles href="/tienda" />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="font-heading text-3xl font-bold">¡Recibimos tu pedido!</h1>
        <p className="mt-2 text-lg">
          Número de pedido: <strong data-testid="numero-pedido">{numeroPedido}</strong>
        </p>
        <p className="text-lg">
          Total a transferir: <strong data-testid="total-pedido">{formatearPrecio(total)}</strong>
        </p>
      </header>

      <DatosTransferencia datos={transferencia.data} />

      <section aria-labelledby="titulo-comprobante" className="rounded-lg border border-border bg-card p-4 shadow-card">
        <h2 id="titulo-comprobante" className="font-heading text-lg font-bold">
          Enviá el comprobante
        </h2>
        <p className="mt-2 text-muted-foreground">
          Una vez hecha la transferencia, mandanos el comprobante por WhatsApp para confirmar tu pedido.
        </p>
        {urlComprobante ? (
          <div className="mt-4">
            <BotonWhatsApp url={urlComprobante}>Enviar comprobante por WhatsApp</BotonWhatsApp>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="titulo-retiro" className="rounded-lg border border-border bg-card p-4">
        <h2 id="titulo-retiro" className="font-heading text-lg font-bold">
          Retiro en Sucursal Murguiondo
        </h2>
        <p className="mt-2">Retiro en Sucursal Murguiondo{address?.trim() ? ` — ${address.trim()}` : ""}</p>
        {openingHours ? <p className="text-muted-foreground">{openingHours}</p> : null}
        <p className="mt-2 text-muted-foreground">{pickupText}</p>
        {urlConsultaEnvio ? (
          <p className="mt-2">
            ¿Necesitás envío?{" "}
            <a href={urlConsultaEnvio} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
              Consultanos por WhatsApp
            </a>
            .
          </p>
        ) : null}
      </section>

      <p>
        <Link href="/tienda" className="font-semibold text-primary underline">
          Seguir comprando
        </Link>
      </p>
    </div>
  );
}
