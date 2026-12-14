import { identidadPublica, calendario, leerEmisor } from "@/services/legales-datos";
import { ConfiguracionLegal } from "@/components/admin/ConfiguracionLegal";
import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { FormularioConfiguracion } from "@/components/admin/FormularioConfiguracion";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { cargarConfiguracion } from "@/services/admin-pedidos";
import { leerConfiguracionNotificacionesMail } from "@/services/notificaciones-mail-datos";
import { FormularioNotificacionesMail } from "@/components/admin/FormularioNotificacionesMail";

export const metadata: Metadata = { title: "Configuración del comercio" };

export default async function PaginaConfiguracion() {
  const contexto = await exigirPermiso("SETTINGS", "VIEW");
  if (!contexto) return <SinPermiso />;
  const cal = await calendario().catch(() => null);
  const [datos, emisor] = await Promise.all([identidadPublica(), leerEmisor(contexto)]);
  const resultado = await cargarConfiguracion();
  const notificaciones = await leerConfiguracionNotificacionesMail().then((data) => ({ ok: true as const, data })).catch(() => ({ ok: false as const }));
  return (
    <div className="flex flex-col gap-6">
      <div><h1 className="font-heading text-2xl font-bold">Configuración</h1><p className="mt-1 text-muted-foreground">Los cambios se guardan por sección.</p></div>
      {resultado.ok ? <FormularioConfiguracion inicial={resultado.data} puedeEditar={contexto.permisos.has("SETTINGS:EDIT")} /> : <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>}
      {datos && cal && emisor ? <ConfiguracionLegal key={cal.version} datos={{...datos, ...emisor}} cal={cal} editar={contexto.permisos.has("SETTINGS:EDIT")}/> : <AvisoAdmin tipo="error">No se pudo cargar la configuración legal.</AvisoAdmin>}
      {notificaciones.ok ? <FormularioNotificacionesMail inicial={notificaciones.data} puedeEditar={contexto.permisos.has("SETTINGS:EDIT")} /> : <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>}
    </div>
  );
}
