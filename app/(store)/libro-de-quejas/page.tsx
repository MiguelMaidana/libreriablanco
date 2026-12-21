import { FormularioQueja } from "@/components/store/FormularioQueja";
import type { Metadata, ResolvingMetadata } from "next";
import { imagenOpenGraphPadre, metadataPagina } from "@/lib/seo/metadatos";
export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> { return metadataPagina({ entorno: { vercelEnv: process.env.VERCEL_ENV, siteUrl: process.env.SITE_URL }, ruta: "/libro-de-quejas", titulo: "Libro de quejas on-line", descripcion: "Canal de atención para consultas, reclamos y quejas de Librería Blanco." , imagenGenerica: await imagenOpenGraphPadre(parent) }); }
export default function Libro() {
  return (
    <section className="mx-auto max-w-xl space-y-4 px-4 py-8">
      <h1 className="font-heading text-3xl font-bold">Libro de quejas on-line</h1>
      <p>
        Registrá una queja, reclamo, sugerencia o agradecimiento. Podés incluir una solución
        propuesta. No necesitás haber comprado.
      </p>
      <FormularioQueja />
    </section>
  );
}
