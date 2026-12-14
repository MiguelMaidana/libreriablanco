import { ETIQUETAS_CONDICION_FISCAL } from "@/lib/content/compra";
import Link from "next/link";
import { AccionesPedido } from "@/components/admin/AccionesPedido";
import { CLASE_ACCION } from "@/components/admin/estilos-acciones";
import type { EstadoPedidoAdmin, PedidoAdmin, PedidoDetalleAdmin } from "@/types/admin-pedidos";
import { formatearPrecio } from "@/utils/formato";
import { armarUrlWhatsApp } from "@/utils/whatsapp";

type Props = {
  pedido: PedidoDetalleAdmin;
  solicitudId?: string;
  permisos: { editar: boolean; cancelar: boolean; cancelarPagado: boolean; verClientes: boolean; verFactura: boolean };
};

const ETIQUETA_ESTADO: Record<EstadoPedidoAdmin, string> = { NEW: "Nuevo", CONFIRMED: "Confirmado", COMPLETED: "Finalizado", CANCELLED: "Cancelado" };
const formatoFecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

function mensajeWhatsApp(pedido: PedidoAdmin): string {
  return `Hola ${pedido.nombreCliente}, te contactamos por el pedido ${pedido.numero} de ${formatearPrecio(pedido.total)}.`;
}

/** Textos legibles de Mercado Pago (el código interno no se muestra al comercio). */
const ESTADOS_PAGO_MP: Record<string, string> = {
  creating: "Iniciando", pending: "Pendiente", uncertain: "Sin confirmar", rejected: "Rechazado", approved: "Aprobado",
  refunded: "Devuelto", charged_back: "Contracargo", failed: "Falló",
};
const TIPOS_INCIDENCIA_MP: Record<string, string> = {
  cancelled_pending: "Pago en proceso de un pedido cancelado",
  late_approval: "Aprobación tardía", refund: "Devolución", chargeback: "Contracargo", claim: "Reclamo",
  amount_mismatch: "Importe distinto", currency_mismatch: "Moneda distinta",
  live_payment: "Pago real para revisión manual",
};
const ESTADOS_INCIDENCIA_MP: Record<string, string> = { pending: "Pendiente", opened: "Abierta", resolved: "Resuelta", closed: "Cerrada", additional_payment: "Pago adicional" };
const textoMp = (mapa: Record<string, string>, valor: string | null | undefined) => (valor ? mapa[valor] ?? valor : "");

