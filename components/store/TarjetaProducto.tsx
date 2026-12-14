import { PrecioNeto } from "@/components/store/PrecioNeto";
import Link from "next/link";
import type { ProductoTarjeta } from "@/types/catalogo";
import { formatearPrecio } from "@/utils/formato";
import { modeloTarjeta } from "@/utils/tarjeta-producto";
import { BotonAgregarTarjeta } from "./BotonAgregarTarjeta";
import { ImagenProducto } from "./ImagenProducto";

/** Tarjeta de producto: el enlace lleva al detalle; el botón de carrito queda fuera del enlace. */
export function TarjetaProducto({ producto }: { producto: ProductoTarjeta }) {
  const modelo = modeloTarjeta(producto);

  return (
    <article className="relative h-full rounded-lg border border-border bg-card shadow-card transition-shadow hover:shadow-card-hover">
      <Link href={`/producto/${modelo.slug}`} className="block rounded-lg p-3 pb-14">
        <div className="relative">
          <ImagenProducto imagePath={modelo.imagePath} nombre={modelo.nombre} icono={modelo.icono} />
          {modelo.badge ? (
            <span
              data-testid="badge"
              className={`absolute left-2 top-2 rounded px-2 py-0.5 text-xs font-bold text-primary-foreground ${
                modelo.badge === "OFERTA" ? "bg-primary" : "bg-badge-new"
              }`}
            >
              {modelo.badge}
            </span>
          ) : null}
        </div>
        {modelo.marca ? (
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{modelo.marca}</p>
        ) : (
          <p className="mt-3 text-xs">&nbsp;</p>
        )}
        <h3 className="mt-1 text-sm font-semibold leading-snug md:text-base">{modelo.nombre}</h3>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
          <span data-testid="precio" className="text-lg font-bold text-primary">
            {formatearPrecio(modelo.precioVigente)}
          </span>
          {modelo.precioAnterior !== null ? (
            <s data-testid="precio-anterior" className="text-sm text-muted-foreground">
              {formatearPrecio(modelo.precioAnterior)}
            </s>
          ) : null}
        </p>
        <PrecioNeto neto={producto.national_net_price}/>
        {modelo.textoDisponibilidad ? (
          <p className="mt-1 text-sm font-semibold text-muted-foreground">{modelo.textoDisponibilidad}</p>
        ) : null}
      </Link>
      <div className="absolute bottom-3 right-3">
        <BotonAgregarTarjeta
          productoId={modelo.id}
          slug={modelo.slug}
          nombre={modelo.nombre}
          precio={modelo.precioVigente}
          tieneVariantes={modelo.tieneVariantes}
          agregable={modelo.agregable}
        />
      </div>
    </article>
  );
}
