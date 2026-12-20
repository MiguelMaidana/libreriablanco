import { validarDocumento, validarEmail, validarTelefono, validarTexto, validarTextoOpcional, validarTextoOpcionalMultilinea, validarUuid, esObjeto } from "@/lib/validations/campos";
import type { DatosFiscalesClienteAdmin, EstadoPedidoAdmin, FiltroArrepentimientos, FiltroPedidos } from "@/types/admin-pedidos";
import { esNumeroWhatsApp } from "@/utils/whatsapp";
import { esUrlMapsValida, normalizarUrlMaps } from "@/utils/maps";
import type { ResultadoValidacion } from "@/lib/validations/admin";
import type { CondicionFiscal, TipoDocumento } from "@/types/pedidos";

const ESTADOS: readonly EstadoPedidoAdmin[] = ["NEW", "CONFIRMED", "COMPLETED", "CANCELLED"];
const MAX_PLANTILLA = 500;
const CONDICIONES_FISCALES: readonly CondicionFiscal[] = ["CONSUMIDOR_FINAL", "MONOTRIBUTISTA", "RESPONSABLE_INSCRIPTO", "EXENTO"];
const TIPOS_DOCUMENTO: readonly TipoDocumento[] = ["DNI", "CUIT"];

function fallo<T>(errores: Record<string, string>): ResultadoValidacion<T> {
  return { ok: false, errores };
}

function fechaValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.valueOf()) && fecha.toISOString().slice(0, 10) === valor;
}

/** Valida y normaliza filtros combinables de la lista; las fechas son inclusivas. */
export function validarFiltrosPedidos(entrada: unknown): ResultadoValidacion<FiltroPedidos> {
  if (!esObjeto(entrada)) return fallo({ general: "Revisá los filtros e intentá nuevamente." });
  const errores: Record<string, string> = {};
  const consulta = typeof entrada.consulta === "string" ? entrada.consulta.trim().slice(0, 120) : "";
  const estado = entrada.estado === undefined ? "NEW" : entrada.estado === "todos" ? "todos" : ESTADOS.includes(entrada.estado as EstadoPedidoAdmin) ? entrada.estado as EstadoPedidoAdmin : null;
  if (estado === null) errores.estado = "Elegí un estado válido.";
  const desde = entrada.desde === "" || entrada.desde === null || entrada.desde === undefined ? null : entrada.desde;
  const hasta = entrada.hasta === "" || entrada.hasta === null || entrada.hasta === undefined ? null : entrada.hasta;
  if (desde !== null && !fechaValida(desde)) errores.desde = "Ingresá una fecha válida.";
  if (hasta !== null && !fechaValida(hasta)) errores.hasta = "Ingresá una fecha válida.";
  if (fechaValida(desde) && fechaValida(hasta) && desde > hasta) errores.desde = "La fecha desde no puede ser posterior a la fecha hasta.";
  const pagina = typeof entrada.pagina === "number" ? entrada.pagina : typeof entrada.pagina === "string" && /^\d+$/.test(entrada.pagina) ? Number(entrada.pagina) : 1;
  if (!Number.isSafeInteger(pagina) || pagina < 1) errores.pagina = "La página no es válida.";
  if (Object.keys(errores).length) return fallo(errores);
  return { ok: true, datos: { consulta, estado: estado as FiltroPedidos["estado"], desde: desde as string | null, hasta: hasta as string | null, pagina: Math.min(pagina, 1_000_000) } };
}

export function validarFiltrosArrepentimientos(entrada: unknown): ResultadoValidacion<FiltroArrepentimientos> {
  if (!esObjeto(entrada)) return fallo({ general: "Revisá los filtros e intentá nuevamente." });
  const errores: Record<string, string> = {};
  const estado = entrada.estado === undefined || entrada.estado === "PENDING" ? "PENDING"
    : entrada.estado === "ATTENDED" || entrada.estado === "todos" ? entrada.estado : null;
  if (!estado) errores.estado = "Elegí un estado válido.";
  const consulta = typeof entrada.consulta === "string" ? entrada.consulta.trim().slice(0, 120) : "";
  const pagina = typeof entrada.pagina === "number" ? entrada.pagina
    : typeof entrada.pagina === "string" && /^\d+$/.test(entrada.pagina) ? Number(entrada.pagina) : 1;
  if (!Number.isSafeInteger(pagina) || pagina < 1) errores.pagina = "La página no es válida.";
  if (Object.keys(errores).length) return fallo(errores);
  return { ok: true, datos: { estado: estado as FiltroArrepentimientos["estado"], consulta, pagina: Math.min(pagina, 1_000_000) } };
}

