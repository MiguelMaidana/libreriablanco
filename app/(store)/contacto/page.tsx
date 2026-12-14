import type { Metadata } from "next";
import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { identidadPublica } from "@/services/legales-datos";
import { obtenerConfiguracion } from "@/services/configuracion";
import { hrefTelefono } from "@/utils/enlaces-seguros";
import { armarUrlWhatsApp, esNumeroWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

export const metadata: Metadata = {
  title: "Contacto",
  description: "Dirección, teléfono, horarios y WhatsApp de Librería Blanco.",
};

const EMAIL_VALIDO = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export default async function ContactoPage() {
  const legal=await identidadPublica();
  const config = await obtenerConfiguracion();
  if (!config.ok) return <DatosNoDisponibles href="/contacto" />;

  const { address, phone, email, opening_hours: horarios } = config.data;
  const hrefTel = hrefTelefono(phone);
  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;
  const urlWhatsApp = armarUrlWhatsApp(numeroWhatsApp, mensajeConsultaGeneral(config.data.whatsapp_general_template));
  const emailSeguro = email && EMAIL_VALIDO.test(email) ? email : null;

  const filas: Array<{ titulo: string; contenido: React.ReactNode }> = [];
  if (address) filas.push({ titulo: "Dirección", contenido: address });
  if (phone) {
    filas.push({
      titulo: "Teléfono",
      contenido: hrefTel ? (
        <a href={hrefTel} className="text-primary hover:underline">
          {phone}
        </a>
      ) : (
        phone
      ),
    });
  }
  if (horarios) filas.push({ titulo: "Horarios", contenido: horarios });
  if (emailSeguro) {
    filas.push({
      titulo: "Email",
      contenido: (
        <a href={`mailto:${emailSeguro}`} className="text-primary hover:underline">
          {emailSeguro}
        </a>
      ),
    });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Contacto</h1>
      {legal && <p className="my-3 font-semibold">Área responsable de atención al consumidor · {legal.area}</p>}

      {filas.length > 0 ? (
        <dl className="mt-6 grid gap-4 rounded-lg border border-border bg-card p-6 shadow-card sm:grid-cols-[auto_1fr]">
          {filas.map((fila) => (
            <div key={fila.titulo} className="contents">
              <dt className="font-semibold">{fila.titulo}</dt>
              <dd className="text-muted-foreground">{fila.contenido}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {urlWhatsApp ? (
        <div className="mt-6">
          <BotonWhatsApp url={urlWhatsApp}>Escribinos por WhatsApp</BotonWhatsApp>
        </div>
      ) : null}
    </div>
  );
}
