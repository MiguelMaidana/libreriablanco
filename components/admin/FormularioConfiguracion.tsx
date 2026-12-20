"use client";

import { useState, useTransition } from "react";
import { guardarConfiguracionAction } from "@/app/admin/(panel)/configuracion/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { useAdvertirSalida } from "@/components/admin/useAdvertirSalida";
import type { ConfiguracionAdmin } from "@/types/admin-pedidos";
import type { DatosSeccionConfiguracion, SeccionConfiguracion } from "@/lib/validations/admin-pedidos";
import { normalizarUrlMaps } from "@/utils/maps";

type Props = { inicial: ConfiguracionAdmin; puedeEditar: boolean };
type ClaveTexto = Exclude<keyof ConfiguracionAdmin, "version" | "purchaseEnabled">;
type EstadoMensaje = { tipo: "exito" | "error"; texto: string };

function plantilla(texto: string): string {
  return texto.replace(/\{pedido\}/g, "PED-000123").replace(/\{total\}/g, "$ 25.000");
}

function ValorPreview({ texto }: { texto: string }) {
  return <blockquote className="whitespace-pre-wrap rounded-md border border-border bg-muted p-3" data-testid="vista-previa-mensaje">{texto || "La vista previa aparecerá cuando haya un mensaje."}</blockquote>;
}

