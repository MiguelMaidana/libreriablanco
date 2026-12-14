/** Tipos del panel de administración (acceso, usuarios y roles). Sin dependencias de Next ni de Supabase. */

export type ModuloPermiso = "PRODUCTS" | "PRICES" | "CATEGORIES" | "ORDERS" | "CUSTOMERS" | "SETTINGS" | "USERS_ROLES" | "INVOICES" | "COMPLAINTS";

export type AccionPermiso = "VIEW" | "CREATE" | "EDIT" | "DELETE" | "REFUND";

/** Una celda de la matriz de permisos: `"PRODUCTS:VIEW"`, `"USERS_ROLES:EDIT"`... */
export type CodigoPermiso = `${ModuloPermiso}:${AccionPermiso}`;

export type PerfilAdmin = {
  id: string;
  email: string;
  nombre: string;
  rolId: string;
  activo: boolean;
  /** Verdadero mientras la contraseña vigente es temporal (asignada por otra persona). */
  debeCambiarContrasena: boolean;
};

/** Perfil del actor ya resuelto: su rol y los permisos vigentes del rol (vacíos si el rol está deshabilitado). */
export type ContextoAdmin = {
  perfil: PerfilAdmin;
  rolNombre: string;
  permisos: ReadonlySet<CodigoPermiso>;
  esSuperadmin: boolean;
};

/**
 * Resultado de verificar la sesión en el servidor. `sin-acceso` solo se produce cuando la consulta se hizo y el perfil no
 * existe o está deshabilitado. Un fallo de la consulta (base o red) es `error`: no cierra la sesión ni aplica cambios.
 */
export type EstadoContexto =
  | { tipo: "sin-sesion" }
  | { tipo: "sin-acceso" }
  | { tipo: "cambio-pendiente"; contexto: ContextoAdmin }
  | { tipo: "error" }
  | { tipo: "ok"; contexto: ContextoAdmin };

export type RolAdmin = {
  id: string;
  nombre: string;
  codigo: string | null;
  /** Verdadero solo para el Superadministrador: no se edita, renombra ni deshabilita. */
  esSistema: boolean;
  activo: boolean;
  permisos: CodigoPermiso[];
  usuariosActivos: number;
};

export type UsuarioAdmin = {
  id: string;
  email: string;
  nombre: string;
  rolId: string;
  rolNombre: string;
  activo: boolean;
  debeCambiarContrasena: boolean;
};

/** El actor sobre el que se evalúan las reglas de escalamiento (sin depender de Next ni de Supabase). */
export type ActorAdmin = {
  id: string;
  rolId: string;
  esSuperadmin: boolean;
  permisos: ReadonlySet<CodigoPermiso>;
};

/** Lo que se necesita saber de un rol para decidir qué acciones se ofrecen. */
export type RolParaReglas = Pick<RolAdmin, "id" | "esSistema" | "activo" | "permisos">;

/** Qué botones se ofrecen sobre un rol (la autoridad es la base: esto solo evita ofrecer lo que se va a rechazar). */
export type AccionesRol = { editar: boolean; deshabilitar: boolean; rehabilitar: boolean };

/** Qué botones se ofrecen sobre un usuario. */
export type AccionesUsuario = {
  editar: boolean;
  cambiarRol: boolean;
  asignarTemporal: boolean;
  deshabilitar: boolean;
  rehabilitar: boolean;
};

export type AccionesFila = AccionesRol | AccionesUsuario;

/** Códigos de error que devuelven las funciones SQL y el servidor; cada uno tiene un mensaje amigable. */
export type CodigoErrorAdmin =
  | "admin_sin_permiso"
  | "admin_cambio_pendiente"
  | "admin_no_encontrado"
  | "admin_rol_excede"
  | "admin_usuario_excede"
  | "admin_solo_superadmin"
  | "admin_rol_sistema"
  | "admin_propio"
  | "admin_ultimo_superadmin"
  | "admin_rol_con_usuarios"
  | "admin_rol_inactivo"
  | "admin_permisos_invalidos"
  | "admin_nombre_invalido"
  | "admin_email_invalido"
  | "admin_sin_cambio_pendiente"
  | "email_duplicado"
  | "nombre_rol_duplicado"
  | "same_password"
  | "cambio-no-registrado"
  | "limite-de-intentos"
  | "verificacion-transitoria"
  | CodigoErrorCatalogo
  | "desconocido";

/** Códigos de las funciones `admin_catalog_*` y del servidor del catálogo (cada uno tiene un mensaje amigable). */
export type CodigoErrorCatalogo =
  | "catalogo_datos_invalidos"
  | "catalogo_precio_invalido"
  | "catalogo_oferta_invalida"
  | "catalogo_precio_menor_oferta"
  | "catalogo_costo_invalido"
  | "catalogo_precio_bajo_costo"
  | "catalogo_sku_duplicado"
  | "catalogo_categoria_duplicada"
  | "catalogo_producto_con_pedidos"
  | "catalogo_categoria_con_productos"
  | "catalogo_categoria_inactiva"
  | "catalogo_tiene_variantes"
  | "catalogo_variante_repetida"
  | "catalogo_isbn_invalido"
  | "catalogo_iva_invalido"
  | "catalogo_foto_invalida"
  | "catalogo_foto_modificada"
  | "catalogo_demasiadas_fotos"
  | "catalogo_demasiadas_subidas"
  | "catalogo_foto_no_subida"
  | "catalogo_planilla_invalida";

export type UsuarioDeRol = { id: string; nombre: string; email: string };

/** Respuesta serializable de las Server Actions del panel. */
export type ResultadoAdmin =
  | { tipo: "ok"; mensaje?: string; aviso?: string }
  | { tipo: "campos"; errores: Record<string, string> }
  | { tipo: "error"; mensaje: string; codigo?: CodigoErrorAdmin; usuarios?: UsuarioDeRol[] }
  /** Pide confirmación antes de guardar (precio menor al costo): la pantalla reenvía con la confirmación. */
  | { tipo: "confirmar"; mensaje: string; perdida: number }
  | { tipo: "redirigir"; destino: string };

/** Respuesta de una llamada a una función SQL `admin_*`: el código sale del mensaje de la excepción. */
export type RespuestaRpc = { ok: true; data: unknown } | { ok: false; codigo: CodigoErrorAdmin; detalle?: string };

export type LlamadaRpc = (funcion: string, argumentos: Record<string, unknown>) => Promise<RespuestaRpc>;