export function validarAtenderArrepentimiento(entrada: unknown): ResultadoValidacion<{ solicitudId: string; pedidoId: string | null; notaInterna: string | null }> {
  if (!esObjeto(entrada)) return fallo({ general: "La solicitud no es válida." });
  const errores: Record<string, string> = {};
  const solicitud = validarUuid(entrada.solicitudId);
  if (!solicitud.ok) errores.solicitudId = solicitud.mensaje;
  const pedido = entrada.pedidoId === null || entrada.pedidoId === undefined || entrada.pedidoId === "" ? null : validarUuid(entrada.pedidoId);
  if (pedido && !pedido.ok) errores.pedidoId = pedido.mensaje;
  const nota = validarTextoOpcionalMultilinea(entrada.notaInterna, 1000);
  if (!nota.ok) errores.notaInterna = nota.mensaje;
  if (Object.keys(errores).length) return fallo(errores);
  return { ok: true, datos: { solicitudId: solicitud.ok ? solicitud.valor : "", pedidoId: pedido && pedido.ok ? pedido.valor : null, notaInterna: nota.ok ? nota.valor : null } };
}

/** Solo permite las transiciones del flujo; cancelar siempre requiere motivo. */
export function validarTransicionPedido(entrada: unknown): ResultadoValidacion<{ pedidoId: string; version: number; hacia: EstadoPedidoAdmin; motivo: string | null }> {
  if (!esObjeto(entrada)) return fallo({ general: "La acción no es válida." });
  const errores: Record<string, string> = {};
  const id = validarUuid(entrada.pedidoId);
  if (!id.ok) errores.pedidoId = id.mensaje;
  const hacia = ESTADOS.includes(entrada.hacia as EstadoPedidoAdmin) ? entrada.hacia as EstadoPedidoAdmin : null;
  if (!hacia) errores.hacia = "Elegí un estado válido.";
  const version = typeof entrada.version === "number" ? entrada.version : typeof entrada.version === "string" && /^\d+$/.test(entrada.version) ? Number(entrada.version) : NaN;
  if (!Number.isSafeInteger(version) || version < 1) errores.version = "El pedido cambió. Actualizá la página e intentá nuevamente.";
  const motivoResult = validarTextoOpcionalMultilinea(entrada.motivo, 1000);
  if (!motivoResult.ok) errores.motivo = motivoResult.mensaje;
  else if (hacia === "CANCELLED" && !motivoResult.valor) errores.motivo = "Contanos el motivo de la cancelación.";
  if (Object.keys(errores).length) return fallo(errores);
  return { ok: true, datos: { pedidoId: id.ok ? id.valor : "", version, hacia: hacia as EstadoPedidoAdmin, motivo: motivoResult.ok ? motivoResult.valor : null } };
}

export const MOTIVOS_CANCELACION = ["CUSTOMER_WITHDRAWAL", "OUT_OF_STOCK", "ORDER_ERROR", "NOT_PICKED_UP", "OTHER"] as const;
export type MotivoCancelacion = typeof MOTIVOS_CANCELACION[number];

