"use client";

import Link from "next/link";
import { AvisoPagoEnCurso } from "./AvisoPagoEnCurso";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { confirmarPedidoAction, iniciarPagoMercadoPagoAction } from "@/app/(store)/checkout/actions";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { CampoTrampa } from "@/components/shared/CampoTrampa";
import { almacenCarrito } from "@/lib/carrito/almacen";
import { useCarrito } from "@/lib/carrito/useCarrito";
import {
  MENSAJE_COMPRA_NO_DISPONIBLE,
  MENSAJE_COMPRA_PAUSADA,
  MENSAJE_ERROR_AMIGABLE,
  textoNoDisponible,
  textoPrecioCambio,
} from "@/lib/content/compra";
import { CAMPO_TRAMPA, LARGOS_MAXIMOS } from "@/lib/validations/campos";
import { validarCheckout } from "@/lib/validations/checkout";
import type { CambioCarrito, LineaCarrito } from "@/types/pedidos";
import { claveDe, totalCarrito } from "@/utils/carrito";
import { formatearPrecio } from "@/utils/formato";
import { ResumenPedido } from "./ResumenPedido";
import { SeccionFactura, type ValoresFactura } from "./SeccionFactura";

const CLASE_OPCION_PAGO = "flex items-start gap-3 rounded-md border border-border p-3";
const CLASE_RADIO = "mt-0.5 size-5 shrink-0 accent-primary";

type Props = {
  compraHabilitada: boolean;
  mercadoPagoHabilitado: boolean;
  address: string | null;
  openingHours: string | null;
  pickupText: string;
  /** Enlace de WhatsApp para consultar por envío, ya armado; `null` si no hay número configurado. */
  urlConsultaEnvio: string | null;
  numeroWhatsApp: string | null;
  plantillaGeneral: string;
  contacto: { phone: string | null; email: string | null };
  mensajeNoDisponible: string;
};

type Valores = {
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
} & ValoresFactura;

const VALORES_INICIALES: Valores = {
  nombre: "",
  apellido: "",
  email: "",
  telefono: "",
  tipoDocumento: "CUIT",
  numeroDocumento: "",
  condicionFiscal: "",
  razonSocial: "",
};

/** Orden de los campos en pantalla: el foco va al primero que tenga error. */
const ORDEN_CAMPOS = [
  "nombre",
  "apellido",
  "email",
  "telefono",
  "numeroDocumento",
  "condicionFiscal",
  "razonSocial",
];

