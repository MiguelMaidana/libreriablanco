"use client";

import { PrecioNeto } from "@/components/store/PrecioNeto";
import { useNetos } from "@/lib/carrito/useNetos";
import Link from "next/link";
import { SelectorCantidad } from "@/components/shared/SelectorCantidad";
import { almacenCarrito } from "@/lib/carrito/almacen";
import { useCarrito } from "@/lib/carrito/useCarrito";
import { MENSAJE_COMPRA_NO_DISPONIBLE, MENSAJE_COMPRA_PAUSADA, TEXTO_CONSULTA_ENVIO } from "@/lib/content/compra";
import { claveDe, subtotalLinea } from "@/utils/carrito";
import { formatearPrecio, textoUnidades } from "@/utils/formato";

type Props = {
  compraHabilitada: boolean;
  /** Enlace de WhatsApp para consultar por envío, ya armado; `null` si no hay número configurado. */
  urlConsultaEnvio: string | null;
  contacto: { phone: string | null; email: string | null };
  compraPausada?: boolean;
};

const CLASE_BOTON_PRIMARIO =
  "inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90";

/** Contenido de `/carrito`: líneas editables, total (sin envío), retiro y "Finalizar compra". */
export function ContenidoCarrito({ compraHabilitada, urlConsultaEnvio, contacto, compraPausada = false }: Props) {
  const carrito = useCarrito();
  const neto=useNetos(carrito.cargado ? carrito.lineas : []);

  if (!carrito.cargado) {
    return (
      <p role="status" className="py-10 text-muted-foreground">
        Cargando carrito…
      </p>
    );
  }

  if (carrito.lineas.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 py-6">
        <p data-testid="carrito-vacio" className="text-lg font-semibold">
          Tu carrito está vacío.
        </p>
        <p className="text-muted-foreground">Agregá productos desde la tienda para armar tu pedido.</p>
        <Link href="/tienda" className={CLASE_BOTON_PRIMARIO}>
          Ir a la tienda
        </Link>
        <Link href="/arrepentimiento" className="inline-flex min-h-11 items-center font-semibold text-primary underline">
          Botón de arrepentimiento
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {carrito.lineas.map((linea) => {
          const clave = claveDe(linea);
          return (
            <li key={clave} data-testid="linea-carrito" className="linea-carrito grid items-center p-1 md:flex md:justify-between md:gap-3 md:p-4">
              <div className="linea-producto min-w-0">
                <Link href={`/producto/${linea.slug}`} className="font-semibold hover:underline">
                  {linea.nombre}
                </Link>
                {linea.variante ? <p className="text-sm text-muted-foreground">{linea.variante}</p> : null}
                <p className="text-sm text-muted-foreground">
                  Precio unitario: <span data-testid="precio-unitario">{formatearPrecio(linea.precio)}</span><PrecioNeto neto={neto(linea)}/>
                </p>
              </div>
              <div className="acciones-linea md:flex md:flex-wrap md:items-center md:justify-start md:gap-4">
                <SelectorCantidad
                  cantidad={linea.cantidad}
                  producto={linea.variante ? `${linea.nombre} (${linea.variante})` : linea.nombre}
                  onCambiar={(cantidad) => almacenCarrito().cambiarCantidad(clave, cantidad)}
                />
                <p className="min-w-24 text-right font-bold" aria-label={`Subtotal de ${linea.nombre}`} data-testid="subtotal-linea">
                  {formatearPrecio(subtotalLinea(linea))}
                </p>
                <button
                  type="button"
                  aria-label={`Eliminar ${linea.nombre}${linea.variante ? `, ${linea.variante}` : ""}`}
                  onClick={() => almacenCarrito().quitar(clave)}
                  className="accion-eliminar flex min-h-11 min-w-11 items-center justify-center rounded-md text-accent-foreground hover:bg-accent md:inline-block md:min-h-0 md:min-w-0 md:px-3 md:py-2 md:text-sm md:font-semibold md:underline md:hover:bg-transparent md:hover:no-underline"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 md:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></svg>
                  <span className="hidden md:inline">Eliminar</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <aside aria-label="Resumen del carrito" className="hidden h-fit rounded-lg border border-border bg-card p-4 shadow-card md:block">
        <p className="text-sm text-muted-foreground">{textoUnidades(carrito.unidades)}</p>
        <p className="mt-1 flex justify-between text-xl font-bold">
          <span>Total</span>
          <span data-testid="total-carrito">{formatearPrecio(carrito.total)}</span>
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Retiro en el local.
          {urlConsultaEnvio ? (
            <>
              {" "}
              ¿Necesitás envío?{" "}
              <a href={urlConsultaEnvio} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
                {TEXTO_CONSULTA_ENVIO}
              </a>
              .
            </>
          ) : null}
        </p>

        {compraHabilitada ? (
          <Link href="/checkout" className={`${CLASE_BOTON_PRIMARIO} mt-4 w-full`}>
            Finalizar compra
          </Link>
        ) : (
          <div className="mt-4">
            <button
              type="button"
              disabled
              aria-describedby="compra-no-disponible"
              className="w-full cursor-not-allowed rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground opacity-40"
            >
              Finalizar compra
            </button>
            <p id="compra-no-disponible" className="mt-2 text-sm text-accent-foreground">
              {compraPausada ? MENSAJE_COMPRA_PAUSADA : MENSAJE_COMPRA_NO_DISPONIBLE}
              {contacto.phone ? ` Teléfono: ${contacto.phone}.` : ""}
              {contacto.email ? ` Email: ${contacto.email}.` : ""}
            </p>
          </div>
        )}

        <Link href="/tienda" className="mt-4 block text-center text-sm font-semibold text-primary underline">
          Seguir comprando
        </Link>
      </aside>
      <p className="md:hidden"><Link href="/arrepentimiento" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Botón de arrepentimiento</Link></p>
      {carrito.lineas.length > 0 ? (
        <div data-mobile-action className="barra-accion-mobile md:hidden">
          <p className="min-w-0"><span className="block text-xs text-muted-foreground">Total</span><span data-testid="total-carrito-mobile" className="font-bold">{formatearPrecio(carrito.total)}</span></p>
          {compraHabilitada ? <Link href="/checkout" className={`${CLASE_BOTON_PRIMARIO} min-h-11 flex-1 px-3`}>Finalizar compra</Link> : <span className="max-w-[55%] text-xs font-semibold text-accent-foreground">{compraPausada ? MENSAJE_COMPRA_PAUSADA : MENSAJE_COMPRA_NO_DISPONIBLE}</span>}
        </div>
      ) : null}
    </div>
  );
}