export function validarCancelacionPedido(entrada: unknown): ResultadoValidacion<{ pedidoId: string; version: number; motivoCodigo: MotivoCancelacion; motivo: string; confirmar: boolean; solicitudId: string | null }> {
  if (!esObjeto(entrada)) return fallo({ general: "La acción no es válida." });
  const errores: Record<string, string> = {};
  const id = validarUuid(entrada.pedidoId);
  if (!id.ok) errores.pedidoId = id.mensaje;
  const version = typeof entrada.version === "number" ? entrada.version : typeof entrada.version === "string" && /^\d+$/.test(entrada.version) ? Number(entrada.version) : NaN;
  if (!Number.isSafeInteger(version) || version < 1) errores.version = "El pedido cambió. Actualizá la página e intentá nuevamente.";
  const motivoCodigo = MOTIVOS_CANCELACION.includes(entrada.motivoCodigo as MotivoCancelacion) ? entrada.motivoCodigo as MotivoCancelacion : null;
  if (!motivoCodigo) errores.motivoCodigo = "Elegí un motivo válido.";
  const motivoTexto = validarTextoOpcionalMultilinea(entrada.motivo, 1000);
  if (!motivoTexto.ok) errores.motivo = "Revisá el detalle del motivo.";
  else if (motivoCodigo === "OTHER" && !motivoTexto.valor) errores.motivo = "Contanos el motivo de la cancelación.";
  else if (motivoCodigo !== "OTHER" && motivoTexto.valor && motivoTexto.valor.length > 160) errores.motivo = "El detalle puede tener hasta 160 caracteres.";
  if (entrada.confirmar !== true) errores.confirmar = "Confirmá la cancelación del pedido.";
  const solicitudId = entrada.solicitudId === null || entrada.solicitudId === undefined || entrada.solicitudId === "" ? null : validarUuid(entrada.solicitudId);
  if (solicitudId && !solicitudId.ok) errores.solicitudId = "La solicitud de arrepentimiento no es válida.";
  if (Object.keys(errores).length) return fallo(errores);
  const etiquetas: Record<MotivoCancelacion, string> = { CUSTOMER_WITHDRAWAL: "Arrepentimiento del cliente", OUT_OF_STOCK: "Sin stock", ORDER_ERROR: "Error en el pedido", NOT_PICKED_UP: "Pedido no retirado", OTHER: "Otro" };
  const motivo = motivoCodigo === "OTHER" ? (motivoTexto.ok ? motivoTexto.valor ?? "" : "") : [etiquetas[motivoCodigo as MotivoCancelacion], motivoTexto.ok ? motivoTexto.valor : null].filter(Boolean).join(" — ");
  return { ok: true, datos: { pedidoId: id.ok ? id.valor : "", version, motivoCodigo: motivoCodigo as MotivoCancelacion, motivo, confirmar: true, solicitudId: solicitudId && solicitudId.ok ? solicitudId.valor : null } };
}

