/** Tipos privados del backoffice de pedidos, clientes y configuración. */

export type EstadoPedidoAdmin = "NEW" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
export type PeriodoPedidos = "hoy" | "semana" | "mes" | "historico";

export type FiltroPedidos = {
  consulta: string;
  estado: EstadoPedidoAdmin | "todos";
  desde: string | null;
  hasta: string | null;
  pagina: number;
};

export type FiltroArrepentimientos = { estado: "PENDING" | "ATTENDED" | "todos"; consulta: string; pagina: number };
export type ResumenPedidoCliente = { id: string; numero: string; estado: EstadoPedidoAdmin; creadoEn: string; importe: number };
export type PaginaPedidosCliente = { items: ResumenPedidoCliente[]; total: number; pagina: number; totalPaginas: number };
export type DatosFiscalesClienteAdmin = { documentType: "DNI" | "CUIT" | null; documentNumber: string | null; taxCondition: "CONSUMIDOR_FINAL" | "MONOTRIBUTISTA" | "RESPONSABLE_INSCRIPTO" | "EXENTO" | null; businessName: string | null };
export type DatosFiscalesPedidoAdmin = { tipoDocumento: string | null; numeroDocumento: string | null; condicionFiscal: string | null; razonSocial: string | null };
export type MedioPagoPedidoAdmin = "BANK_TRANSFER" | "MERCADO_PAGO";
export type EstadoPagoMercadoPagoAdmin = "creating" | "pending" | "uncertain" | "rejected" | "approved" | "refunded" | "charged_back" | "failed";
export type IntentoPagoMercadoPagoAdmin = { estado: EstadoPagoMercadoPagoAdmin; referencia: string | null; numero: number; creadoEn: string };
export type IncidenciaPagoMercadoPagoAdmin = { tipo: string; referencia: string; estado: string; creadaEn: string };
export type PagoMercadoPagoAdmin = { ultimoEstado: EstadoPagoMercadoPagoAdmin | null; referencia: string | null; intentos: IntentoPagoMercadoPagoAdmin[]; incidencias: IncidenciaPagoMercadoPagoAdmin[] };
export type DevolucionPedidoAdmin = { id: string; importe: number; medioPago: MedioPagoPedidoAdmin; estado: "PENDING" | "DONE"; creadaEn: string; creadaPor: string; completadaEn: string | null; completadaPor: string | null; referencia: string | null; origen: "ADMIN" | "MERCADO_PAGO" | null };
export type DevolucionListaAdmin = Omit<DevolucionPedidoAdmin, "creadaPor" | "estado"> & {
  pedidoId: string;
  numero: string;
  cliente: string;
};

export type PedidoDetalleAdmin = PedidoAdmin & { version: number; customerId: string; medioPago: MedioPagoPedidoAdmin; pagoMercadoPago: PagoMercadoPagoAdmin | null; devolucion: DevolucionPedidoAdmin | null; historial: TransicionPedido[]; datosFiscales: DatosFiscalesPedidoAdmin };

export type ItemPedidoAdmin = {
  id: string;
  nombre: string;
  sku: string | null;
  variante: string | null;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  costoUnitario: number | null;
  alicuotaSnapshot?: 21 | 10.5 | 0 | null;
};

export type PedidoAdmin = {
  id: string;
  numero: string;
  estado: EstadoPedidoAdmin;
  creadoEn: string;
  pagoConfirmadoEn: string | null;
  completadoEn: string | null;
  canceladoEn: string | null;
  motivoCancelacion: string | null;
  subtotal: number;
  total: number;
  nombreCliente: string;
  apellidoCliente: string;
  email: string;
  telefono: string;
  items: ItemPedidoAdmin[];
  costoVisible: boolean;
};

export type TransicionPedido = { desde: EstadoPedidoAdmin; hacia: EstadoPedidoAdmin; actor: string; fecha: string; motivo: string | null; origen?: "ADMIN" | "MERCADO_PAGO"; referencia?: string | null };
export type SolicitudAdmin = { id: string; codigo: string; numeroPedidoIngresado: string; email: string; motivo: string | null; notaInterna: string | null; estado: "PENDING" | "ATTENDED"; creadoEn: string; cotejo: "coincide" | "discrepante" | "sin_pedido"; pedidoRevisionId?: string; pedidoId?: string; atendidoPor: string | null; atendidoEn: string | null };
export type ClienteAdmin = { id: string; nombre: string; apellido: string; email: string; telefono: string; creadoEn: string; cantidadPedidos: number; totalHistorico: number; ultimaCompra: string | null; historicoSinFecha: boolean };
export type ConfiguracionAdmin = {
  version: number;
  storeName: string;
  branchName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  openingHours: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  whatsappNumber: string | null;
  chilavertBranchName: string | null;
  chilavertAddress: string | null;
  chilavertPhone: string | null;
  chilavertOpeningHours: string | null;
  chilavertWhatsappNumber: string | null;
  murguiondoMapsUrl: string | null;
  chilavertMapsUrl: string | null;
  whatsappGeneralTemplate: string;
  pickupText: string;
  whatsappProofTemplate: string;
  whatsappShippingTemplate: string;
  transferAlias: string | null;
  transferCbu: string | null;
  transferHolder: string | null;
  transferBank: string | null;
  transferInstructions: string | null;
  purchaseEnabled: boolean;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroButtonText: string | null;
  heroButtonHref: string | null;
};

export type DatosVentaMetrica = {
  id: string;
  orderNumber: string;
  status: EstadoPedidoAdmin;
  paymentConfirmedAt: string | null;
  total: number;
  items: { productId: string | null; sku: string | null; name: string; quantity: number; subtotal: number; unitCostSnapshot: number | null }[];
};

export type MetricaPedidos = {
  ventas: number;
  importe: number;
  unidades: number;
  gananciaParcial: number;
  lineasConCosto: number;
  lineasSinCosto: number;
  importeSinCosto: number;
  ganancia: number | null;
  coberturaCostos: "sin-ventas" | "no-calculable" | "parcial" | "completa";
  ranking: { clave: string; nombre: string; sku: string | null; unidades: number; importe: number }[];
};

export type ResultadoPedidos<T> = { ok: true; data: T } | { ok: false; codigo: "sin_permiso" | "no_encontrado" | "invalido" | "conflicto" | "error" };
