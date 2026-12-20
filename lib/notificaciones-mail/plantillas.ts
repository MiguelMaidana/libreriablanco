import type { ConfiguracionComercialMail, PedidoMail } from "@/types/notificaciones-mail";
import { mensajeComprobante } from "@/utils/plantillas";
import { armarUrlWhatsApp } from "@/utils/whatsapp";

type Audiencia = "interno" | "cliente";
type EmailArmado = { subject: string; html: string; text: string };

const ETIQUETAS_MEDIO_PAGO: Record<string, string> = { BANK_TRANSFER: "Transferencia bancaria", MERCADO_PAGO: "Mercado Pago" };

/** Nombre legible del medio de pago (el código interno no se muestra en el mail). */
function etiquetaMedioPago(codigo: string): string {
  return ETIQUETAS_MEDIO_PAGO[codigo] ?? codigo;
}

export function escaparHtml(valor: string): string {
  return valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function dinero(valor: number): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 }).format(valor);
}

function nombreRemitente(valor: string): string {
  return valor.replace(/[\r\n<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Librería Blanco";
}

export function formatearRemitente(nombre: string, email: string): string {
  return `${nombreRemitente(nombre)} <${email}>`;
}

function urlBase(): URL | null {
  const crudo = process.env.SITE_URL;
  if (!crudo) return null;
  try {
    const url = new URL(crudo);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return null;
    return url;
  } catch { return null; }
}

export function origenSiteUrlValido(): boolean {
  return urlBase() !== null;
}

function enlacePedido(pedido: PedidoMail): string | null {
  const base = urlBase();
  if (!base) return null;
  return new URL(`/admin/pedidos/${encodeURIComponent(pedido.id)}`, base).toString();
}

function enlaceWhatsApp(config: ConfiguracionComercialMail, pedido: PedidoMail): string | null {
  const numero = config.whatsappNumber?.replace(/\D/g, "") ?? null;
  const plantilla = config.proofTemplate ?? "Hola, hice el pedido {pedido} por {total}. Te envío el comprobante.";
  return armarUrlWhatsApp(numero, mensajeComprobante(plantilla, pedido.numero, pedido.total));
}

function textoComercio(texto: string | null, pedido: PedidoMail): string {
  return (texto ?? "").replace(/\{pedido\}/g, pedido.numero).replace(/\{total\}/g, dinero(pedido.total));
}

function filaTexto(pedido: PedidoMail): string[] {
  return pedido.items.map((item) => `- ${item.nombre}${item.variante ? ` (${item.variante})` : ""} x${item.cantidad}: ${dinero(item.subtotal)}`);
}

export function crearEmailPedido(pedido: PedidoMail, config: ConfiguracionComercialMail, audiencia: Audiencia): EmailArmado {
  const nombre = `${pedido.nombre} ${pedido.apellido}`.trim();
  const link = audiencia === "interno" ? enlacePedido(pedido) : null;
  const transferencia = pedido.medioPago === "BANK_TRANSFER";
  const direccionRetiro = config.address?.trim() ? `Retiro en Sucursal Murguiondo — ${config.address.trim()}` : "Retiro en Sucursal Murguiondo";
  const retiro = ["Mercado Pago procesa el pago. Coordiná el retiro una vez aprobado.", direccionRetiro, config.openingHours ?? ""].filter(Boolean);
  const whatsapp = audiencia === "cliente" && transferencia ? enlaceWhatsApp(config, pedido) : null;
  const saludo = nombre.replace(/(^|\s)\p{L}/gu, (inicial) => inicial.toLocaleUpperCase("es-AR"));
  const heading = audiencia === "interno" ? `Nuevo pedido ${pedido.numero}` : `Gracias por tu compra, ${saludo}`;
  const filas = pedido.items.map((item) => `<tr><td style="padding:10px 0;border-bottom:1px solid #eee;color:#222;font-size:14px">${escaparHtml(item.nombre)}${item.variante ? `<br><span style="color:#666">${escaparHtml(item.variante)}</span>` : ""} × ${item.cantidad}</td><td style="padding:10px 0;border-bottom:1px solid #eee;text-align:right;color:#222;font-size:14px">${escaparHtml(dinero(item.subtotal))}</td></tr>`).join("");
  const seccionesInterno = audiencia === "interno" ? `<h2 style="font-size:16px;color:#dc2626">Datos del comprador</h2><p>${escaparHtml(nombre)}<br>${escaparHtml(pedido.email)}<br>${escaparHtml(pedido.telefono)}</p>${pedido.factura.tipoDocumento ? `<h2 style="font-size:16px;color:#dc2626">Facturación</h2><p>${escaparHtml(pedido.factura.tipoDocumento)} ${escaparHtml(pedido.factura.numeroDocumento ?? "")}<br>${escaparHtml(pedido.factura.condicionFiscal ?? "")}<br>${escaparHtml(pedido.factura.razonSocial ?? "")}</p>` : ""}${link ? `<p><a href="${escaparHtml(link)}" style="display:inline-block;background:#dc2626;color:white;padding:12px 20px;border-radius:6px;text-decoration:none">Ir al pedido</a></p>` : ""}` : !transferencia ? `<p>${retiro.map(escaparHtml).join("<br>")}</p>` : `
    <h2 style="font-size:16px;color:#dc2626">Datos para transferir</h2>
    <p>${[config.transferBank, config.transferAlias ? `Alias: ${config.transferAlias}` : null, config.transferCbu ? `CBU/CVU: ${config.transferCbu}` : null, config.transferHolder ? `Titular: ${config.transferHolder}` : null, config.transferInstructions].filter((valor): valor is string => valor !== null).map(escaparHtml).join("<br>") || "La librería te compartirá los datos para transferir."}</p>
    <h2 style="font-size:16px;color:#dc2626">Comprobante y retiro</h2>
    <p>Enviá el comprobante por WhatsApp para coordinar el retiro.${whatsapp ? ` <a href="${escaparHtml(whatsapp)}">Enviar comprobante por WhatsApp</a>` : ""}<br>${escaparHtml(direccionRetiro)}<br>${escaparHtml(config.openingHours ?? "")}<br>${escaparHtml(textoComercio(config.pickupText, pedido))}</p>`;
  const base = audiencia === "cliente" ? urlBase() : null;
  const legales = base ? [
    ["Términos y condiciones",new URL("/terminos-y-condiciones",base).href],
    ["BOTÓN DE ARREPENTIMIENTO",new URL("/arrepentimiento",base).href],
  ] as const : [];
  const html = `<!doctype html><html lang="es"><body><table role="presentation" width="100%" style="background:#f7f7f7;padding:24px 8px;font-family:Arial,Helvetica,sans-serif;color:#1f1f1f"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:8px;padding:24px"><tr><td><header style="background:#dc2626;padding:18px;color:#fff;font-size:20px;font-weight:bold">${escaparHtml(config.storeName)}${config.branchName ? ` · ${escaparHtml(config.branchName)}` : ""}</header><main><h1 style="font-size:21px">${escaparHtml(heading)}</h1><p>Pedido <strong>${escaparHtml(pedido.numero)}</strong> · Medio de pago: ${escaparHtml(etiquetaMedioPago(pedido.medioPago))}</p><table role="presentation" width="100%"><tbody>${filas}</tbody></table><p style="text-align:right;font-weight:bold;font-size:17px">Total: ${escaparHtml(dinero(pedido.total))}</p>${seccionesInterno}${legales.map(([texto,url])=>`<p><a href="${escaparHtml(url)}">${texto}</a></p>`).join("")}</main><footer style="border-top:1px solid #ddd;margin-top:20px;padding-top:12px;font-size:12px">${escaparHtml(config.storeName)} · ${escaparHtml(config.phone ?? "")}</footer></td></tr></table></td></tr></table></body></html>`;
  const lines = [heading, `Pedido ${pedido.numero}`, `Medio de pago: ${etiquetaMedioPago(pedido.medioPago)}`, "", ...filaTexto(pedido), "", `Total: ${dinero(pedido.total)}`];
  if (audiencia === "interno") lines.push("", `Comprador: ${nombre}`, `Email: ${pedido.email}`, `Teléfono: ${pedido.telefono}`,
    ...(pedido.factura.tipoDocumento ? [`Factura: ${pedido.factura.tipoDocumento} ${pedido.factura.numeroDocumento ?? ""}`, `Condición fiscal: ${pedido.factura.condicionFiscal ?? ""}`, `Razón social: ${pedido.factura.razonSocial ?? ""}`] : []), ...(link ? ["", `Ver pedido: ${link}`] : []));
  else if (!transferencia) lines.push("", ...retiro);
  else lines.push("", "Datos para transferir", config.transferBank ?? "", config.transferAlias ? `Alias: ${config.transferAlias}` : "", config.transferCbu ? `CBU/CVU: ${config.transferCbu}` : "", config.transferHolder ? `Titular: ${config.transferHolder}` : "", config.transferInstructions ?? "", "", "Comprobante y retiro", "Enviá el comprobante por WhatsApp para coordinar el retiro.", ...(whatsapp ? [`Enviar comprobante por WhatsApp: ${whatsapp}`] : []), direccionRetiro, config.openingHours ?? "", textoComercio(config.pickupText, pedido));
  for (const [texto,url] of legales) lines.push(texto+" · "+url);
  return { subject: audiencia === "interno" ? `Nuevo pedido — ${pedido.numero}` : `Confirmación de tu pedido ${pedido.numero}`, html, text: lines.filter((line, index) => line || lines[index - 1]).join("\n") };
}
