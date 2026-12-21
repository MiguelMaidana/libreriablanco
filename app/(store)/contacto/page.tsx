import type { Metadata, ResolvingMetadata } from "next";
import { imagenOpenGraphPadre, metadataPagina } from "@/lib/seo/metadatos";
import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { identidadPublica } from "@/services/legales-datos";
import { obtenerConfiguracion } from "@/services/configuracion";
import { hrefTelefono } from "@/utils/enlaces-seguros";
import { urlComoLlegarMaps, urlMapaEmbebido } from "@/utils/maps";
import { armarUrlWhatsApp, esNumeroWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const config = await obtenerConfiguracion();
  return metadataPagina({
    entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL },
    ruta: "/contacto",
    titulo: "Contacto",
    descripcion: "Dirección, teléfonos, horarios y WhatsApp de las sucursales de Librería Blanco en Villa Lugano.",
    imagenGenerica: await imagenOpenGraphPadre(parent),
    noindex: !config.ok,
  });
}

const EMAIL_VALIDO = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

type DatosSucursal = {
  id: string;
  nombre: string;
  /** Marca visible de la sucursal central; las demás no la llevan. */
  marca?: string;
  direccion: string | null;
  telefono: string | null;
  horarios: string | null;
  whatsappUrl: string | null;
  whatsappTexto: string | null;
  urlMapa: string | null;
  urlComoLlegar: string | null;
};

const textoLimpio = (valor: string | null | undefined): string | null => {
  const limpio = valor?.trim();
  return limpio ? limpio : null;
};

/** Bloque semántico de una sucursal: datos opcionales (sin renglones vacíos), mapa embebido y «Cómo llegar». */
function BloqueSucursal({ sucursal }: { sucursal: DatosSucursal }) {
  const { id, nombre, marca, direccion, telefono, horarios, whatsappUrl, whatsappTexto, urlMapa, urlComoLlegar } = sucursal;
  const hrefTel = hrefTelefono(telefono);
  const filas: Array<{ titulo: string; contenido: React.ReactNode }> = [];
  if (direccion) filas.push({ titulo: "Dirección", contenido: direccion });
  if (telefono) {
    filas.push({
      titulo: "Teléfono",
      contenido: hrefTel ? (
        <a href={hrefTel} className="text-primary hover:underline">
          {telefono}
        </a>
      ) : (
        telefono
      ),
    });
  }
  if (horarios) filas.push({ titulo: "Horarios", contenido: horarios });
  if (whatsappUrl && whatsappTexto) {
    filas.push({
      titulo: "WhatsApp",
      contenido: (
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
          {whatsappTexto}
        </a>
      ),
    });
  }

  return (
    <section aria-labelledby={id} data-sucursal={id} className="mt-6 rounded-lg border border-border bg-card p-6 shadow-card">
      <h2 id={id} className="font-heading text-xl font-bold">
        {nombre}
      </h2>
      {marca ? <p className="text-sm font-semibold text-primary">{marca}</p> : null}

      {filas.length > 0 ? (
        <dl className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
          {filas.map((fila) => (
            <div key={fila.titulo} className="contents">
              <dt className="font-semibold">{fila.titulo}</dt>
              <dd className="text-muted-foreground [overflow-wrap:anywhere]">{fila.contenido}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {urlMapa ? (
        <iframe
          title={`Mapa de ${nombre}`}
          src={urlMapa}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
          className="mt-4 h-64 w-full rounded-md border border-border"
        />
      ) : null}
      {urlComoLlegar ? (
        <p className="mt-4">
          <a
            href={urlComoLlegar}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block py-1.5 font-semibold text-primary hover:underline"
          >
            Cómo llegar<span className="sr-only"> a {nombre} (se abre en una pestaña nueva)</span>
          </a>
        </p>
      ) : null}
    </section>
  );
}

export default async function ContactoPage() {
  const legal=await identidadPublica();
  const config = await obtenerConfiguracion();
  if (!config.ok) return <DatosNoDisponibles href="/contacto" />;

  const { phone, email, opening_hours: horarios } = config.data;
  const direccion = textoLimpio(config.data.address);
  const numeroWhatsApp = esNumeroWhatsApp(config.data.whatsapp_number) ? config.data.whatsapp_number : null;
  const mensaje = mensajeConsultaGeneral(config.data.whatsapp_general_template);
  const urlWhatsApp = armarUrlWhatsApp(numeroWhatsApp, mensaje);
  const emailSeguro = email && EMAIL_VALIDO.test(email) ? email : null;

  const murguiondo: DatosSucursal = {
    id: "sucursal-murguiondo",
    nombre: textoLimpio(config.data.branch_name) ?? "Murguiondo",
    marca: "sucursal central · retiro de pedidos online",
    direccion,
    telefono: phone,
    horarios,
    whatsappUrl: urlWhatsApp,
    whatsappTexto: numeroWhatsApp ? `+${numeroWhatsApp}` : null,
    urlMapa: urlMapaEmbebido(direccion),
    urlComoLlegar: urlComoLlegarMaps(direccion, config.data.murguiondo_maps_url),
  };

  // Chilavert se publica solo con nombre y dirección; teléfono, horarios y WhatsApp son opcionales.
  const nombreChilavert = textoLimpio(config.data.chilavert_branch_name);
  const direccionChilavert = textoLimpio(config.data.chilavert_address);
  const numeroChilavert = esNumeroWhatsApp(config.data.chilavert_whatsapp_number) ? config.data.chilavert_whatsapp_number : null;
  const chilavert: DatosSucursal | null =
    nombreChilavert && direccionChilavert
      ? {
          id: "sucursal-chilavert",
          nombre: nombreChilavert,
          direccion: direccionChilavert,
          telefono: textoLimpio(config.data.chilavert_phone),
          horarios: textoLimpio(config.data.chilavert_opening_hours),
          whatsappUrl: armarUrlWhatsApp(numeroChilavert, mensaje),
          whatsappTexto: numeroChilavert ? `+${numeroChilavert}` : null,
          urlMapa: urlMapaEmbebido(direccionChilavert),
          urlComoLlegar: urlComoLlegarMaps(direccionChilavert, config.data.chilavert_maps_url),
        }
      : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Contacto</h1>
      {legal && <p className="my-3 font-semibold">Área responsable de atención al consumidor · {legal.area}</p>}

      <BloqueSucursal sucursal={murguiondo} />
      {chilavert ? <BloqueSucursal sucursal={chilavert} /> : null}

      {emailSeguro ? (
        <p className="mt-6">
          <span className="font-semibold">Email · </span>
          <a href={`mailto:${emailSeguro}`} className="text-primary hover:underline">
            {emailSeguro}
          </a>
        </p>
      ) : null}

      {urlWhatsApp ? (
        <div className="mt-6">
          <BotonWhatsApp url={urlWhatsApp}>Escribinos por WhatsApp</BotonWhatsApp>
        </div>
      ) : null}
    </div>
  );
}
