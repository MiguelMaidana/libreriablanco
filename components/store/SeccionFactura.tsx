"use client";

import { CampoFormulario, CampoSelect } from "@/components/shared/CampoFormulario";
import { ETIQUETAS_CONDICION_FISCAL, ETIQUETAS_TIPO_DOCUMENTO } from "@/lib/content/compra";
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

const OPCIONES_DOCUMENTO = Object.entries(ETIQUETAS_TIPO_DOCUMENTO).map(([valor, texto]) => ({ valor, texto }));
const OPCIONES_CONDICION = [
  { valor: "", texto: "Elegí una opción" },
  ...Object.entries(ETIQUETAS_CONDICION_FISCAL).map(([valor, texto]) => ({ valor, texto })),
];

/**
 * "¿Necesitás factura?": plegado por defecto. Solo cuando está abierto se piden y se envían los datos fiscales
 * (tipo y número de documento obligatorios; condición fiscal y razón social opcionales).
 */
export function SeccionFactura({ abierta, onAlternar, valores, onCambiar, errores }: Props) {
  return (
    <details
      open={abierta}
      onToggle={(evento) => onAlternar(evento.currentTarget.open)}
      className="rounded-lg border border-border bg-card p-4"
    >
      <summary className="cursor-pointer font-semibold">¿Necesitás factura?</summary>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <CampoSelect
          id="tipoDocumento"
          etiqueta="Tipo de documento"
          valor={valores.tipoDocumento}
          onCambiar={(valor) => onCambiar({ tipoDocumento: valor })}
          error={errores.tipoDocumento}
          opciones={OPCIONES_DOCUMENTO}
        />
        <CampoFormulario
          id="numeroDocumento"
          etiqueta="Número de documento"
          valor={valores.numeroDocumento}
          onCambiar={(valor) => onCambiar({ numeroDocumento: valor })}
          error={errores.numeroDocumento}
          inputMode="numeric"
          maxLength={20}
        />
        <CampoSelect
          id="condicionFiscal"
          etiqueta="Condición fiscal"
          opcional
          valor={valores.condicionFiscal}
          onCambiar={(valor) => onCambiar({ condicionFiscal: valor })}
          error={errores.condicionFiscal}
          opciones={OPCIONES_CONDICION}
        />
        <CampoFormulario
          id="razonSocial"
          etiqueta="Razón social"
          opcional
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
