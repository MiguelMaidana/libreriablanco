import Link from "next/link";
import { CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { MENSAJE_SIN_SECCIONES } from "@/lib/content/admin";
import type { SeccionPanel } from "@/lib/content/admin";
import type { MetricaPedidos, PeriodoPedidos } from "@/types/admin-pedidos";
import { formatearPrecio } from "@/utils/formato";

type Props = {
  nombre: string;
  rolNombre: string;
  esSuperadmin: boolean;
  secciones: readonly SeccionPanel[];
  /** Cifra de cada sección visible (cantidad activa); `null` si no se pudo leer. Solo trae las de módulos visibles. */
  cifras: Readonly<Record<string, number | null>>;
  /** Muestra "+ Agregar producto" (Productos y Precios -> Crear). */
  puedeAgregarProducto: boolean;
  metricas?: MetricaPedidos | null;
  periodo?: PeriodoPedidos;
  metricasDisponibles?: boolean;
  /** Solo con PRICES:VIEW se muestra la ganancia (depende de costos). */
  metricasConCosto?: boolean;
  pedidosNuevos?: number | null;
  pedidosConfirmados?: number | null;
  pedidosSinFechaExcluidos?: number | null;
  catalogo?: { publicados: number | null; noDisponibles: number | null } | null;
};

const UNIDAD: Record<string, [singular: string, plural: string]> = {
  pedidos: ["pedido", "pedidos"],
  arrepentimientos: ["solicitud pendiente", "solicitudes pendientes"],
  clientes: ["cliente", "clientes"],
  facturas: ["factura", "facturas"],
  productos: ["producto", "productos"],
  categorias: ["categoría", "categorías"],
  usuarios: ["usuario activo", "usuarios activos"],
  roles: ["rol activo", "roles activos"],
};

const PERIODOS: { clave: PeriodoPedidos; titulo: string }[] = [
  { clave: "hoy", titulo: "Hoy" },
  { clave: "semana", titulo: "Esta semana" },
  { clave: "mes", titulo: "Este mes" },
  { clave: "historico", titulo: "Histórico" },
];

function textoCifra(clave: string, cifra: number | null | undefined): string | null {
  if (cifra === null || cifra === undefined) return null;
  const [singular, plural] = UNIDAD[clave] ?? ["", ""];
  return `${cifra} ${cifra === 1 ? singular : plural}`.trim();
}

/** Inicio del panel (RF-43): rol, "Acceso total" si corresponde, accesos con cifras y "+ Agregar producto". */
export function ResumenInicio({ nombre, rolNombre, esSuperadmin, secciones, cifras, puedeAgregarProducto, metricas, periodo = "hoy", metricasDisponibles = true, metricasConCosto = false, pedidosNuevos = null, pedidosConfirmados = null, pedidosSinFechaExcluidos = null, catalogo }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <section className="flex min-w-0 flex-col gap-6">
          <div className="flex min-w-0 flex-col gap-1">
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
            <ul className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {secciones.map((seccion) => {
                const cifra = textoCifra(seccion.clave, cifras[seccion.clave]);
                return (
                  <li key={seccion.clave} className="min-w-0">
                    <Link
                      href={seccion.href}
                      className="flex h-full min-w-0 flex-col gap-1 break-words rounded-lg border border-border bg-card p-5 shadow-card hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="font-heading text-lg font-bold">{seccion.etiqueta}</span>
                      {seccion.clave === "pedidos" ? (
                        <span className="flex flex-col font-semibold" data-testid="cifra-pedidos">
                          <span>Nuevos: {pedidosNuevos === null ? "No disponible" : pedidosNuevos}</span>
                          <span>Confirmados: {pedidosConfirmados === null ? "No disponible" : pedidosConfirmados}</span>
                        </span>
                      ) : cifra ? (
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
        </section>

        <aside aria-label="Resumen operativo" className="flex min-w-0 flex-col gap-6">
          {catalogo ? <section aria-labelledby="titulo-catalogo-inicio" className="min-w-0 rounded-lg border border-border bg-card p-5"><h2 id="titulo-catalogo-inicio" className="font-heading text-xl font-bold">Catálogo visible</h2><dl className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><div className="min-w-0 rounded-md bg-muted p-3"><dt className="text-sm text-muted-foreground">Productos publicados</dt><dd className="text-xl font-bold">{catalogo.publicados === null ? "No disponible" : catalogo.publicados}</dd></div><div className="min-w-0 rounded-md bg-muted p-3"><dt className="text-sm text-muted-foreground">Publicados no disponibles</dt><dd className="text-xl font-bold">{catalogo.noDisponibles === null ? "No disponible" : catalogo.noDisponibles}</dd><dd className="mt-1 text-xs text-muted-foreground">Productos visibles en catálogo cuya disponibilidad efectiva está apagada.</dd></div></dl></section> : null}

          {secciones.some((seccion) => seccion.clave === "pedidos") ? (
            <section aria-labelledby="titulo-metricas" className="min-w-0 rounded-lg border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="titulo-metricas" className="font-heading text-xl font-bold">Indicadores de pedidos</h2>
            <nav aria-label="Período de indicadores" className="flex flex-wrap gap-2">
              {PERIODOS.map((item) => <Link key={item.clave} href={`/admin?periodo=${item.clave}`} aria-current={periodo === item.clave ? "page" : undefined} className={`rounded-md border px-3 py-2 text-sm font-semibold ${periodo === item.clave ? "bg-primary text-primary-foreground" : "bg-background"}`}>{item.titulo}</Link>)}
            </nav>
          </div>
          {!metricasDisponibles ? <p role="status" className="mt-4 text-muted-foreground">No pudimos leer los indicadores en este momento.</p> : metricas ? (
            <>
              <dl className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                <div className="rounded-md bg-muted p-3"><dt className="text-sm text-muted-foreground">Pedidos confirmados</dt><dd className="text-xl font-bold">{metricas.ventas}</dd></div>
                <div className="rounded-md bg-muted p-3"><dt className="text-sm text-muted-foreground">Importe vendido</dt><dd className="text-xl font-bold">{formatearPrecio(metricas.importe)}</dd></div>
                <div className="rounded-md bg-muted p-3"><dt className="text-sm text-muted-foreground">Unidades</dt><dd className="text-xl font-bold">{metricas.unidades}</dd></div>
                {metricasConCosto && metricas.coberturaCostos !== "sin-ventas" ? <div className="rounded-md bg-muted p-3"><dt className="text-sm text-muted-foreground">{metricas.coberturaCostos === "completa" ? "Ganancia estimada" : metricas.coberturaCostos === "parcial" ? "Ganancia parcial" : "Ganancia"}</dt><dd className="text-xl font-bold">{metricas.ganancia === null ? "No calculable" : formatearPrecio(metricas.ganancia)}</dd></div> : null}
              </dl>
              {metricas.coberturaCostos === "parcial" ? <p className="mt-3 text-sm text-muted-foreground">Cobertura de costos parcial: {metricas.lineasConCosto} líneas con costo; {metricas.lineasSinCosto} líneas sin costo, por {formatearPrecio(metricas.importeSinCosto)}.</p> : metricas.coberturaCostos === "completa" ? <p className="mt-3 text-sm text-muted-foreground">Cobertura completa de costos: {metricas.lineasConCosto} líneas con costo.</p> : metricas.coberturaCostos === "no-calculable" ? <p className="mt-3 text-sm text-muted-foreground">No hay costos históricos conocidos para calcular la ganancia.</p> : null}
              {metricas.ranking.length ? <div className="mt-5 min-w-0"><h3 className="font-semibold">Productos más vendidos</h3><ol className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{metricas.ranking.map((item) => <li key={item.clave} className="flex min-w-0 justify-between gap-3 rounded-md border border-border px-3 py-2"><span className="min-w-0 break-words">{item.nombre}</span><span className="shrink-0 text-sm text-muted-foreground">{item.unidades} u. · {formatearPrecio(item.importe)}</span></li>)}</ol></div> : <p className="mt-4 text-sm text-muted-foreground">Todavía no hay ventas con pago confirmado para este período.</p>}
            </>
          ) : <p className="mt-4 text-muted-foreground">Todavía no hay ventas con pago confirmado para este período.</p>}
          {pedidosSinFechaExcluidos !== null && pedidosSinFechaExcluidos > 0 ? <p className="mt-3 rounded-md border border-amber-600/40 bg-amber-50 p-3 text-sm text-amber-950" role="status">{pedidosSinFechaExcluidos} pedidos confirmados o finalizados no tienen fecha de pago y se excluyen de los períodos.</p> : null}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
