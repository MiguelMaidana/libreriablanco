export type ConfiguracionNotificacionesMail = {
  notificationEmail: string | null;
  customerEmailEnabled: boolean;
  senderEmail: string;
  version: number;
};

export type DatosConfiguracionNotificacionesMail = Omit<ConfiguracionNotificacionesMail, "version">;

export type ItemMailPedido = {
  nombre: string;
  variante: string | null;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
};

export type PedidoMail = {
  id: string;
  numero: string;
  token: string;
  total: number;
  medioPago: string;
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  factura: { tipoDocumento: string | null; numeroDocumento: string | null; condicionFiscal: string | null; razonSocial: string | null };
  items: ItemMailPedido[];
};

export type ConfiguracionComercialMail = {
  storeName: string;
  branchName: string | null;
  address: string | null;
  openingHours: string | null;
  phone: string | null;
  whatsappNumber: string | null;
  pickupText: string | null;
  proofTemplate: string | null;
  shippingTemplate: string | null;
  transferAlias: string | null;
  transferCbu: string | null;
  transferHolder: string | null;
  transferBank: string | null;
  transferInstructions: string | null;
  publicEmail: string | null;
};
