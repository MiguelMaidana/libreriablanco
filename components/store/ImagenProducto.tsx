import Image from "next/image";
import { urlImagenProducto } from "@/utils/storage";

type Props = {
  imagePath: string | null;
  nombre: string;
  /** Emoji de la categoría para la imagen genérica. */
  icono: string | null;
  sizes?: string;
  priority?: boolean;
};

/** Con foto: `next/image` (sin optimizar, `alt` = nombre). Sin foto: imagen genérica (emoji de la categoría). */
export function ImagenProducto({ imagePath, nombre, icono, sizes = "(min-width: 1024px) 25vw, 50vw", priority = false }: Props) {
  const url = urlImagenProducto(imagePath);

  if (!url) {
    return (
      <div
        data-testid="imagen-generica"
        aria-hidden="true"
        className="flex aspect-square w-full items-center justify-center rounded-md bg-accent text-6xl"
      >
        {icono ?? "📦"}
      </div>
    );
  }

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-md bg-secondary">
      <Image src={url} alt={nombre} fill sizes={sizes} unoptimized priority={priority} className="object-cover" />
    </div>
  );
}
