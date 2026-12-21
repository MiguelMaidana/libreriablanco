import Link from "next/link";
import { leyendaAAIP } from "@/lib/content/legales";
import { identidadPublica } from "@/services/legales-datos";
import { obtenerConfiguracion } from "@/services/configuracion";
import type { Metadata, ResolvingMetadata } from "next";
import { imagenOpenGraphPadre, metadataPagina } from "@/lib/seo/metadatos";

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> { return metadataPagina({ entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL }, ruta: "/privacidad", titulo: "Política de privacidad", descripcion: "Cómo Librería Blanco protege y utiliza los datos personales de sus clientes." , imagenGenerica: await imagenOpenGraphPadre(parent) }); }
export default async function Privacidad() {
  const [legal, config] = await Promise.all([identidadPublica(), obtenerConfiguracion()]);
  return (
    <article className="mx-auto max-w-3xl space-y-4 px-5 py-10 leading-relaxed [&_h2]:pt-3 [&_h2]:text-xl [&_h2]:font-bold">
      <h1 className="font-heading text-3xl font-bold">Política de privacidad</h1>
      <h2>Responsable y finalidad</h2>
      {legal && (
        <p>
          {legal.business_name} · CUIT {legal.tax_id} · {legal.address}
        </p>
      )}
      <p>
        Guardamos en nuestras bases nombre, apellido, correo, teléfono, artículos y datos de la
        operación para gestionar pedidos, pagos, avisos y retiro. Para facturar tratamos los datos
        fiscales necesarios, como documento, CUIT, razón social y condición fiscal. Para atender
        revocaciones usamos número de pedido y correo. En el libro de quejas registramos también el
        número de documento y el texto de la presentación.
      </p>
      <p>
        Los campos indicados como opcionales pueden quedar vacíos. Sin los datos requeridos o con
        datos incorrectos podríamos no procesar la compra, emitir la factura o responderte.
        Conservamos los registros durante el tiempo necesario para esas finalidades y las
        obligaciones fiscales y de atención de reclamos.
      </p>
      <h2>Destinatarios y alojamiento</h2>
      <p>
        Intervienen el personal autorizado, Supabase para almacenamiento, Vercel para alojamiento y
        Resend para correos. Estos proveedores pueden tratar datos fuera de Argentina, en países con
        reglas de protección diferentes. Si elegís Mercado Pago, esa plataforma procesa el pago bajo
        sus propias condiciones. No recibimos los datos de tu tarjeta. Comunicamos a ARCA los datos
        necesarios para facturar. Si usás WhatsApp, el intercambio pasa por ese servicio.
      </p>
      <p>
        Al cargar el mapa embebido en la página de Contacto, Google Maps recibe datos de conexión del visitante.
      </p>
      <h2>Almacenamiento en tu dispositivo</h2>
      <p>
        El carrito se conserva en el almacenamiento local del navegador. Borrar los datos del sitio
        elimina esa selección. El panel administrativo usa cookies técnicas de sesión.
      </p>
      <h2>Tus derechos</h2>
      <p>
        Podés solicitar acceso, actualización, rectificación o supresión acreditando tu identidad a
        través de{" "}
        {config.ok && config.data.email ? (
          config.data.email
        ) : (
          <Link className="underline" href="/contacto">
            nuestro canal de contacto
          </Link>
        )}
        . El acceso es gratuito cada seis meses o antes si acreditás interés legítimo. El plazo de
        respuesta para acceso es de 10 días corridos y para rectificación, actualización o supresión
        es de 5 días hábiles, según corresponda.
      </p>
      <p>{leyendaAAIP}</p>
    </article>
  );
}
