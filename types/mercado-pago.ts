export type TemaNotificacionMercadoPago = "payment" | "topic_claims_integration_wh" | "topic_chargebacks_wh";

export type EstadoIntentoMercadoPago =
  | "creating"
  | "pending"
  | "uncertain"
  | "rejected"
  | "approved"
  | "refunded"
  | "charged_back"
  | "failed";

export type ReservaIntentoMercadoPago = {
  attemptId: string;
  orderNumber: string;
  total: number;
  status: EstadoIntentoMercadoPago;
  preferenceId: string | null;
};

export type EstadoPagoPublico = {
  token: string;
  orderNumber: string;
  total: number;
  paymentMethod: "BANK_TRANSFER" | "MERCADO_PAGO";
  orderStatus: "NEW" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  paymentStatus: EstadoIntentoMercadoPago | null;
  canRetry: boolean;
};

export type PreferenciaMercadoPago = {
  id: string;
  init_point: string;
  sandbox_init_point: string;
  external_reference?: string | null;
};

export type RecursoPagoMercadoPago = {
  id: number;
  live_mode?: boolean;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
  status_detail?: string;
  transaction_amount_refunded?: number;
  payment_type_id?: string;
};

export type RecursoIncidenciaMercadoPago = {
  id: string | number;
  status?: string;
  payment_id?: string | number;
  resource?: string;
  resource_id?: string | number;
  /** El esquema de importe del recurso no está confirmado, por eso no se acepta como evidencia. */
  amount?: never;
  currency_id?: never;
};

export type ResultadoInicioPagoMercadoPago =
  | { tipo: "ok"; token: string; url: string }
  | { tipo: "campos"; errores: Record<string, string> }
  | { tipo: "cambios"; cambios: import("./pedidos").CambioCarrito[]; lineas: import("./pedidos").LineaCarrito[] }
  | { tipo: "sin-whatsapp" }
  | { tipo: "no-disponible" }
  | { tipo: "compra-pausada" }
  | PagoPendienteMercadoPago
  | { tipo: "error"; token?: string };

export type PagoPendienteMercadoPago = {
  tipo: "pago-pendiente";
  numeroPedido: string;
  token: string;
  pedidoCancelado?: true;
};
export type ResultadoConfirmacionTransferencia = import("./pedidos").ResultadoCheckout | PagoPendienteMercadoPago;
