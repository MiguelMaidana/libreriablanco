export type TipoComprobanteArca = "A" | "B" | "C";
export type AlicuotaIvaArca = 21 | 10.5 | 0;
export type CondicionFiscalArca = "CONSUMIDOR_FINAL" | "MONOTRIBUTISTA" | "RESPONSABLE_INSCRIPTO" | "EXENTO";

export type ItemPedidoArca = {
  id: string;
  productoId: string | null;
  nombre: string;
  cantidad: number;
  subtotalCentavos: number;
  alicuotaSnapshot: AlicuotaIvaArca | null;
};

export type PedidoFacturacionArca = {
  resueltoManualmente?: boolean;
  id: string;
  numero: string;
  totalCentavos: number;
  pagoConfirmado: boolean;
  estadoPedido: "NEW" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  tipoDocumento: "DNI" | "CUIT" | null;
  numeroDocumento: string | null;
  condicionFiscal: CondicionFiscalArca | null;
  razonSocial: string | null;
  items: ItemPedidoArca[];
};

export type EntradaVistaPreviaArca = {
  orderId: string;
  alicuotas: { orderItemId: string; alicuota: AlicuotaIvaArca }[];
};

export type ActorFacturacionArca = { id: string; permisos: ReadonlySet<string>; esSuperadmin: boolean };

export type EmisorArca = { cuit: string; condicion: "RESPONSABLE_INSCRIPTO" | "MONOTRIBUTISTA"; puntoVenta: number };

export type DetalleFiscalArca = {
  codigo?: string | null;
  orderItemId: string;
  descripcion: string;
  cantidad: number;
  alicuotaOriginal: AlicuotaIvaArca;
  alicuotaAplicada: AlicuotaIvaArca;
  subtotalCentavos: number;
  netoCentavos: number;
  ivaCentavos: number;
  exentoCentavos: number;
};

export type ComprobanteArca = {
  id: string;
  orderId: string;
  tipo: TipoComprobanteArca;
  puntoVenta: number;
  numero: number;
  cae: string | null;
  caeVencimiento: string | null;
  motivoRechazo?: string;
  estado: "reservado" | "incierto" | "rechazado" | "autorizado" | "requiere_revision" | "ausente_confirmado";
  totalCentavos: number;
  detalles: DetalleFiscalArca[];
  payload?: Record<string, unknown>;
  attemptId?: string;
};

export type RespuestaArca<T> = { ok: true; data: T } | { ok: false; motivo?: string; codigo: "no_encontrado" | "sin_permiso" | "sin_configuracion" | "invalido" | "ocupado" | "incierto" | "rechazado" | "ticket_arca_ya_vigente" | "error" };

export type RespuestaWsfeArca = {
  resultado: "A" | "R";
  cae: string | null;
  vencimiento: string | null;
  errores: { codigo: string | null; mensaje: string }[];
  observaciones: { codigo: string | null; mensaje: string }[];
};

export type ConsultaWsfeArca = {
  existe: boolean;
  comprobante?: {
    tipo: number;
    puntoVenta: number;
    numero: number;
    fecha: string;
    documentoTipo: number;
    documentoNumero: string;
    totalCentavos: number;
    netoCentavos: number;
    exentoCentavos: number;
    ivaCentavos: number;
    ivaPorAlicuota: { id: number; baseCentavos: number; importeCentavos: number }[];
    cae: string;
    vencimiento: string;
  };
};
