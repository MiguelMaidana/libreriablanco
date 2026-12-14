"use client";

import { CampoFormulario, CampoSelect } from "@/components/shared/CampoFormulario";
import { ETIQUETAS_CONDICION_FISCAL } from "@/lib/content/compra";
import { LARGOS_MAXIMOS } from "@/lib/validations/campos";

export type ValoresFactura = {
  tipoDocumento: string;
  numeroDocumento: string;
  condicionFiscal: string;
  razonSocial: string;
};

type Props = {
  abierta: boolean;
  onAlternar: (abierta: boolean) => void;
  valores: ValoresFactura;
  onCambiar: (cambios: Partial<ValoresFactura>) => void;
  errores: Record<string, string>;
};

const OPCIONES_CONDICION = [
  { valor: "", texto: "Elegí una opción" },
  { valor: "RESPONSABLE_INSCRIPTO", texto: ETIQUETAS_CONDICION_FISCAL.RESPONSABLE_INSCRIPTO },
  { valor: "MONOTRIBUTISTA", texto: ETIQUETAS_CONDICION_FISCAL.MONOTRIBUTISTA },
];

export function SeccionFactura({ abierta, onAlternar, valores, onCambiar, errores }: Props) {
  return (
    <details
      open={abierta}
      onToggle={(evento) => onAlternar(evento.currentTarget.open)}
      className="rounded-lg border border-border bg-card p-4"
    >
      <summary className="cursor-pointer font-semibold">¿Necesitás factura A?</summary>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <CampoFormulario
          id="numeroDocumento"
          etiqueta="CUIT"
          valor={valores.numeroDocumento}
          onCambiar={(valor) => onCambiar({ numeroDocumento: valor })}
          error={errores.numeroDocumento}
          inputMode="numeric"
          maxLength={20}
        />
        <CampoSelect
          id="condicionFiscal"
          etiqueta="Condición fiscal"
          valor={valores.condicionFiscal}
          onCambiar={(valor) => onCambiar({ condicionFiscal: valor })}
          error={errores.condicionFiscal}
          opciones={OPCIONES_CONDICION}
        />
        <CampoFormulario
          id="razonSocial"
          etiqueta="Razón social"
          valor={valores.razonSocial}
          onCambiar={(valor) => onCambiar({ razonSocial: valor })}
          error={errores.razonSocial}
          maxLength={LARGOS_MAXIMOS.razonSocial + 20}
          autoComplete="organization"
        />
      </div>
    </details>
  );
}
