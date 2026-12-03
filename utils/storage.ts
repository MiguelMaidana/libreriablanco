import { getSupabaseUrl } from "@/lib/supabase/env";

export const BUCKET_IMAGENES_PRODUCTO = "product-images";

/** URL pública de la imagen de un producto en el bucket `product-images`, o `null` si no tiene. */
export function urlImagenProducto(imagePath: string | null | undefined): string | null {
  if (typeof imagePath !== "string" || imagePath.trim().length === 0) return null;
  const base = getSupabaseUrl().replace(/\/+$/, "");
  const ruta = imagePath
    .split("/")
    .filter((segmento) => segmento.length > 0)
    .map(encodeURIComponent)
    .join("/");
  return `${base}/storage/v1/object/public/${BUCKET_IMAGENES_PRODUCTO}/${ruta}`;
}
