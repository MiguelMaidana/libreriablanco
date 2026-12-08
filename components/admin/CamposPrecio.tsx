"use client";

import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { formatearPrecio } from "@/utils/formato";
import { parsearNumeroEs } from "@/utils/numeros-es";
import { calcularGanancia, calcularMargen } from "@/utils/precios";

type Props = {
  precio: string;
  oferta: string;
  costo: string;
  onPrecio: (valor: string) => void;
  onOferta: (valor: string) => void;
  onCosto: (valor: string) => void;
  errores: { precio?: string; oferta?: string; costo?: string };
  /** Sin Precios -> Editar (o Crear en el alta): precio y oferta se muestran en solo lectura y el costo no se edita. */
  editarPrecios: boolean;
  /** Sin Precios -> Ver el costo, la ganancia y el margen no se muestran ni se piden. */
  verCosto: boolean;
};

function numeroOpcional(texto: string): number | null {
  if (texto.trim() === "") return null;
  const resultado = parsearNumeroEs(texto);
  return resultado.ok ? resultado.valor : null;
}

function SoloLectura({ etiqueta, valor, id }: { etiqueta: string; valor: string; id: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span id={`${id}-etiqueta`} className="text-sm font-semibold">
        {etiqueta}
      </span>
      <p aria-labelledby={`${id}-etiqueta`} data-testid={id} className="rounded-md border border-input bg-muted px-3 py-2 text-base">
        {valor}
      </p>
    </div>
  );
}

/** Costo, precio y oferta, con "Ganás por unidad" y "N % del precio" en vivo (RF-16). */
export function CamposPrecio({ precio, oferta, costo, onPrecio, onOferta, onCosto, errores, editarPrecios, verCosto }: Props) {
  const precioNumero = numeroOpcional(precio);
  const ofertaNumero = numeroOpcional(oferta);
  const costoNumero = numeroOpcional(costo);

  const hayCuenta = verCosto && precioNumero !== null && precioNumero > 0 && costoNumero !== null && costoNumero > 0;
  const ganancia = hayCuenta ? calcularGanancia(precioNumero, costoNumero) : 0;
  const margen = hayCuenta ? calcularMargen(precioNumero, costoNumero) : 0;

  return (
    <div className="flex flex-col gap-4">
      {verCosto ? (
        editarPrecios ? (
          <CampoFormulario
            id="costo"
            etiqueta="¿Cuánto te cuesta?"
            ayuda="Lo que te cuesta cada unidad. Solo lo ven las personas con acceso a precios."
            opcional
            valor={costo}
            onCambiar={onCosto}
            error={errores.costo}
            autoComplete="off"
          />
        ) : (
          <SoloLectura id="costo-lectura" etiqueta="Costo" valor={costoNumero === null ? "Sin costo cargado" : formatearPrecio(costoNumero)} />
        )
      ) : null}

      {editarPrecios ? (
        <CampoFormulario
          id="precio"
          etiqueta="¿A cuánto lo vendés?"
          valor={precio}
          onCambiar={onPrecio}
          error={errores.precio}
          autoComplete="off"
        />
      ) : (
        <SoloLectura id="precio-lectura" etiqueta="¿A cuánto lo vendés?" valor={precioNumero === null ? "—" : formatearPrecio(precioNumero)} />
      )}

      {editarPrecios ? (
        <CampoFormulario
          id="oferta"
          etiqueta="Precio de oferta"
          ayuda="Dejalo vacío si no tiene oferta. Tiene que ser menor al precio."
          opcional
          valor={oferta}
          onCambiar={onOferta}
          error={errores.oferta}
          autoComplete="off"
        />
      ) : (
        <SoloLectura id="oferta-lectura" etiqueta="Precio de oferta" valor={ofertaNumero === null ? "Sin oferta" : formatearPrecio(ofertaNumero)} />
      )}

      {hayCuenta ? (
        <p data-testid="margen" aria-live="polite" className={`rounded-lg p-3 font-semibold ${ganancia < 0 ? "bg-accent text-accent-foreground" : "bg-muted"}`}>
          Ganás por unidad: {formatearPrecio(ganancia)} · {margen} % del precio
        </p>
      ) : null}
    </div>
  );
}