/** Contacto y datos fiscales opcionales. El email no forma parte de esta entrada. */
export function validarEdicionCliente(entrada: unknown): ResultadoValidacion<{ clienteId: string; version: number; nombre: string; apellido: string; telefono: string } & DatosFiscalesClienteAdmin> {
  if (!esObjeto(entrada)) return fallo({ general: "Revisá los datos del cliente." });
  const errores: Record<string, string> = {};
  const id = validarUuid(entrada.clienteId);
  if (!id.ok) errores.clienteId = id.mensaje;
  const nombre = validarTexto(entrada.nombre, { etiqueta: "el nombre", maximo: 60 });
  const apellido = validarTexto(entrada.apellido, { etiqueta: "el apellido", maximo: 60 });
  const telefono = validarTelefono(entrada.telefono);
  if (!nombre.ok) errores.nombre = nombre.mensaje;
  if (!apellido.ok) errores.apellido = apellido.mensaje;
  if (!telefono.ok) errores.telefono = telefono.mensaje;
  const documentTypeSupplied = entrada.documentType !== null && entrada.documentType !== "" && entrada.documentType !== undefined;
  const documentType = documentTypeSupplied && TIPOS_DOCUMENTO.includes(entrada.documentType as TipoDocumento) ? entrada.documentType as TipoDocumento : null;
  if (documentTypeSupplied && documentType === null) errores.documentType = "Elegí un tipo de documento válido.";
  const numeroOpcional = validarTextoOpcional(entrada.documentNumber, 20);
  if (!numeroOpcional.ok) errores.documentNumber = numeroOpcional.mensaje;
  let documentNumber = numeroOpcional.ok ? numeroOpcional.valor : null;
  if ((documentType === null) !== (documentNumber === null)) errores.documentNumber = "Completá tipo y número de documento, o dejá ambos vacíos.";
  if (documentType && documentNumber) {
    const documento = validarDocumento(documentType, documentNumber);
    if (!documento.ok) errores.documentNumber = documento.mensaje;
    else documentNumber = documento.valor;
  }
  const taxConditionSupplied = entrada.taxCondition !== null && entrada.taxCondition !== "" && entrada.taxCondition !== undefined;
  const taxCondition = taxConditionSupplied && CONDICIONES_FISCALES.includes(entrada.taxCondition as CondicionFiscal) ? entrada.taxCondition as CondicionFiscal : null;
  if (taxConditionSupplied && taxCondition === null) errores.taxCondition = "Elegí una condición frente al IVA válida.";
  const businessNameResult = validarTextoOpcional(entrada.businessName, 120);
  if (!businessNameResult.ok) errores.businessName = businessNameResult.mensaje;
  const version = typeof entrada.version === "number" ? entrada.version : typeof entrada.version === "string" && /^\d+$/.test(entrada.version) ? Number(entrada.version) : NaN;
  if (!Number.isSafeInteger(version) || version < 1) errores.version = "El cliente cambió. Actualizá la página e intentá nuevamente.";
  if (Object.keys(errores).length) return fallo(errores);
  return { ok: true, datos: { clienteId: id.ok ? id.valor : "", version, nombre: nombre.ok ? nombre.valor : "", apellido: apellido.ok ? apellido.valor : "", telefono: telefono.ok ? telefono.valor : "",
    documentType, documentNumber, taxCondition, businessName: businessNameResult.ok ? businessNameResult.valor : null } };
}

export type SeccionConfiguracion = "contacto" | "mensajes" | "transferencia" | "portada" | "compra";
export type DatosSeccionConfiguracion = Record<string, string | boolean | null>;

function textoSeccion(entrada: Record<string, unknown>, clave: string, etiqueta: string, maximo: number, errores: Record<string, string>, multilinea = false): string | null {
  const resultado = multilinea ? validarTextoOpcionalMultilinea(entrada[clave], maximo) : validarTextoOpcional(entrada[clave], maximo);
  if (!resultado.ok) errores[clave] = resultado.mensaje;
  return resultado.ok ? resultado.valor : null;
}

