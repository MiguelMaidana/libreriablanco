import { mensajeConsultaGeneral, mensajeListaUtiles } from "@/utils/whatsapp";

export type PreguntaFrecuente = {
  pregunta: string;
  respuesta: string;
  /** Si es true, la página agrega un enlace a WhatsApp (solo cuando hay número configurado). */
  consultaWhatsApp: boolean;
  mensajeWhatsApp: string;
};

/**
 * Las 7 preguntas del sitio de referencia, con respuestas según las reglas del MVP.
 * Las de cambios y devoluciones, IVA, factura y listas de útiles remiten a WhatsApp: no se inventan políticas.
 */
export const PREGUNTAS_FRECUENTES: readonly PreguntaFrecuente[] = [
  {
    pregunta: "¿Hacen envíos?",
    respuesta:
      "Podés retirar gratis por nuestro local. Si necesitás envío, consultanos por WhatsApp y lo coordinamos.",
    consultaWhatsApp: true,
    mensajeWhatsApp: mensajeConsultaGeneral(),
  },
  {
    pregunta: "¿Qué medios de pago aceptan?",
    respuesta:
      "El pago es por transferencia bancaria. Una vez hecha, nos enviás el comprobante por WhatsApp y coordinamos el retiro.",
    consultaWhatsApp: false,
    mensajeWhatsApp: mensajeConsultaGeneral(),
  },
  {
    pregunta: "¿Puedo cambiar o devolver un producto?",
    respuesta: "Consultanos por WhatsApp y te contamos cómo hacerlo.",
    consultaWhatsApp: true,
    mensajeWhatsApp: mensajeConsultaGeneral(),
  },
  {
    pregunta: "¿Los precios incluyen IVA?",
    respuesta: "Consultanos por WhatsApp y te respondemos con el detalle.",
    consultaWhatsApp: true,
    mensajeWhatsApp: mensajeConsultaGeneral(),
  },
  {
    pregunta: "¿Cómo sé si un producto tiene stock?",
    respuesta:
      "En cada producto ves si está disponible o sin disponibilidad. Si tenés dudas, consultanos por WhatsApp.",
    consultaWhatsApp: true,
    mensajeWhatsApp: mensajeConsultaGeneral(),
  },
  {
    pregunta: "¿Emiten factura?",
    respuesta: "Consultanos por WhatsApp y te contamos.",
    consultaWhatsApp: true,
    mensajeWhatsApp: mensajeConsultaGeneral(),
  },
  {
    pregunta: "¿Tienen lista de útiles escolares?",
    respuesta: "Mandanos tu lista por WhatsApp y te la armamos.",
    consultaWhatsApp: true,
    mensajeWhatsApp: mensajeListaUtiles(),
  },
];
