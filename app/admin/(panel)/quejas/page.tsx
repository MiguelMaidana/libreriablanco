import Link from "next/link";
import { exigirPermiso } from "@/lib/auth/sesion";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { ListaQuejas } from "@/components/admin/ListaQuejas";
import { bandeja, calendario } from "@/services/legales-datos";
import { vencimiento } from "@/utils/dias-habiles";

export default async function Quejas({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const ctx = await exigirPermiso("COMPLAINTS", "VIEW");
  if (!ctx) return <SinPermiso />;
  const n = Number((await searchParams).pagina);
  const pagina = Number.isSafeInteger(n) && n > 0 && n < 1000000 ? n : 1;
  const result = await Promise.all([bandeja(pagina), calendario()]).catch(() => null);
  if (!result) return <p role="alert">No pudimos consultar el libro. Volvé a intentar.</p>;
  const [{ items, total }, cal] = result;
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Libro de quejas</h1>
      <p>
        Respondé desde el correo del comercio dentro de los 15 días hábiles. Luego registrá la
        respuesta acá.
      </p>
      <ListaQuejas
        items={items.map((q) => ({
          ...q,
          plazo: q.deadline
            ? { fecha: q.deadline, provisional: q.deadline_provisional }
            : vencimiento(q.created_at, cal),
        }))}
        editar={ctx.permisos.has("COMPLAINTS:EDIT")}
      />
      <nav className="flex gap-6 underline">
        {pagina > 1 && <Link href={"/admin/quejas?pagina=" + (pagina - 1)}>Anterior</Link>}
        {total > pagina * 20 && (
          <Link href={"/admin/quejas?pagina=" + (pagina + 1)}>Siguiente</Link>
        )}
      </nav>
    </section>
  );
}
