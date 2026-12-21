import Link from "next/link";
import { identidadPublica } from "@/services/legales-datos";
import { obtenerConfiguracion } from "@/services/configuracion";
import { plazoRevocacion } from "@/lib/content/legales";
import type { Metadata, ResolvingMetadata } from "next";
import { imagenOpenGraphPadre, metadataPagina } from "@/lib/seo/metadatos";

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> { return metadataPagina({ entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL }, ruta: "/terminos-y-condiciones", titulo: "Términos y condiciones", descripcion: "Condiciones para comprar y utilizar los servicios de Librería Blanco." , imagenGenerica: await imagenOpenGraphPadre(parent) }); }
export default async function Terminos() {
  const [legal, config] = await Promise.all([identidadPublica(), obtenerConfiguracion()]);
  return (
    <article className="mx-auto max-w-3xl space-y-4 px-5 py-10 leading-relaxed [&_a]:underline [&_h2]:pt-3 [&_h2]:text-xl [&_h2]:font-bold">
      <h1 className="font-heading text-3xl font-bold">Términos y condiciones</h1>
      {legal && (
        <p>
          {legal.business_name} · CUIT {legal.tax_id} · {legal.address}
        </p>
      )}
      <p>
        Podés guardar estas condiciones con la opción Imprimir de tu navegador y elegir Guardar como
        PDF.
      </p>
      <h2>Cómo comprar</h2>
      <p>
        Podés comprar sin registrarte. Revisá los artículos, las cantidades, los datos de
        facturación y el total antes de confirmar. Podés corregir tu carrito. Verificamos los
        precios y la disponibilidad al procesar el pedido y te informamos si hubo cambios. Guardá el
        número que aparece en la confirmación.
      </p>
      <h2>Precios y pago</h2>
      <p>
        Los precios finales están en pesos argentinos e incluyen los impuestos aplicables. El precio
        sin impuestos es informativo. Las ofertas se aplican mientras estén vigentes y haya
        disponibilidad. Para libros respetamos el precio de venta al público fijado por el editor o
        importador y las excepciones de la Ley 25.542.
      </p>
      <p>
        Elegí entre los medios habilitados. Para transferencias, seguí los datos del pedido y enviá
        el comprobante por WhatsApp. Con Mercado Pago completás el pago en su plataforma. La
        recepción del pedido no implica acreditación del pago. Emitimos factura A o B según
        corresponda.
      </p>
      <h2>Retiro y atención</h2>
      <p>
        Coordiná el retiro por WhatsApp una vez confirmado el pago. Si consultás por un envío,
        acordá previamente disponibilidad, costo y plazo con el comercio.
      </p>
      {config.ok && (
        <p>
          {[config.data.address, config.data.opening_hours, config.data.phone, config.data.email]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <h2>Arrepentimiento y devoluciones</h2>
      <p>
        {plazoRevocacion} Usá el <Link href="/arrepentimiento">BOTÓN DE ARREPENTIMIENTO</Link> y
        conservá tu código. Coordinaremos la devolución y el reintegro de lo pagado. Los gastos de
        devolución por arrepentimiento están a cargo del vendedor.
      </p>
      <h2>Garantía y reclamos</h2>
      <p>
        Para bienes muebles no consumibles, la garantía legal desde la entrega es de seis meses para
        productos nuevos y tres para usados, sin perjuicio de plazos mayores. Ante defectos o
        diferencias con lo ofrecido, <Link href="/contacto">contactanos</Link> o usá el{" "}
        <Link href="/libro-de-quejas">libro de quejas on-line</Link>. También podés utilizar los
        canales oficiales del pie de página.
      </p>
    </article>
  );
}
