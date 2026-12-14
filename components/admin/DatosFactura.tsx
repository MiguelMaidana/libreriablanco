import { documentos } from "@/lib/arca/documentos";
import { ETIQUETAS_CONDICION_FISCAL } from "@/lib/content/compra";
import type { TipoComprobanteArca } from "@/types/arca";
import type { EmisorComercial } from "@/types/legales";

export type ReceptorFactura = {
  nombre: string | null;
  tipoDocumento: number;
  numeroDocumento: string;
  condicion: string | null;
};

export function DatosReceptor({
  receptor,
  tipo,
  impresion = false,
}: {
  receptor: ReceptorFactura;
  tipo: TipoComprobanteArca | null;
  impresion?: boolean;
}) {
  const { tipoDocumento, numeroDocumento, nombre, condicion } = receptor;
  const etiqueta = documentos.get(tipoDocumento) ?? "Otro documento";
  const numero =
    tipoDocumento === 80 || tipoDocumento === 86
      ? numeroDocumento.replace(/^(\d{2})(\d{8})(\d)$/, "$1-$2-$3")
      : numeroDocumento;
  const iva =
    tipo === "B" && !condicion
      ? "Consumidor final"
      : (Object.entries(ETIQUETAS_CONDICION_FISCAL).find(([codigo]) => codigo === condicion)?.[1] ??
        "Sin informar");
  if (impresion) return <>
    <p>Doc.: {numero && numero !== "0" ? <span>{etiqueta}: {numero}</span> : "-"}</p>
    <p>Apellido y Nombre / Razón Social: {nombre ?? ""}</p>
    <p>Condición frente al IVA: {condicion === "EXENTO" ? "IVA Sujeto Exento" : condicion === "RESPONSABLE_INSCRIPTO" ? "IVA Responsable Inscripto" : iva}</p>
    <p>Domicilio:</p>
    <p>Condición de venta: Contado</p>
  </>;
  return (
    <>
      {nombre && <p>Razón social: {nombre}</p>}
      <p>
        {etiqueta}: {numero && numero !== "0" ? numero : "Sin informar"}
      </p>
      <p>Condición frente al IVA: {iva}</p>
    </>
  );
}

export function DatosEmisor({ emisor }: { emisor: EmisorComercial }) {
  return (
    <>
      <p>Domicilio comercial: {emisor.commercial_address}</p>
      <p>Ingresos brutos: {emisor.gross_income_registration}</p>
      <p>
        Inicio de actividades:{" "}
        {emisor.activity_start?.split("-").reverse().join("/") ?? "(ejemplo)"}
      </p>
    </>
  );
}
