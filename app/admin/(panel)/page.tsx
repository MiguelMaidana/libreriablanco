import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ResumenInicio } from "@/components/admin/ResumenInicio";
import { exigirAdmin } from "@/lib/auth/sesion";
import { MENSAJE_CONTRASENA_CAMBIADA } from "@/lib/content/admin";
import { contarCategoriasActivas, contarProductosActivos, contarProductosPublicadosNoDisponibles, contarProductosPublicadosVisibles } from "@/services/admin-catalogo-datos";
import { contarRolesActivos, contarUsuariosActivos } from "@/services/admin-datos";
import { actorDeContexto } from "@/utils/admin-actor";
import { modulosVisibles } from "@/utils/admin-reglas";
import { puedeCrearProducto } from "@/utils/catalogo-admin-reglas";
import { cargarMetricas } from "@/services/admin-pedidos";
import { contarClientes, contarFacturas, contarPedidosConfirmados, contarPedidosNuevos, contarPedidosSinFechaDePago, contarSolicitudesPendientes } from "@/services/admin-pedidos-datos";
import type { PeriodoPedidos } from "@/types/admin-pedidos";

export const metadata: Metadata = { title: "Inicio" };

/** Inicio del panel: saluda, muestra el rol y ofrece accesos con cifras solo de los módulos visibles (RF-10, RF-43). */
export default async function PaginaInicioAdmin({ searchParams }: { searchParams: Promise<{ aviso?: string | string[]; periodo?: string | string[] }> }) {
  const contexto = await exigirAdmin();
  const { aviso, periodo: periodoRaw } = await searchParams;
  const periodo = (["hoy", "semana", "mes", "historico"].includes(Array.isArray(periodoRaw) ? periodoRaw[0] : periodoRaw ?? "") ? (Array.isArray(periodoRaw) ? periodoRaw[0] : periodoRaw) : "hoy") as PeriodoPedidos;
  const secciones = modulosVisibles(actorDeContexto(contexto));

  // Solo se consulta la cifra de lo que la persona puede ver.
  const contadores: Record<string, () => Promise<number | null>> = {
    productos: contarProductosActivos,
    categorias: contarCategoriasActivas,
    usuarios: contarUsuariosActivos,
    roles: contarRolesActivos,
    arrepentimientos: contarSolicitudesPendientes,
    clientes: contarClientes,
    facturas: contarFacturas,
  };
  const cifras: Record<string, number | null> = {};
  await Promise.all(
    secciones.map(async (seccion) => {
      const contar = contadores[seccion.clave];
      cifras[seccion.clave] = contar ? await contar() : null;
    }),
  );
  const puedeVerPedidos = contexto.permisos.has("ORDERS:VIEW");
  const [metricasResultado, pedidosNuevos, pedidosConfirmados, pedidosSinFechaExcluidos] = puedeVerPedidos
    ? await Promise.all([cargarMetricas(periodo), contarPedidosNuevos(), contarPedidosConfirmados(), contarPedidosSinFechaDePago()])
    : [null, null, null, null];
  const catalogoVisible = secciones.some((seccion) => seccion.clave === "productos")
    ? await Promise.all([contarProductosPublicadosVisibles(), contarProductosPublicadosNoDisponibles()])
    : null;

  return (
    <div className="w-full min-w-0">
      {aviso === "contrasena-cambiada" ? <AvisoAdmin tipo="exito">{MENSAJE_CONTRASENA_CAMBIADA}</AvisoAdmin> : null}
      <ResumenInicio
        nombre={contexto.perfil.nombre}
        rolNombre={contexto.rolNombre}
        esSuperadmin={contexto.esSuperadmin}
        secciones={secciones}
        cifras={cifras}
        puedeAgregarProducto={puedeCrearProducto(contexto.permisos)}
        metricas={metricasResultado?.ok ? metricasResultado.data : null}
        periodo={periodo}
        metricasDisponibles={metricasResultado === null || metricasResultado.ok}
        metricasConCosto={metricasResultado?.ok ? metricasResultado.conCosto : false}
        pedidosNuevos={pedidosNuevos}
        pedidosConfirmados={pedidosConfirmados}
        pedidosSinFechaExcluidos={pedidosSinFechaExcluidos}
        catalogo={catalogoVisible ? { publicados: catalogoVisible[0], noDisponibles: catalogoVisible[1] } : null}
      />
    </div>
  );
}