export function FormularioConfiguracion({ inicial, puedeEditar }: Props) {
  const [datos, setDatos] = useState(inicial);
  const [guardados, setGuardados] = useState(inicial);
  const [pendiente, iniciar] = useTransition();
  const [mensajes, setMensajes] = useState<Partial<Record<SeccionConfiguracion, EstadoMensaje>>>({});
  useAdvertirSalida(puedeEditar && JSON.stringify(datos) !== JSON.stringify(guardados));

  function cambiarTexto(clave: ClaveTexto, valor: string) {
    setDatos((actual) => ({ ...actual, [clave]: valor }));
  }

  function campo(clave: ClaveTexto, etiqueta: string, multilinea = false, tipo: "text" | "email" | "tel" = "text") {
    return <CampoFormulario id={`config-${clave}`} etiqueta={etiqueta} tipo={tipo} multilinea={multilinea} valor={datos[clave] ?? ""} onCambiar={(valor) => cambiarTexto(clave, valor)} />;
  }

  function guardar(evento: React.FormEvent<HTMLFormElement>, seccion: SeccionConfiguracion, claves: ClaveTexto[] = []) {
    evento.preventDefault();
    setMensajes((actual) => ({ ...actual, [seccion]: undefined }));
    const valores: DatosSeccionConfiguracion = {};
    for (const clave of claves) {
      const valor = seccion === "contacto" && (clave === "murguiondoMapsUrl" || clave === "chilavertMapsUrl")
        ? normalizarUrlMaps(datos[clave])
        : datos[clave];
      valores[clave] = valor;
      if (seccion === "contacto" && (clave === "murguiondoMapsUrl" || clave === "chilavertMapsUrl")) cambiarTexto(clave, valor ?? "");
    }
    if (seccion === "compra") valores.purchaseEnabled = datos.purchaseEnabled;
    iniciar(async () => {
      const resultado = await guardarConfiguracionAction({ version: datos.version, seccion, datos: valores });
      if (!resultado.ok) {
        setMensajes((actual) => ({ ...actual, [seccion]: { tipo: "error", texto: resultado.mensaje } }));
        return;
      }
      if (!("version" in resultado) || typeof resultado.version !== "number") {
        setMensajes((actual) => ({ ...actual, [seccion]: { tipo: "error", texto: "No pudimos confirmar la versión guardada. Actualizá la página antes de volver a guardar." } }));
        return;
      }
      const versionNueva = resultado.version;
      setDatos((actual) => ({ ...actual, version: versionNueva }));
      setGuardados((actual) => {
        const siguiente = { ...actual, version: versionNueva };
        for (const clave of claves) copiarValorConfiguracion(siguiente, datos, clave);
        if (seccion === "compra") siguiente.purchaseEnabled = datos.purchaseEnabled;
        return siguiente;
      });
      setMensajes((actual) => ({ ...actual, [seccion]: { tipo: "exito", texto: resultado.mensaje ?? "La sección quedó guardada." } }));
    });
  }

  function formulario(seccion: SeccionConfiguracion, titulo: string, contenido: React.ReactNode, claves: ClaveTexto[] = []) {
    return (
      <form onSubmit={(evento) => guardar(evento, seccion, claves)} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card md:p-5" aria-labelledby={`titulo-${seccion}`}>
        <h2 id={`titulo-${seccion}`} className="font-heading text-lg font-bold">{titulo}</h2>
        {mensajes[seccion] ? <AvisoAdmin tipo={mensajes[seccion]!.tipo}>{mensajes[seccion]!.texto}</AvisoAdmin> : null}
        <fieldset disabled={!puedeEditar || pendiente} className="flex flex-col gap-4 border-0 p-0">{contenido}</fieldset>
        {puedeEditar ? <button type="submit" disabled={pendiente} className={`${CLASE_ACCION_PRIMARIA} self-start`}>{pendiente ? "Guardando…" : "Guardar sección"}</button> : null}
      </form>
    );
  }

  const contacto: ClaveTexto[] = ["storeName", "branchName", "address", "phone", "email", "openingHours", "facebookUrl", "instagramUrl", "whatsappNumber", "chilavertBranchName", "chilavertAddress", "chilavertPhone", "chilavertOpeningHours", "chilavertWhatsappNumber", "murguiondoMapsUrl", "chilavertMapsUrl"];
  const mensajesKeys: ClaveTexto[] = ["whatsappGeneralTemplate", "pickupText", "whatsappProofTemplate", "whatsappShippingTemplate"];
  const transferencia: ClaveTexto[] = ["transferAlias", "transferCbu", "transferHolder", "transferBank", "transferInstructions"];
  const portada: ClaveTexto[] = ["heroTitle", "heroSubtitle", "heroButtonText", "heroButtonHref"];

  return (
    <div className="flex flex-col gap-5">
      {!puedeEditar ? <p className="text-sm text-muted-foreground">Podés consultar la configuración, pero no modificarla.</p> : null}
      {formulario("contacto", "Contacto y sucursal", <>
        {campo("storeName", "Nombre del comercio")}
        <h3 className="font-heading text-base font-bold">Sucursal central · Murguiondo</h3>
        {campo("branchName", "Nombre de la sucursal")}
        {campo("address", "Dirección", true)}
        <div className="grid gap-4 sm:grid-cols-2">{campo("phone", "Teléfono", false, "tel")}{campo("email", "Email", false, "email")}</div>
        {campo("openingHours", "Horarios de atención", true)}
        {campo("whatsappNumber", "WhatsApp con código de país, solo números", false, "tel")}
        {campo("murguiondoMapsUrl", "Enlace manual de Google Maps (opcional)")}
        <p className="text-sm text-muted-foreground">Pegá un enlace seguro de Google Maps. Si queda vacío, se generan las indicaciones desde la dirección.</p>
        <h3 className="mt-3 font-heading text-base font-bold">Sucursal informativa · Chilavert</h3>
        {campo("chilavertBranchName", "Nombre de la sucursal")}
        {campo("chilavertAddress", "Dirección", true)}
        <div className="grid gap-4 sm:grid-cols-2">{campo("chilavertPhone", "Teléfono", false, "tel")}{campo("chilavertWhatsappNumber", "WhatsApp con código de país, solo números", false, "tel")}</div>
        {campo("chilavertOpeningHours", "Horarios de atención", true)}
        {campo("chilavertMapsUrl", "Enlace manual de Google Maps (opcional)")}
        <p className="text-sm text-muted-foreground">Chilavert se publica solo cuando tiene nombre y dirección; no ofrece retiro de pedidos.</p>
        <div className="grid gap-4 sm:grid-cols-2">{campo("facebookUrl", "URL de Facebook")}{campo("instagramUrl", "URL de Instagram")}</div>
      </>, contacto)}

      {formulario("mensajes", "Mensajes y textos de WhatsApp", <>
        {campo("whatsappGeneralTemplate", "Mensaje general de WhatsApp", true)}<ValorPreview texto={plantilla(datos.whatsappGeneralTemplate)} />
        {campo("pickupText", "Texto para coordinar retiro", true)}<ValorPreview texto={plantilla(datos.pickupText)} />
        {campo("whatsappProofTemplate", "Mensaje para enviar comprobante ({pedido}, {total})", true)}<ValorPreview texto={plantilla(datos.whatsappProofTemplate)} />
        {campo("whatsappShippingTemplate", "Mensaje para coordinar envío ({pedido}, {total})", true)}<ValorPreview texto={plantilla(datos.whatsappShippingTemplate)} />
      </>, mensajesKeys)}

      {formulario("transferencia", "Datos para transferencia", <>
        <div className="grid gap-4 sm:grid-cols-2">{campo("transferAlias", "Alias")}{campo("transferCbu", "CBU", false, "tel")}</div>
        <div className="grid gap-4 sm:grid-cols-2">{campo("transferHolder", "Titular")}{campo("transferBank", "Banco")}</div>
        {campo("transferInstructions", "Instrucciones adicionales", true)}
      </>, transferencia)}

      {formulario("portada", "Portada de la tienda", <>
        {campo("heroTitle", "Título principal")}
        {campo("heroSubtitle", "Texto de apoyo", true)}
        <div className="grid gap-4 sm:grid-cols-2">{campo("heroButtonText", "Texto del botón")}{campo("heroButtonHref", "Ruta interna del botón")}</div>
        <div className="rounded-md border border-border bg-muted p-4"><p className="font-heading text-xl font-bold">{datos.heroTitle || datos.storeName}</p><p className="mt-1">{datos.heroSubtitle}</p>{datos.heroButtonText ? <span className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground">{datos.heroButtonText}</span> : null}</div>
      </>, portada)}

      {formulario("compra", "Disponibilidad de compra", <>
        <label htmlFor="purchase-enabled" className="flex min-h-11 items-center gap-3 font-semibold"><input id="purchase-enabled" type="checkbox" checked={datos.purchaseEnabled} onChange={(evento) => setDatos((actual) => ({ ...actual, purchaseEnabled: evento.target.checked }))} className="size-5" />Habilitar nuevas compras</label>
        <p className="text-sm text-muted-foreground">Al pausar, los carritos existentes se conservan y no se crean pedidos nuevos. La disponibilidad del WhatsApp también se comprueba.</p>
      </>, [])}
    </div>
  );
}

function copiarValorConfiguracion<K extends ClaveTexto>(destino: ConfiguracionAdmin, origen: ConfiguracionAdmin, clave: K): void {
  destino[clave] = origen[clave];
}
