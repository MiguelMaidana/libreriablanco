import { IconoDiana } from "@/components/shared/Iconos";

/**
 * Marca de las pantallas de acceso (RF-40): diana, "Librería Blanco" una sola vez y el subtítulo de la pantalla como
 * encabezado principal. La diana es decorativa.
 */
export function MarcaAdmin({ subtitulo }: { subtitulo: string }) {
  return (
    <header className="flex flex-col items-center gap-2 text-center" data-testid="marca-admin">
      <IconoDiana className="h-12 w-12 text-primary" />
      <p className="font-heading text-sm font-bold uppercase tracking-wide text-primary">Librería Blanco</p>
      <h1 className="font-heading text-2xl font-bold">{subtitulo}</h1>
    </header>
  );
}
