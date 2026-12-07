import Link from "next/link";
import { CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { MENSAJE_SIN_SECCIONES } from "@/lib/content/admin";
import type { SeccionPanel } from "@/lib/content/admin";

type Props = {
  nombre: string;
  rolNombre: string;
  esSuperadmin: boolean;
  secciones: readonly SeccionPanel[];
  /** Cifra de cada sección visible (cantidad activa); `null` si no se pudo leer. Solo trae las de módulos visibles. */
  cifras: Readonly<Record<string, number | null>>;
  /** Muestra "+ Agregar producto" (Productos y Precios -> Crear). */
  puedeAgregarProducto: boolean;
};

const UNIDAD: Record<string, [singular: string, plural: string]> = {
  productos: ["producto", "productos"],
  categorias: ["categoría", "categorías"],
  usuarios: ["usuario activo", "usuarios activos"],
  roles: ["rol activo", "roles activos"],
};

function textoCifra(clave: string, cifra: number | null | undefined): string | null {
  if (cifra === null || cifra === undefined) return null;
  const [singular, plural] = UNIDAD[clave] ?? ["", ""];
  return `${cifra} ${cifra === 1 ? singular : plural}`.trim();
}

/** Inicio del panel (RF-43): rol, "Acceso total" si corresponde, accesos con cifras y "+ Agregar producto". */
export function ResumenInicio({ nombre, rolNombre, esSuperadmin, secciones, cifras, puedeAgregarProducto }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-bold">Hola, {nombre}</h1>
        <p className="text-muted-foreground" data-testid="rol-actual">
          Rol: <span className="font-semibold text-foreground">{rolNombre}</span>
          {esSuperadmin ? (
            <>
              {" · "}
              <span className="font-semibold text-foreground">Acceso total</span>
            </>
          ) : null}
        </p>
      </div>

      {puedeAgregarProducto ? (
        <Link href="/admin/productos/nuevo" className={`${CLASE_ACCION_PRIMARIA} self-start`}>
          + Agregar producto
        </Link>
      ) : null}

      {secciones.length === 0 ? (
        <p className="text-muted-foreground">{MENSAJE_SIN_SECCIONES}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {secciones.map((seccion) => {
            const cifra = textoCifra(seccion.clave, cifras[seccion.clave]);
            return (
              <li key={seccion.clave}>
                <Link
                  href={seccion.href}
                  className="flex h-full flex-col gap-1 rounded-lg border border-border bg-card p-5 shadow-card hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="font-heading text-lg font-bold">{seccion.etiqueta}</span>
                  {cifra ? (
                    <span className="font-semibold" data-testid={`cifra-${seccion.clave}`}>
                      {cifra}
                    </span>
                  ) : null}
                  <span className="text-muted-foreground">{seccion.descripcion}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
