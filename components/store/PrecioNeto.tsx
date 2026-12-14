import { importeFiscal } from "@/lib/content/legales";
export function PrecioNeto({ neto }: { neto?: number | null }) {
  return (
    <small className="mt-1 block text-xs font-normal leading-4 text-muted-foreground">
      {neto === null ? (
        "Precio cambiado o no disponible. Revisá el pedido."
      ) : neto === undefined ? (
        "Consultando precio sin impuestos…"
      ) : (
        <>PRECIO SIN IMPUESTOS NACIONALES {importeFiscal(neto)}</>
      )}
    </small>
  );
}