/** Clave de idempotencia de la solicitud. `crypto.randomUUID` solo existe en contextos seguros: hay un respaldo. */
function generarClaveSolicitud(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function mensajesDeCambios(cambios: CambioCarrito[], previas: readonly LineaCarrito[]): string[] {
  const nombres = new Map(previas.map((linea) => [claveDe(linea), linea.nombre]));
  return cambios.map((cambio) =>
    cambio.tipo === "no-disponible"
      ? textoNoDisponible(cambio.nombre ?? nombres.get(cambio.clave) ?? null)
      : textoPrecioCambio(cambio.nombre, formatearPrecio(cambio.anterior), formatearPrecio(cambio.actual)),
  );
}

/** Formulario de `/checkout`: datos del comprador, factura opcional y confirmación del pedido por una Server Action. */
export function FormularioCheckout({
  compraHabilitada,
  mercadoPagoHabilitado,
  address,
  openingHours,
  pickupText,
  urlConsultaEnvio,
  numeroWhatsApp,
  plantillaGeneral,
  contacto,
  mensajeNoDisponible,
}: Props) {
  const router = useRouter();
  const carrito = useCarrito();
  const [enviando, iniciarEnvio] = useTransition();
  const [valores, setValores] = useState<Valores>(VALORES_INICIALES);
  const [facturaAbierta, setFacturaAbierta] = useState(false);
  const [trampa, setTrampa] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensajeGeneral, setMensajeGeneral] = useState<ReactNode>(null);
  const [avisosCambios, setAvisosCambios] = useState<string[]>([]);
  const [tokenPedido, setTokenPedido] = useState<string | null>(null);
  const [metodoPago, setMetodoPago] = useState<"BANK_TRANSFER" | "MERCADO_PAGO">("BANK_TRANSFER");
  // Se genera una vez al montar y se reutiliza en los reintentos de esta visita (doble clic, red caída).
  const [clavesSolicitud] = useState(() => ({
    BANK_TRANSFER: generarClaveSolicitud(),
    MERCADO_PAGO: generarClaveSolicitud(),
  }));
  const resumenErrores = useRef<HTMLDivElement>(null);

  function cambiar(cambios: Partial<Valores>) {
    setValores((actuales) => ({ ...actuales, ...cambios }));
  }

  function enfocarPrimerError(mapa: Record<string, string>) {
    const primero = ORDEN_CAMPOS.find((campo) => mapa[campo]);
    if (primero) document.getElementById(primero)?.focus();
    else resumenErrores.current?.focus();
  }

  function entradaDelFormulario(lineas: readonly LineaCarrito[], medio: "BANK_TRANSFER" | "MERCADO_PAGO") {
    return {
      ...valores,
      claveSolicitud: clavesSolicitud[medio],
      facturaAbierta,
      [CAMPO_TRAMPA]: trampa,
      lineas: lineas.map((linea) => ({
        productoId: linea.productoId,
        varianteId: linea.varianteId,
        cantidad: linea.cantidad,
        precioVisto: linea.precio,
      })),
    };
  }

  function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando || !carrito.cargado || carrito.lineas.length === 0) return;

    const lineasEnviadas = carrito.lineas;
    const entrada = entradaDelFormulario(lineasEnviadas, metodoPago);
    setMensajeGeneral(null);
    setAvisosCambios([]);

    // La validación del navegador es solo UX: el servidor valida otra vez.
    const previa = validarCheckout(entrada);
    if (!previa.ok && !previa.esBot) {
      setErrores(previa.errores);
      enfocarPrimerError(previa.errores);
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        if (metodoPago === "MERCADO_PAGO") {
          const resultado = await iniciarPagoMercadoPagoAction(entrada);
          switch (resultado.tipo) {
            case "ok":
              try {
                sessionStorage.setItem(
                  "lb-mp-carrito-" + resultado.token,
                  JSON.stringify(
                    lineasEnviadas.map((linea) => ({
                      productoId: linea.productoId,
                      varianteId: linea.varianteId,
                      cantidad: linea.cantidad,
                      precio: linea.precio,
                    })),
                  ),
                );
              } catch {
                // Si el almacenamiento temporal no está disponible, se conserva el carrito.
              }
              window.location.assign(resultado.url);
              return;
            case "campos":
              setErrores(resultado.errores);
              if (resultado.errores.carrito || resultado.errores.general || resultado.errores.claveSolicitud) {
                setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
              }
              enfocarPrimerError(resultado.errores);
              return;
            case "cambios":
              setAvisosCambios(mensajesDeCambios(resultado.cambios, lineasEnviadas));
              almacenCarrito().reemplazar(resultado.lineas);
              resumenErrores.current?.focus();
              return;
            case "sin-whatsapp":
              setMensajeGeneral(MENSAJE_COMPRA_NO_DISPONIBLE);
              return;
            case "no-disponible":
              setMensajeGeneral("Mercado Pago no está disponible. Elegí transferencia para continuar.");
              return;
            case "compra-pausada":
              setMensajeGeneral(MENSAJE_COMPRA_PAUSADA);
              return;
            case "pago-pendiente":
              setMensajeGeneral(<AvisoPagoEnCurso numeroWhatsApp={numeroWhatsApp} plantillaGeneral={plantillaGeneral} />);
              return;
            default:
              if ("token" in resultado && resultado.token) {
                try {
                  sessionStorage.setItem(
                    "lb-mp-carrito-" + resultado.token,
                    JSON.stringify(
                      lineasEnviadas.map((linea) => ({
                        productoId: linea.productoId,
                        varianteId: linea.varianteId,
                        cantidad: linea.cantidad,
                        precio: linea.precio,
                      })),
                    ),
                  );
                } catch {
                  // Si el almacenamiento temporal no está disponible, se conserva el carrito.
                }
                setTokenPedido(resultado.token);
                setMensajeGeneral("No pudimos abrir el pago. Guardá el enlace para retomarlo más tarde.");
                return;
              }
              setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
              return;
          }
        }

        const resultado = await confirmarPedidoAction(entrada);
        switch (resultado.tipo) {
          case "ok":
            // Se vacía antes de navegar: el enlace del pedido no vence y no debe borrar un carrito nuevo al reabrirlo.
            almacenCarrito().vaciar();
            setTokenPedido(resultado.token);
            router.push(`/compra-exitosa?token=${resultado.token}`);
            return;
          case "campos":
            setErrores(resultado.errores);
            if (resultado.errores.carrito || resultado.errores.general || resultado.errores.claveSolicitud) {
              setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
            }
            enfocarPrimerError(resultado.errores);
            return;
          case "cambios":
            setAvisosCambios(mensajesDeCambios(resultado.cambios, lineasEnviadas));
            almacenCarrito().reemplazar(resultado.lineas);
            resumenErrores.current?.focus();
            return;
          case "sin-whatsapp":
            setMensajeGeneral(MENSAJE_COMPRA_NO_DISPONIBLE);
            return;
          case "pago-pendiente":
            setMensajeGeneral(<AvisoPagoEnCurso numeroWhatsApp={numeroWhatsApp} plantillaGeneral={plantillaGeneral} />);
            return;
          case "compra-pausada":
            setMensajeGeneral(MENSAJE_COMPRA_PAUSADA);
            return;
          default:
            setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
        }
      } catch {
        setMensajeGeneral(MENSAJE_ERROR_AMIGABLE);
      }
    });
  }

  if (tokenPedido) {
    return (
      <div role="status" className="rounded-lg border border-border bg-card p-6">
        <p className="text-lg font-semibold">{metodoPago === "MERCADO_PAGO" ? "No pudimos abrir el pago todavía." : "Confirmando tu pedido…"}</p>
        <p className="mt-2 text-muted-foreground">
          {metodoPago === "MERCADO_PAGO" ? "Retomá o consultá el estado del pago desde este enlace:" : "Si no se abre solo, entrá a tu pedido con este enlace:"}{" "}
          <Link href={`/compra-exitosa?token=${tokenPedido}`} className="font-semibold text-primary underline">
            Abrir mi pedido
          </Link>
        </p>
      </div>
    );
  }

  if (!carrito.cargado) {
    return (
      <p role="status" className="py-10 text-muted-foreground">
        Cargando carrito…
      </p>
    );
  }

  const avisos = avisosCambios.length > 0 && (
    <div role="alert" tabIndex={-1} ref={resumenErrores} className="rounded-lg border border-accent-foreground bg-accent p-4 text-accent-foreground">
      <p className="font-semibold">Actualizamos tu carrito antes de confirmar:</p>
      <ul className="mt-2 list-disc pl-5">
        {avisosCambios.map((aviso) => (
          <li key={aviso}>{aviso}</li>
        ))}
      </ul>
      {carrito.lineas.length > 0 ? <p className="mt-2">Revisá el resumen y confirmá de nuevo.</p> : null}
    </div>
  );

  if (carrito.lineas.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 py-6">
        {avisos}
        <p data-testid="carrito-vacio" className="text-lg font-semibold">
          Tu carrito está vacío.
        </p>
        <p className="text-muted-foreground">Agregá productos desde la tienda para armar tu pedido.</p>
        <Link
          href="/tienda"
          className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90"
        >
          Ir a la tienda
        </Link>
      </div>
    );
  }

  const hayErroresDeCampos = Object.keys(errores).some((campo) => ORDEN_CAMPOS.includes(campo));

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <form id="checkout-form" onSubmit={confirmar} noValidate className="relative flex flex-col gap-5">
        {avisos}

        {hayErroresDeCampos || mensajeGeneral ? (
          <div ref={avisosCambios.length === 0 ? resumenErrores : undefined} role="alert" tabIndex={-1} className="rounded-lg border border-accent-foreground bg-accent p-4 font-semibold text-accent-foreground">
            {mensajeGeneral ?? "Revisá los datos marcados e intentá nuevamente."}
          </div>
        ) : null}

        <p className="text-sm">Usamos tus datos para procesar, facturar y coordinar tu pedido. Consultá la <Link className="underline" href="/privacidad">Política de privacidad</Link>.</p>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 font-heading text-lg font-bold">Tus datos</legend>
          <CampoFormulario
            id="nombre"
            etiqueta="Nombre"
            valor={valores.nombre}
            onCambiar={(valor) => cambiar({ nombre: valor })}
            error={errores.nombre}
            autoComplete="given-name"
          />
          <CampoFormulario
            id="apellido"
            etiqueta="Apellido"
            valor={valores.apellido}
            onCambiar={(valor) => cambiar({ apellido: valor })}
            error={errores.apellido}
            autoComplete="family-name"
          />
          <CampoFormulario
            id="email"
            etiqueta="Email"
            tipo="email"
            inputMode="email"
            valor={valores.email}
            onCambiar={(valor) => cambiar({ email: valor })}
            error={errores.email}
            autoComplete="email"
            maxLength={LARGOS_MAXIMOS.email + 20}
          />
          <CampoFormulario
            id="telefono"
            etiqueta="Teléfono"
            tipo="tel"
            inputMode="tel"
            valor={valores.telefono}
            onCambiar={(valor) => cambiar({ telefono: valor })}
            error={errores.telefono}
            autoComplete="tel"
          />
        </fieldset>

        <SeccionFactura
          abierta={facturaAbierta}
          onAlternar={(abierta) => {
            setFacturaAbierta(abierta);
            if (!abierta) {
              cambiar({ numeroDocumento: "", condicionFiscal: "", razonSocial: "" });
              setErrores((previos) => {
                const copia = { ...previos };
                for (const campo of ["numeroDocumento", "condicionFiscal", "razonSocial"]) delete copia[campo];
                return copia;
              });
            }
          }}
          valores={valores}
          onCambiar={(cambios) => cambiar(cambios)}
          errores={errores}
        />

        <fieldset className="grid gap-3 rounded-lg border border-border bg-card p-4">
          <legend className="px-1 font-heading text-lg font-bold">Medio de pago</legend>
          <label className={`${CLASE_OPCION_PAGO} cursor-pointer has-[:checked]:border-primary has-[:checked]:bg-accent`}>
            <input
              type="radio"
              name="medio-pago"
              value="BANK_TRANSFER"
              checked={metodoPago === "BANK_TRANSFER"}
              onChange={() => setMetodoPago("BANK_TRANSFER")}
              className={CLASE_RADIO}
            />
            <span>
              <span className="block font-semibold">Transferencia bancaria</span>
              <span className="text-sm text-muted-foreground">Recibís los datos y enviás el comprobante por WhatsApp.</span>
            </span>
          </label>
          <label
            className={
              mercadoPagoHabilitado
                ? `${CLASE_OPCION_PAGO} cursor-pointer has-[:checked]:border-primary has-[:checked]:bg-accent`
                : `${CLASE_OPCION_PAGO} cursor-not-allowed opacity-60`
            }
          >
            <input
              type="radio"
              name="medio-pago"
              value="MERCADO_PAGO"
              checked={metodoPago === "MERCADO_PAGO"}
              onChange={() => setMetodoPago("MERCADO_PAGO")}
              disabled={!mercadoPagoHabilitado}
              className={CLASE_RADIO}
            />
            <span>
              <span className="block font-semibold">Mercado Pago</span>
              <span className="text-sm text-muted-foreground">
                {mercadoPagoHabilitado ? "Pagás en el sitio seguro de Mercado Pago." : "No disponible en este momento."}
              </span>
            </span>
          </label>
        </fieldset>

        <section aria-labelledby="titulo-retiro" className="rounded-lg border border-border bg-card p-4">
          <h2 id="titulo-retiro" className="font-heading text-lg font-bold">
            Retiro en Sucursal Murguiondo
          </h2>
          <p className="mt-2 text-sm">Retiro en Sucursal Murguiondo{address?.trim() ? ` — ${address.trim()}` : ""}</p>
          {openingHours ? <p className="text-sm text-muted-foreground">{openingHours}</p> : null}
          <p className="mt-2 text-sm text-muted-foreground">{pickupText}</p>
          {urlConsultaEnvio ? (
            <p className="mt-2 text-sm">
              ¿Necesitás envío?{" "}
              <a href={urlConsultaEnvio} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
                Consultanos por WhatsApp
              </a>
              .
            </p>
          ) : null}
        </section>

        <CampoTrampa valor={trampa} onCambiar={setTrampa} />

        {compraHabilitada && carrito.cargado && carrito.lineas.length > 0 ? (
          // En mobile el resumen queda debajo del botón: el total se repite acá para confirmar sabiendo cuánto es.
          <p data-testid="total-antes-de-confirmar" className="hidden justify-between text-lg font-bold md:flex lg:hidden">
            <span>Total</span>
            <span>{formatearPrecio(totalCarrito(carrito.lineas))}</span>
          </p>
        ) : null}

        {compraHabilitada ? (
          <button
            type="submit"
            disabled={enviando}
            className="hidden rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 md:inline-flex md:items-center md:justify-center"
          >
            {enviando
              ? metodoPago === "MERCADO_PAGO"
                ? "Abriendo Mercado Pago…"
                : "Confirmando…"
              : metodoPago === "MERCADO_PAGO"
                ? "Pagar con Mercado Pago"
                : "Confirmar pedido"}
          </button>
        ) : (
          <p className="rounded-lg border border-border bg-card p-4 text-accent-foreground">
            {mensajeNoDisponible}
            {contacto.phone ? ` Teléfono: ${contacto.phone}.` : ""}
            {contacto.email ? ` Email: ${contacto.email}.` : ""}
          </p>
        )}
        {compraHabilitada && <div className="hidden md:block"><Aceptacion/></div>}
      </form>

      <div data-mobile-action className="barra-accion-mobile flex-wrap md:hidden">
        <p className="min-w-0"><span className="block text-xs text-muted-foreground">Total</span><span data-testid="total-checkout-mobile" className="font-bold">{formatearPrecio(totalCarrito(carrito.lineas))}</span></p>
        {compraHabilitada ? (
          <button form="checkout-form" type="submit" disabled={enviando} className="min-h-11 flex-1 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">
            {enviando ? (metodoPago === "MERCADO_PAGO" ? "Abriendo Mercado Pago…" : "Confirmando…") : metodoPago === "MERCADO_PAGO" ? "Pagar con Mercado Pago" : "Confirmar pedido"}
          </button>
        ) : <span className="max-w-[55%] text-xs font-semibold text-accent-foreground">{mensajeNoDisponible}</span>}
        {compraHabilitada && <div className="basis-full"><Aceptacion/></div>}
      </div>

      <ResumenPedido lineas={carrito.lineas} />
    </div>
  );
}

function Aceptacion(){
  return <p className="text-center text-xs leading-5">Al confirmar aceptás los <Link className="underline" href="/terminos-y-condiciones">Términos y condiciones</Link> y la <Link className="underline" href="/privacidad">Política de privacidad</Link></p>;
}
