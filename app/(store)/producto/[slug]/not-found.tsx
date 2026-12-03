import Link from "next/link";

export default function ProductoNoEncontrado() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="font-heading text-3xl font-bold">Producto no encontrado</h1>
      <p className="text-muted-foreground">El producto que buscás no existe o ya no está disponible en la tienda.</p>
      <Link href="/tienda" className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90">
        Ir a la tienda
      </Link>
    </section>
  );
}
