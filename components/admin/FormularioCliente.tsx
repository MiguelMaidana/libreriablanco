"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { guardarClienteAction } from "@/app/admin/(panel)/clientes/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { useAdvertirSalida } from "@/components/admin/useAdvertirSalida";
import { CampoFormulario, CampoSelect } from "@/components/shared/CampoFormulario";
import { CONDICIONES_FISCALES, ETIQUETAS_CONDICION_FISCAL, ETIQUETAS_TIPO_DOCUMENTO, TIPOS_DOCUMENTO } from "@/lib/content/compra";
import type { DatosFiscalesClienteAdmin } from "@/types/admin-pedidos";

type Props = { cliente: { id: string; nombre: string; apellido: string; email: string; telefono: string; version: number } & DatosFiscalesClienteAdmin; puedeEditar: boolean };

export function FormularioCliente({ cliente, puedeEditar }: Props) {
  const router = useRouter();
  const [nombre, setNombre] = useState(cliente.nombre);
  const [apellido, setApellido] = useState(cliente.apellido);
  const [telefono, setTelefono] = useState(cliente.telefono);
  const [documentType, setDocumentType] = useState(cliente.documentType ?? "");
  const [documentNumber, setDocumentNumber] = useState(cliente.documentNumber ?? "");
  const [taxCondition, setTaxCondition] = useState(cliente.taxCondition ?? "");
  const [businessName, setBusinessName] = useState(cliente.businessName ?? "");
  const [version, setVersion] = useState(cliente.version);
  const [guardados, setGuardados] = useState({ nombre: cliente.nombre, apellido: cliente.apellido, telefono: cliente.telefono, documentType: cliente.documentType ?? "", documentNumber: cliente.documentNumber ?? "", taxCondition: cliente.taxCondition ?? "", businessName: cliente.businessName ?? "" });
  const [pendiente, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);
  useAdvertirSalida(puedeEditar && (nombre !== guardados.nombre || apellido !== guardados.apellido || telefono !== guardados.telefono || documentType !== guardados.documentType || documentNumber !== guardados.documentNumber || taxCondition !== guardados.taxCondition || businessName !== guardados.businessName));

  function guardar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensaje(null);
    iniciar(async () => {
      const resultado = await guardarClienteAction({ clienteId: cliente.id, version, nombre, apellido, telefono, documentType, documentNumber, taxCondition, businessName });
      if (!resultado.ok) {
        setMensaje({ tipo: "error", texto: resultado.mensaje });
        return;
      }
      if (!("version" in resultado) || typeof resultado.version !== "number") {
        setMensaje({ tipo: "error", texto: "No pudimos confirmar la versión guardada. Actualizá la página antes de volver a guardar." });
        return;
      }
      setVersion(resultado.version);
      setGuardados({ nombre, apellido, telefono, documentType, documentNumber, taxCondition, businessName });
      setMensaje({ tipo: "exito", texto: resultado.mensaje ?? "Los datos del cliente quedaron guardados." });
      router.refresh();
    });
  }

  return (
    <form onSubmit={guardar} className="flex w-full min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card md:p-5" aria-label="Datos del cliente">
      <h2 className="font-heading text-lg font-bold">Datos del cliente</h2>
      {mensaje ? <AvisoAdmin tipo={mensaje.tipo}>{mensaje.texto}</AvisoAdmin> : null}
      <p className="text-sm text-muted-foreground">El email se conserva como identificador de contacto y no se puede editar.</p>
      <label htmlFor="email-cliente" className="flex flex-col gap-1 text-sm font-semibold">Email<input id="email-cliente" type="email" value={cliente.email} readOnly className="min-h-11 rounded-md border border-input bg-muted px-3 text-base" /></label>
      <fieldset disabled={!puedeEditar || pendiente} className="contents">
        <CampoFormulario id="nombre-cliente" etiqueta="Nombre" valor={nombre} onCambiar={setNombre} />
        <CampoFormulario id="apellido-cliente" etiqueta="Apellido" valor={apellido} onCambiar={setApellido} />
        <CampoFormulario id="telefono-cliente" etiqueta="Teléfono" tipo="tel" inputMode="tel" valor={telefono} onCambiar={setTelefono} />
        {puedeEditar ? <>
          <h3 className="font-semibold">Datos fiscales (opcionales)</h3>
          <CampoSelect id="documento-tipo-cliente" etiqueta="Tipo de documento" valor={documentType} onCambiar={setDocumentType} opcional opciones={[{ valor: "", texto: "Sin informar" }, ...TIPOS_DOCUMENTO.map((valor) => ({ valor, texto: ETIQUETAS_TIPO_DOCUMENTO[valor] }))]} />
          <CampoFormulario id="documento-numero-cliente" etiqueta="Número de documento" valor={documentNumber} onCambiar={setDocumentNumber} opcional />
          <CampoSelect id="condicion-fiscal-cliente" etiqueta="Condición frente al IVA" valor={taxCondition} onCambiar={setTaxCondition} opcional opciones={[{ valor: "", texto: "Sin informar" }, ...CONDICIONES_FISCALES.map((valor) => ({ valor, texto: ETIQUETAS_CONDICION_FISCAL[valor] }))]} />
          <CampoFormulario id="razon-social-cliente" etiqueta="Razón social" valor={businessName} onCambiar={setBusinessName} opcional />
        </> : null}
      </fieldset>
      {!puedeEditar ? <p className="text-sm text-muted-foreground">Podés consultar estos datos, pero no modificarlos.</p> : <button type="submit" disabled={pendiente} className={`${CLASE_ACCION_PRIMARIA} self-start`}>{pendiente ? "Guardando…" : "Guardar datos"}</button>}
    </form>
  );
}