export function DetallePedido({ pedido, permisos, solicitudId }: Props) {
  const celular = /^[+\d\s().-]+$/.test(pedido.telefono) ? pedido.telefono.replace(/\D/g, "") : "";
  const urlWhatsApp = armarUrlWhatsApp(celular, mensajeWhatsApp(pedido));
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-bold">Pedido {pedido.numero}</h1>
          <p className="text-muted-foreground">Creado {formatoFecha.format(new Date(pedido.creadoEn))}</p>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 font-semibold">{ETIQUETA_ESTADO[pedido.estado]}</span>
      </header>

      <section aria-labelledby="datos-pedido" className="grid gap-5 rounded-lg border border-border bg-card p-4 shadow-card md:grid-cols-2 md:p-5">
        <div className="flex flex-col gap-2">
          <h2 id="datos-pedido" className="font-heading text-lg font-bold">Cliente</h2>
          {permisos.verClientes ? <Link href={`/admin/clientes/${pedido.customerId}`} className="underline underline-offset-2">{pedido.nombreCliente} {pedido.apellidoCliente}</Link> : <p>{pedido.nombreCliente} {pedido.apellidoCliente}</p>}
          <a href={`mailto:${pedido.email}`} className="break-all underline underline-offset-2">{pedido.email}</a>
          <p>{pedido.telefono}</p>
          {urlWhatsApp ? <a href={urlWhatsApp} target="_blank" rel="noopener noreferrer" className={`${CLASE_ACCION} mt-1 self-start`}>Escribir por WhatsApp</a> : <p className="text-sm text-muted-foreground">No se puede preparar WhatsApp porque el teléfono del pedido no tiene un formato válido.</p>}
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="font-heading text-lg font-bold">Importes</h2>
          <p>Subtotal: {formatearPrecio(pedido.subtotal)}</p>
          <p className="text-lg font-bold">Total: {formatearPrecio(pedido.total)}</p>
          <p>Medio de pago: {pedido.medioPago === "MERCADO_PAGO" ? "Mercado Pago" : "Transferencia"}</p>
          {pedido.pagoMercadoPago ? <p>Estado del pago: {pedido.pagoMercadoPago.ultimoEstado ? textoMp(ESTADOS_PAGO_MP, pedido.pagoMercadoPago.ultimoEstado) : "Sin intento"}</p> : null}
          {pedido.pagoConfirmadoEn ? <p>Pago confirmado: {formatoFecha.format(new Date(pedido.pagoConfirmadoEn))}</p> : null}
          {pedido.completadoEn ? <p>Finalizado: {formatoFecha.format(new Date(pedido.completadoEn))}</p> : null}
          {pedido.motivoCancelacion ? <p>Motivo de cancelación: {pedido.motivoCancelacion}</p> : null}
        </div>
      </section>

      {pedido.pagoMercadoPago ? (
        <section aria-labelledby="pago-mercado-pago" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card md:p-5">
          <h2 id="pago-mercado-pago" className="font-heading text-lg font-bold">Mercado Pago</h2>
          <h3 className="font-semibold">Intentos</h3>
          {pedido.pagoMercadoPago.intentos.length === 0 ? <p className="text-muted-foreground">Todavía no hay intentos de pago.</p> : (
            <ul className="flex flex-col gap-2">
              {pedido.pagoMercadoPago.intentos.map((intento) => <li key={intento.numero} className="flex flex-wrap gap-x-2 break-all text-sm">
                <span>Intento {intento.numero}: {textoMp(ESTADOS_PAGO_MP, intento.estado)}</span><span>{formatoFecha.format(new Date(intento.creadoEn))}</span>
                {intento.referencia ? <span>Referencia: {intento.referencia}</span> : null}
              </li>)}
            </ul>
          )}
          <h3 className="font-semibold">Incidencias para revisión manual</h3>
          {pedido.pagoMercadoPago.incidencias.length === 0 ? <p className="text-muted-foreground">No hay incidencias registradas.</p> : (
            <ul className="flex flex-col gap-2">
              {pedido.pagoMercadoPago.incidencias.map((incidencia, indice) => <li key={`${incidencia.tipo}-${incidencia.referencia}-${indice}`} className="break-all rounded-md border border-border p-3 text-sm">
                <span className="font-semibold">{textoMp(TIPOS_INCIDENCIA_MP, incidencia.tipo)}</span><span> · Estado: {textoMp(ESTADOS_INCIDENCIA_MP, incidencia.estado)}</span>
                <span className="block">Referencia: {incidencia.referencia}</span>
                <span className="block text-muted-foreground">{formatoFecha.format(new Date(incidencia.creadaEn))}</span>
              </li>)}
            </ul>
          )}
        </section>
      ) : null}

      <section aria-labelledby="datos-fiscales-pedido" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-card md:p-5">
        <h2 id="datos-fiscales-pedido" className="font-heading text-lg font-bold">Datos fiscales informados al comprar</h2>
        <p>Tipo de documento: {pedido.datosFiscales.tipoDocumento ?? "Sin informar"}</p>
        <p>Número de documento: {pedido.datosFiscales.numeroDocumento ?? "Sin informar"}</p>
        <p>Condición frente al IVA: {Object.entries(ETIQUETAS_CONDICION_FISCAL).find(([codigo]) => codigo === pedido.datosFiscales?.condicionFiscal)?.[1] ?? "Sin informar"}</p>
        <p>Razón social: {pedido.datosFiscales.razonSocial ?? "Sin informar"}</p>
      </section>

      <section aria-labelledby="items-pedido" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card md:p-5">
        <h2 id="items-pedido" className="font-heading text-lg font-bold">Productos del pedido</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">Productos y precios guardados al crear el pedido</caption>
            <thead><tr className="border-b border-border text-sm text-muted-foreground"><th scope="col" className="py-2 pr-4">Producto</th><th scope="col" className="py-2 pr-4">Cantidad</th><th scope="col" className="py-2 pr-4">Precio unitario</th><th scope="col" className="py-2 pr-4">IVA histórico</th>{pedido.costoVisible ? <th scope="col" className="py-2 pr-4">Costo unitario</th> : null}<th scope="col" className="py-2 text-right">Subtotal</th></tr></thead>
            <tbody>
              {pedido.items.map((item) => (
                <tr key={item.id} className="border-b border-border align-top">
                  <th scope="row" className="py-3 pr-4 font-semibold">{item.nombre}{item.sku ? <span className="block text-sm font-normal text-muted-foreground">SKU {item.sku}</span> : null}{item.variante ? <span className="block text-sm font-normal text-muted-foreground">{item.variante}</span> : null}</th>
                  <td className="py-3 pr-4">{item.cantidad}</td>
                  <td className="py-3 pr-4">{formatearPrecio(item.precioUnitario)}</td>
                  <td className="py-3 pr-4">{item.alicuotaSnapshot === null || item.alicuotaSnapshot === undefined ? "Sin dato histórico" : `${item.alicuotaSnapshot}%`}</td>
                  {pedido.costoVisible ? <td className="py-3 pr-4">{item.costoUnitario === null ? "Sin costo histórico" : formatearPrecio(item.costoUnitario)}</td> : null}
                  <td className="py-3 text-right">{formatearPrecio(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!pedido.costoVisible ? <p className="text-sm text-muted-foreground">Los costos históricos no están disponibles con tu permiso actual.</p> : null}
      </section>

      {permisos.verFactura ? (
        <section aria-labelledby="factura-pedido" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 shadow-card">
          <div><h2 id="factura-pedido" className="font-heading text-lg font-bold">Factura</h2><p className="text-sm text-muted-foreground">Consultar o emitir el comprobante fiscal.</p></div>
          <Link href={`/admin/facturas/${pedido.id}`} className={CLASE_ACCION}>Ver o emitir factura</Link>
        </section>
      ) : null}

      <section aria-labelledby="historial-pedido" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card md:p-5">
        <h2 id="historial-pedido" className="font-heading text-lg font-bold">Historial de estados</h2>
        {pedido.historial.length === 0 ? <p className="text-muted-foreground">Todavía no hay cambios de estado registrados.</p> : (
          <ol className="flex flex-col gap-3">
            {pedido.historial.map((cambio, indice) => <li key={`${cambio.fecha}-${indice}`} className="border-l-2 border-border pl-4"><p className="font-semibold">{ETIQUETA_ESTADO[cambio.desde]} → {ETIQUETA_ESTADO[cambio.hacia]}</p><p className="break-all text-sm text-muted-foreground">{formatoFecha.format(new Date(cambio.fecha))} · {cambio.origen === "MERCADO_PAGO" ? "Mercado Pago" : cambio.actor}</p>{cambio.referencia ? <p className="break-all text-sm">Referencia: {cambio.referencia}</p> : null}{cambio.motivo ? <p className="mt-1">Motivo: {cambio.motivo}</p> : null}</li>)}
          </ol>
        )}
      </section>

      {pedido.devolucion ? <section aria-labelledby="devolucion-pedido" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-card"><h2 id="devolucion-pedido" className="font-heading text-lg font-bold">Devolución</h2><p>Importe: {formatearPrecio(pedido.devolucion.importe)} · {pedido.devolucion.estado === "PENDING" ? "Pendiente" : "Hecha"}</p><p>Registrada: {formatoFecha.format(new Date(pedido.devolucion.creadaEn))} por {pedido.devolucion.creadaPor}</p>{pedido.devolucion.completadaEn ? <p>Completada: {formatoFecha.format(new Date(pedido.devolucion.completadaEn))} · {pedido.devolucion.origen === "MERCADO_PAGO" ? "Mercado Pago" : pedido.devolucion.completadaPor}</p> : null}{pedido.devolucion.referencia ? <p className="break-all">Referencia: {pedido.devolucion.referencia}</p> : null}</section> : null}
      <AccionesPedido pedidoId={pedido.id} version={pedido.version} estado={pedido.estado} total={pedido.total} nombreCliente={`${pedido.nombreCliente} ${pedido.apellidoCliente}`} medioPago={pedido.medioPago} pagoConfirmado={Boolean(pedido.pagoConfirmadoEn || pedido.pagoMercadoPago?.intentos.some((intento) => ["approved", "refunded", "charged_back"].includes(intento.estado)))} solicitudId={solicitudId} puedeEditar={permisos.editar} puedeCancelar={permisos.cancelar} puedeCancelarPagado={permisos.cancelarPagado} puedeConfirmarPago={pedido.medioPago === "BANK_TRANSFER"} />
    </div>
  );
}
