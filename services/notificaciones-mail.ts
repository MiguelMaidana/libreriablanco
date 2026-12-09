import "server-only";
import { Resend } from "resend";
import { crearEmailPedido, formatearRemitente, origenSiteUrlValido } from "@/lib/notificaciones-mail/plantillas";
import { validarEmailPersistido } from "@/lib/validations/notificaciones-mail";
import { registrarError } from "@/utils/errores";
import { leerConfiguracionNotificacionesMail, leerPedidoMail } from "./notificaciones-mail-datos";

const PLAZO_MS = 5_000;

function registrarCodigo(codigo: string): void {
  // Solo códigos constantes. No agregar errores del proveedor ni datos del pedido.
  registrarError("notificaciones-mail", codigo);
}

async function enviarConPlazo(resend: Resend, datos: { from: string; to: string; subject: string; html: string; text: string }, audiencia: "interno" | "cliente"): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const resultado = await Promise.race([
      resend.emails.send(datos).then((result) => {
        if (!result.error) return "ok" as const;
        // Solo el tipo de error del proveedor (código fijo, p. ej. validation_error): sin destinatarios ni datos del pedido.
        const tipo = typeof result.error.name === "string" && /^[a-z_]{1,60}$/.test(result.error.name) ? result.error.name : "desconocido";
        registrarCodigo(`${audiencia === "interno" ? "mail_fallo_interno" : "mail_fallo_cliente"}:${tipo}`);
        return "error" as const;
      }),
      new Promise<"timeout">((resolve) => { timer = setTimeout(() => resolve("timeout"), PLAZO_MS); }),
    ]);
    if (resultado === "timeout") registrarCodigo(audiencia === "interno" ? "mail_timeout_interno" : "mail_timeout_cliente");
  } catch {
    registrarCodigo(audiencia === "interno" ? "mail_excepcion_interno" : "mail_excepcion_cliente");
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Programa, sin reintentos, los avisos para un pedido nuevo. El caller ejecuta esto dentro de `after()`. */
export async function notificarPedidoNuevo(token: string): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;
  try {
    const [configuracion, datosPedido] = await Promise.all([leerConfiguracionNotificacionesMail(), leerPedidoMail(token)]);
    if (!datosPedido) { registrarCodigo("mail_pedido_no_encontrado"); return; }

    const remitente = validarEmailPersistido(configuracion.senderEmail);
    if (!remitente) { registrarCodigo("mail_remitente_invalido"); return; }

    const privado = configuracion.notificationEmail;
    const destinoInterno = privado ? validarEmailPersistido(privado) : validarEmailPersistido(datosPedido.config.publicEmail);
    if (!destinoInterno) registrarCodigo(privado ? "mail_destino_interno_invalido" : "mail_fallback_interno_invalido");

    const destinoCliente = configuracion.customerEmailEnabled ? validarEmailPersistido(datosPedido.pedido.email) : null;
    if (configuracion.customerEmailEnabled && !destinoCliente) registrarCodigo("mail_destino_cliente_invalido");
    if (!destinoInterno && !destinoCliente) return;

    const resend = new Resend(process.env.RESEND_API_KEY);
    const envios: Promise<void>[] = [];
    if (destinoInterno) {
      if (!origenSiteUrlValido()) registrarCodigo("mail_site_url_ausente_o_invalida");
      const email = crearEmailPedido(datosPedido.pedido, datosPedido.config, "interno");
      envios.push(enviarConPlazo(resend, { from: formatearRemitente(datosPedido.config.storeName, remitente), to: destinoInterno, ...email }, "interno"));
    }
    if (destinoCliente) {
      const email = crearEmailPedido(datosPedido.pedido, datosPedido.config, "cliente");
      envios.push(enviarConPlazo(resend, { from: formatearRemitente(datosPedido.config.storeName, remitente), to: destinoCliente, ...email }, "cliente"));
    }
    await Promise.allSettled(envios);
  } catch {
    registrarCodigo("mail_preparacion_fallida");
  }
}
