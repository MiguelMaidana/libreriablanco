import { FormularioQueja } from "@/components/store/FormularioQueja";
export const metadata = { title: "Libro de quejas on-line" };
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