/** Valida una sección completa de settings antes de enviarla a la RPC con compare-and-swap. */
export function validarSeccionConfiguracion(entrada: unknown): ResultadoValidacion<{ seccion: SeccionConfiguracion; version: number; datos: DatosSeccionConfiguracion }> {
  if (!esObjeto(entrada) || !esObjeto(entrada.datos)) return fallo({ general: "La configuración no es válida." });
  const seccion = ["contacto", "mensajes", "transferencia", "portada", "compra"].includes(String(entrada.seccion)) ? entrada.seccion as SeccionConfiguracion : null;
  const errores: Record<string, string> = {};
  if (!seccion) errores.seccion = "Elegí una sección válida.";
  const version = typeof entrada.version === "number" ? entrada.version : typeof entrada.version === "string" && /^\d+$/.test(entrada.version) ? Number(entrada.version) : NaN;
  if (!Number.isSafeInteger(version) || version < 1) errores.version = "La configuración cambió. Actualizá la página e intentá nuevamente.";
  const bruto = entrada.datos;
  const datos: DatosSeccionConfiguracion = {};
  if (seccion === "contacto") {
    for (const clave of ["storeName", "branchName", "address", "phone", "email", "openingHours", "facebookUrl", "instagramUrl", "whatsappNumber", "chilavertBranchName", "chilavertAddress", "chilavertPhone", "chilavertOpeningHours", "chilavertWhatsappNumber"] as const) {
      const multilinea = ["address", "openingHours", "chilavertAddress", "chilavertOpeningHours"].includes(clave);
      datos[clave] = textoSeccion(bruto, clave, clave, multilinea ? 500 : 180, errores, multilinea);
    }
    if (datos.address === null) errores.address = "Ingresá la dirección de la sucursal central.";
    for (const clave of ["murguiondoMapsUrl", "chilavertMapsUrl"] as const) {
      const valor = normalizarUrlMaps(typeof bruto[clave] === "string" ? bruto[clave] : null);
      datos[clave] = valor;
      if (valor && !esUrlMapsValida(valor)) errores[clave] = "Ingresá un enlace seguro de Google Maps válido.";
    }
    if (datos.storeName === null) errores.storeName = "Ingresá el nombre del comercio.";
    const whatsappNumber = datos.whatsappNumber;
    const chilavertWhatsapp = datos.chilavertWhatsappNumber;
    if (typeof chilavertWhatsapp === "string" && chilavertWhatsapp && !esNumeroWhatsApp(chilavertWhatsapp)) errores.chilavertWhatsappNumber = "Ingresá un WhatsApp con código de país y solo números.";
    if (typeof whatsappNumber === "string" && whatsappNumber && !esNumeroWhatsApp(whatsappNumber)) errores.whatsappNumber = "Ingresá un WhatsApp con código de país y solo números.";
    const emailValue = datos.email;
    if (typeof emailValue === "string" && emailValue) {
      const email = validarEmail(emailValue);
      if (!email.ok) errores.email = email.mensaje;
      else datos.email = email.valor;
    }
    for (const clave of ["facebookUrl", "instagramUrl"] as const) {
      const valor = datos[clave];
      if (typeof valor === "string" && valor && !/^https:\/\//i.test(valor)) errores[clave] = "Usá una URL segura que empiece con https://.";
    }
  } else if (seccion === "mensajes") {
    for (const clave of ["whatsappGeneralTemplate", "pickupText", "whatsappProofTemplate", "whatsappShippingTemplate"] as const) {
      datos[clave] = textoSeccion(bruto, clave, clave, clave === "pickupText" ? 1000 : MAX_PLANTILLA, errores, true);
      if (typeof datos[clave] !== "string" || !datos[clave]) errores[clave] = "Este mensaje no puede quedar vacío.";
    }
    for (const clave of ["whatsappProofTemplate", "whatsappShippingTemplate"] as const) {
      const valor = datos[clave];
      if (typeof valor === "string" && /\{(?!pedido\}|total\})[^{}]*\}/.test(valor)) errores[clave] = "Usá solo los marcadores {pedido} y {total}.";
    }
  } else if (seccion === "transferencia") {
    for (const clave of ["transferAlias", "transferHolder", "transferBank"] as const) datos[clave] = textoSeccion(bruto, clave, clave, 120, errores);
    datos.transferInstructions = textoSeccion(bruto, "transferInstructions", "instrucciones", 500, errores, true);
    const cbu = textoSeccion(bruto, "transferCbu", "CBU", 22, errores);
    if (cbu && !/^\d{22}$/.test(cbu)) errores.transferCbu = "El CBU debe tener 22 dígitos.";
    datos.transferCbu = cbu;
  } else if (seccion === "portada") {
    for (const clave of ["heroTitle", "heroSubtitle", "heroButtonText"] as const) datos[clave] = textoSeccion(bruto, clave, clave, 180, errores, clave === "heroSubtitle");
    const href = textoSeccion(bruto, "heroButtonHref", "enlace", 300, errores);
    if (href && (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/\\"))) errores.heroButtonHref = "El enlace de portada debe ser una ruta interna segura.";
    datos.heroButtonHref = href;
  } else if (seccion === "compra") {
    if (typeof bruto.purchaseEnabled !== "boolean") errores.purchaseEnabled = "Elegí si la compra está habilitada.";
    else datos.purchaseEnabled = bruto.purchaseEnabled;
  }
  if (Object.keys(errores).length) return fallo(errores);
  return { ok: true, datos: { seccion: seccion as SeccionConfiguracion, version, datos } };
}

/** Email opcional para la búsqueda administrativa de pedidos. */
export function validarEmailFiltro(valor: unknown): string | null {
  if (typeof valor !== "string" || valor.trim() === "") return null;
  const resultado = validarEmail(valor);
  return resultado.ok ? resultado.valor : null;
}
