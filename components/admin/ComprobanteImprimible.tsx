"use client";

import type { QrComprobante } from "@/lib/arca/qr-comprobante";
import type { ComprobanteArca } from "@/types/arca";
import { formatearPrecio } from "@/utils/formato";
import { importeFiscal, transparencia } from "@/lib/content/legales";
import styles from "./ComprobanteImprimible.module.css";

type Props = {
  empresa: string;
  orderNumber: string;
  factura: Pick<ComprobanteArca, "tipo" | "puntoVenta" | "numero" | "cae" | "caeVencimiento" | "totalCentavos" | "detalles">;
  receptor: { nombre: string | null; tipoDocumento: number; numeroDocumento: string };
  cuitEmisor: string;
  condicionEmisor: string;
  fechaEmision: string;
  qr: QrComprobante;
};

/** Documento fiscal privado; sólo se monta desde la ruta de impresión tras validar QR. */
export function ComprobanteImprimible({ empresa, orderNumber, factura, receptor, cuitEmisor, condicionEmisor, fechaEmision, qr }: Props) {
  const fecha = `${fechaEmision.slice(6, 8)}/${fechaEmision.slice(4, 6)}/${fechaEmision.slice(0, 4)}`;
  return (
    <main className={styles.documento}>
      <div className={styles.controles}><button type="button" onClick={() => window.print()} className="rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground">Imprimir o guardar como PDF</button><p>Después podés compartir el archivo manualmente por WhatsApp.</p></div>
      <article className={styles.factura} aria-label="Comprobante fiscal autorizado">
        <header className={styles.encabezado}>
          <div><p className={styles.tipo}>ORIGINAL · FACTURA {factura.tipo}</p><h1>{empresa}</h1><p>CUIT {cuitEmisor}</p><p>Condición frente al IVA: {condicionEmisor}</p></div>
          <div className={styles.numeracion}><strong>{factura.tipo} {String(factura.puntoVenta).padStart(5, "0")}-{String(factura.numero).padStart(8, "0")}</strong><span>Fecha: {fecha}</span><span>Pedido: {orderNumber}</span></div>
        </header>
        <section className={styles.receptor}><h2>Datos del receptor</h2><p>Documento: {receptor.tipoDocumento} · {receptor.numeroDocumento === "0" ? "Consumidor final" : receptor.numeroDocumento}</p>{receptor.nombre ? <p>Razón social: {receptor.nombre}</p> : null}</section>
        <table className={styles.items}><thead><tr><th>Descripción</th><th>Cantidad</th><th>IVA</th><th>Subtotal</th></tr></thead><tbody>{factura.detalles.map((item) => <tr key={item.orderItemId}><td>{item.descripcion}</td><td>{item.cantidad}</td><td>{String(item.alicuotaAplicada).replace(".", ",")}%</td><td>{formatearPrecio(item.subtotalCentavos / 100)}</td></tr>)}</tbody></table>
        <dl className={styles.totales}><div><dt>Neto gravado</dt><dd>{formatearPrecio(factura.detalles.reduce((sum, item) => sum + item.netoCentavos, 0) / 100)}</dd></div><div><dt>IVA</dt><dd>{formatearPrecio(factura.detalles.reduce((sum, item) => sum + item.ivaCentavos, 0) / 100)}</dd></div><div><dt>Exento</dt><dd>{formatearPrecio(factura.detalles.reduce((sum, item) => sum + item.exentoCentavos, 0) / 100)}</dd></div><div className={styles.total}><dt>Total</dt><dd>{formatearPrecio(factura.totalCentavos / 100)}</dd></div></dl>
        {factura.tipo==="B" && <section className={styles.transparencia}>
          <h2>{transparencia.titulo}</h2>
          <p>{transparencia.iva} · {importeFiscal(factura.detalles.reduce((sum,item)=>sum+item.ivaCentavos,0)/100)}</p>
          <p>{transparencia.otros} · {transparencia.importeOtros}</p>
        </section>}
        <section className={styles.autorizacion}><div><h2>Comprobante autorizado</h2><p>CAE: {factura.cae}</p><p>Vencimiento del CAE: {factura.caeVencimiento}</p><p>Representación gráfica del comprobante original electrónico.</p></div><div className={styles.qr}><img src={qr.dataUrl} alt="Código QR para verificar esta factura en ARCA"/><a href={qr.url} className="break-all text-xs underline">Verificar comprobante en ARCA</a></div></section>
      </article>
    </main>
  );
}
