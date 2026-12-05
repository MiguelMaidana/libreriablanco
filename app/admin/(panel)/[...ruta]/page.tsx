import { MensajePagina } from "@/components/admin/SinPermiso";
import { exigirAdmin } from "@/lib/auth/sesion";
import { MENSAJE_SECCION_INEXISTENTE } from "@/lib/content/admin";

/** Cualquier `/admin/<ruta inexistente>` se muestra dentro del armazón (y no con el 404 global de la tienda). */
export default async function PaginaSeccionInexistente() {
  await exigirAdmin();
  return <MensajePagina titulo={MENSAJE_SECCION_INEXISTENTE} detalle="Puede que el enlace esté mal escrito o que ya no exista." />;
}
