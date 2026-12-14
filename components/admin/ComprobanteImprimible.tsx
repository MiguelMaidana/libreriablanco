"use client";

import type { QrComprobante } from "@/lib/arca/qr-comprobante";
import type { ComprobanteArca } from "@/types/arca";

import { importeFiscal, transparencia } from "@/lib/content/legales";
import { DatosEmisor, DatosReceptor, type ReceptorFactura } from "./DatosFactura";
import type { EmisorComercial } from "@/types/legales";
import styles from "./ComprobanteImprimible.module.css";

type Props = {
  emisor: EmisorComercial;
  orderNumber: string;
  factura: Pick<ComprobanteArca, "tipo" | "puntoVenta" | "numero" | "cae" | "caeVencimiento" | "totalCentavos" | "detalles">;
  receptor: ReceptorFactura;
  cuitEmisor: string;
  condicionEmisor: string;
  fechaEmision: string;
  qr: QrComprobante;
};

/** Documento fiscal privado; sólo se monta desde la ruta de impresión tras validar QR. */
export function ComprobanteImprimible({ emisor, orderNumber, factura, receptor, cuitEmisor, condicionEmisor, fechaEmision, qr }: Props) {
  const fecha = `${fechaEmision.slice(6, 8)}/${fechaEmision.slice(4, 6)}/${fechaEmision.slice(0, 4)}`;
  const a = factura.tipo === "A";
  const codigo = a ? "001" : factura.tipo === "B" ? "006" : "011";
  const condicion = condicionEmisor.replaceAll("_", " ");
  const moneda = (centavos: number) => importeFiscal(centavos / 100);
  const numero = (centavos: number) => (centavos / 100).toLocaleString("es-AR", {minimumFractionDigits:2,maximumFractionDigits:2});
  const totales = factura.detalles.reduce((t,i) => ({
    neto:t.neto+i.netoCentavos,iva:t.iva+i.ivaCentavos,exento:t.exento+i.exentoCentavos,
  }),{neto:0,iva:0,exento:0});
  return (
    <main className={styles.documento}>
      <div className={styles.controles}><button type="button" onClick={() => window.print()} className="rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground">Imprimir o guardar como PDF</button><p>Después podés compartir el archivo manualmente por WhatsApp.</p></div>
      <article className={styles.factura} aria-label="Comprobante fiscal autorizado">
        <p className={styles.original}>ORIGINAL</p>
        <header className={styles.encabezado}>
          <div>
            <p><strong>Razón Social:</strong> {emisor.business_name}</p>
            <DatosEmisor emisor={emisor} />
            <p>Condición frente al IVA: {condicion === "RESPONSABLE INSCRIPTO" ? "IVA Responsable Inscripto" : condicion === "MONOTRIBUTISTA" ? "Responsable Monotributo" : condicion}</p>
          </div>
          <div className={styles.tipo}><strong>{factura.tipo}</strong>COD. {codigo}</div>
          <div className={styles.numeracion}>
            <h1>FACTURA</h1>
            <p>Punto de Venta: {String(factura.puntoVenta).padStart(5, "0")}　Comp. Nro: {String(factura.numero).padStart(8, "0")}</p>
            <p>Fecha de Emisión: {fecha}</p><p>CUIT: {cuitEmisor}</p><p>Pedido: {orderNumber}</p>
          </div>
        </header>
        <section className={styles.receptor} aria-label="Datos del receptor"><DatosReceptor impresion receptor={receptor} tipo={factura.tipo} /></section>
        <div className={styles.tabla}>
        <table className={styles.items}><thead><tr>
          <th>Código</th><th>Producto / Servicio</th><th>Cantidad</th><th>U. Medida</th><th>Precio Unit.</th><th>% Bonif</th><th>Imp. Bonif.</th>
          {a && <><th>Alícuota</th><th>Neto</th><th>IVA</th></>}<th>Subtotal</th>
        </tr></thead>
        <tbody>{factura.detalles.map((item) => <tr key={item.orderItemId}>
          <td>{item.codigo || "-"}</td><td>{item.descripcion}</td><td>{item.cantidad}</td><td>unidades</td>
          <td>{numero((a ? item.netoCentavos + item.exentoCentavos : item.subtotalCentavos) / item.cantidad)}</td><td>0,00</td><td>0,00</td>
          {a && <><td>{item.alicuotaAplicada ? String(item.alicuotaAplicada).replace(".", ",")+"%" : "Exento"}</td><td>{numero(item.netoCentavos + item.exentoCentavos)}</td><td>{numero(item.ivaCentavos)}</td></>}
          <td>{numero(item.subtotalCentavos)}</td>
        </tr>)}</tbody></table>
        </div>
        <dl className={styles.totales}>
          {a ? <><div><dt>Neto gravado:</dt><dd>{moneda(totales.neto)}</dd></div><div><dt>IVA:</dt><dd>{moneda(totales.iva)}</dd></div><div><dt>Exento:</dt><dd>{moneda(totales.exento)}</dd></div></> : <div><dt>Subtotal:</dt><dd>{moneda(factura.totalCentavos)}</dd></div>}
          <div><dt>Importe Otros Tributos:</dt><dd>{moneda(0)}</dd></div>
          <div className={styles.total}><dt>Importe Total:</dt><dd>{moneda(factura.totalCentavos)}</dd></div>
        </dl>
        {factura.tipo==="B" && <section className={styles.transparencia}>
          <h2>{transparencia.titulo}</h2>
          <p>{transparencia.iva}: {moneda(totales.iva)}</p>
        </section>}
        <footer className={styles.autorizacion}>
          <div className={styles.qr}><a href={qr.url}><img src={qr.dataUrl} alt="Código QR para verificar esta factura en ARCA"/></a></div>
          <div><h2>Comprobante Autorizado</h2><p>CAE N°: {factura.cae}</p>
          <p>Fecha de Vto. de CAE: {factura.caeVencimiento?.split("-").reverse().join("/")}</p>
          <p>Esta Agencia no se responsabiliza por los datos ingresados en el detalle de la operación</p></div>
        </footer>
      </article>
    </main>
  );
}
