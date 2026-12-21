import Link from "next/link";
import { plazoRevocacion } from "@/lib/content/legales";
import type { Metadata, ResolvingMetadata } from "next";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";
import { FormularioArrepentimiento } from "@/components/store/FormularioArrepentimiento";
import { obtenerConfiguracionCompra } from "@/services/configuracion-compra";
import { imagenOpenGraphPadre, metadataPagina } from "@/lib/seo/metadatos";

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const config = await obtenerConfiguracionCompra();
  return metadataPagina({ entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL }, ruta: "/arrepentimiento", titulo: "Botón de arrepentimiento", descripcion: "Solicitá la revocación de tu compra y recibí un código de constancia.", imagenGenerica: await imagenOpenGraphPadre(parent), noindex: !config.ok });
}

export default async function ArrepentimientoPage() {
  const config = await obtenerConfiguracionCompra();
  if (!config.ok) return <DatosNoDisponibles href="/arrepentimiento" />;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Botón de arrepentimiento</h1>
      <p className="mt-3 text-muted-foreground">
        Si compraste en nuestra tienda y querés revocar tu compra, completá este formulario con el número de pedido y el
        email que usaste. Guardá tu código de constancia. También te lo enviamos por correo dentro de las 24 horas.
      </p>
      <p className="mt-3">{plazoRevocacion}</p>
      <p className="mt-3">Usamos tus datos para gestionar la solicitud. <Link className="underline" href="/privacidad">Política de privacidad</Link>
      </p>
      <div className="mt-6">
        <FormularioArrepentimiento />
      </div>
    </div>
  );
}
