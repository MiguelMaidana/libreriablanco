import type { AccionPermiso, CodigoErrorAdmin, ModuloPermiso } from "@/types/admin";
import { MENSAJES_ERROR_CATALOGO } from "./catalogo-admin";

/** Textos fijos del panel de administración (español rioplatense, lenguaje cotidiano). */

/** RF-40: subtítulo de la pantalla de acceso (la marca "Librería Blanco" se muestra una sola vez, aparte). */
export const TITULO_LOGIN = "Panel de administración";

export const MENSAJE_CREDENCIALES_INCORRECTAS = "Email o contraseña incorrectos";

export const MENSAJE_LIMITE_DE_INTENTOS = "Demasiados intentos. Esperá unos minutos y volvé a probar.";

/** RF-04: perfil inexistente o deshabilitado. */
export const MENSAJE_SIN_ACCESO = "Tu usuario no tiene acceso al panel. Consultá con quien administra el sistema.";

/** Falla de lectura del perfil (base o red): no se cierra la sesión ni se muestra el mensaje de RF-04. */
export const MENSAJE_ERROR_TRANSITORIO = "No pudimos verificar tu acceso en este momento. Probá de nuevo en unos minutos.";

export const MENSAJE_ERROR_GENERICO = "No pudimos completar la operación. Intentá nuevamente.";

export const MENSAJE_SESION_TERMINADA = "Tu sesión terminó. Ingresá nuevamente.";

export const MENSAJE_SIN_PERMISO = "No tenés permiso para ver esta sección";

/** RF-44: rol sin ningún módulo. */
export const MENSAJE_SIN_SECCIONES =
  "Todavía no tenés secciones habilitadas. Pedile acceso a quien administra el sistema (un superadministrador).";

export const MENSAJE_SECCION_INEXISTENTE = "Esta sección no existe";

export const MENSAJE_CONFIGURACION_NO_DISPONIBLE = "No pudimos cargar el panel en este momento. Probá de nuevo en unos minutos.";

export const MENSAJE_CONTRASENA_CAMBIADA = "Listo, cambiaste tu contraseña.";

export const AVISO_LOGIN_SIN_ACCESO = "sin-acceso";

export const MENSAJES_VALIDACION_ADMIN = {
  contrasenaCorta: "La contraseña tiene que tener al menos 8 caracteres.",
  contrasenaLarga: "La contraseña es demasiado larga (máximo 72 bytes: unos 72 caracteres comunes, menos si usás acentos o símbolos).",
  repeticionDistinta: "Las dos contraseñas tienen que ser iguales.",
  contrasenaObligatoria: "Completá la contraseña.",
  nombreRol: "Completá el nombre del rol.",
  permisosInvalidos: "Hay permisos que no son válidos. Revisá la matriz e intentá nuevamente.",
  rolObligatorio: "Elegí un rol.",
} as const;

/** Mensaje al crear un usuario: la contraseña temporal se pasa por fuera del sistema (el sistema no envía emails). */
export const MENSAJE_USUARIO_CREADO =
  "Usuario creado. Pasale la contraseña temporal a la persona por fuera del sistema (por ejemplo, en persona o por WhatsApp): la va a tener que cambiar al ingresar.";

export const MENSAJE_TEMPORAL_ASIGNADA =
  "Listo. Pasale la nueva contraseña temporal a la persona por fuera del sistema: la va a tener que cambiar en su próximo ingreso.";

export const MENSAJE_ROL_CREADO = "Rol creado.";
export const MENSAJE_ROL_GUARDADO = "Cambios guardados.";
export const MENSAJE_USUARIO_GUARDADO = "Cambios guardados.";
export const MENSAJE_ROL_DESHABILITADO = "Rol deshabilitado.";
export const MENSAJE_ROL_REHABILITADO = "Rol rehabilitado.";
export const MENSAJE_USUARIO_DESHABILITADO = "Usuario deshabilitado.";
export const MENSAJE_USUARIO_REHABILITADO = "Usuario rehabilitado.";

export const ETIQUETAS_MODULOS: Record<ModuloPermiso, string> = {
  PRODUCTS: "Productos",
  PRICES: "Precios",
  CATEGORIES: "Categorías",
  ORDERS: "Pedidos",
  CUSTOMERS: "Clientes",
  SETTINGS: "Configuración",
  USERS_ROLES: "Usuarios y roles",
  COMPLAINTS: "Libro de quejas",
  INVOICES: "Facturación",
};

export const ETIQUETAS_ACCIONES: Record<AccionPermiso, string> = {
  VIEW: "Ver",
  CREATE: "Crear",
  EDIT: "Editar",
  DELETE: "Eliminar o anular",
  REFUND: "Cancelar pedidos pagados y registrar devoluciones",
};

export function etiquetaAccionPermiso(modulo: ModuloPermiso, accion: AccionPermiso): string {
  return modulo === "INVOICES" && accion === "CREATE" ? "Emitir" : ETIQUETAS_ACCIONES[accion];
}

/**
 * Secciones del panel (además de "Inicio", que ve cualquier persona con acceso). Cada una se muestra si el rol tiene el
 * permiso Ver de su módulo.
 */
export const SECCIONES_PANEL = [
  { clave: "pedidos", etiqueta: "Pedidos", href: "/admin/pedidos", descripcion: "Revisá compras, pagos y estados.", modulo: "ORDERS" },
  { clave: "quejas", etiqueta: "Libro de quejas", href: "/admin/quejas", descripcion: "Consultá presentaciones y registrá respuestas.", modulo: "COMPLAINTS" },
  { clave: "arrepentimientos", etiqueta: "Arrepentimientos", href: "/admin/arrepentimientos", descripcion: "Cotejá y atendé solicitudes recibidas.", modulo: "ORDERS" },
  { clave: "devoluciones", etiqueta: "Devoluciones", href: "/admin/devoluciones", descripcion: "Consultá y registrá devoluciones pendientes.", modulo: "ORDERS" },
  { clave: "clientes", etiqueta: "Clientes", href: "/admin/clientes", descripcion: "Consultá clientes y su historial.", modulo: "CUSTOMERS" },
  { clave: "configuracion", etiqueta: "Configuración", href: "/admin/configuracion", descripcion: "Mantené los datos de la tienda y la compra.", modulo: "SETTINGS" },
  { clave: "facturas", etiqueta: "Facturación", href: "/admin/facturas", descripcion: "Consultá y emití comprobantes fiscales.", modulo: "INVOICES" },
  { clave: "productos", etiqueta: "Productos", href: "/admin/productos", descripcion: "Cargá y mantené tu catálogo.", modulo: "PRODUCTS" },
  { clave: "categorias", etiqueta: "Categorías", href: "/admin/categorias", descripcion: "Ordená los rubros de tu tienda.", modulo: "CATEGORIES" },
  { clave: "usuarios", etiqueta: "Usuarios", href: "/admin/usuarios", descripcion: "Quiénes pueden entrar al panel.", modulo: "USERS_ROLES" },
  { clave: "roles", etiqueta: "Roles", href: "/admin/roles", descripcion: "Qué puede hacer cada persona.", modulo: "USERS_ROLES" },
] as const satisfies ReadonlyArray<{ clave: string; etiqueta: string; href: string; descripcion: string; modulo: ModuloPermiso }>;

export type SeccionPanel = (typeof SECCIONES_PANEL)[number];

export const MENSAJES_ERROR_ADMIN: Record<CodigoErrorAdmin, string> = {
  admin_sin_permiso: "No tenés permiso para hacer esto.",
  admin_cambio_pendiente: "Primero tenés que elegir tu nueva contraseña.",
  admin_no_encontrado: "No encontramos lo que buscabas. Puede que ya no exista.",
  admin_rol_excede: "Ese rol tiene permisos que vos no tenés, así que no podés usarlo ni modificarlo.",
  admin_usuario_excede: "Esa persona tiene un rol con permisos que vos no tenés, así que no podés modificarla.",
  admin_solo_superadmin: "Solo un superadministrador puede hacer esto con un superadministrador.",
  admin_rol_sistema: "El rol Superadministrador no se puede modificar ni deshabilitar.",
  admin_propio: "No podés hacer esto sobre vos mismo ni sobre tu propio rol.",
  admin_ultimo_superadmin: "No se puede: tiene que quedar al menos un superadministrador activo.",
  admin_rol_con_usuarios: "Primero pasá a estos usuarios a otro rol.",
  admin_rol_inactivo: "Ese rol está deshabilitado. Elegí un rol activo.",
  admin_permisos_invalidos: MENSAJES_VALIDACION_ADMIN.permisosInvalidos,
  admin_nombre_invalido: "El nombre no es válido. Revisalo e intentá nuevamente.",
  admin_email_invalido: "Ingresá un email válido, por ejemplo nombre@correo.com.",
  admin_sin_cambio_pendiente: "Tu contraseña ya estaba cambiada.",
  email_duplicado: "Ya existe un usuario con ese email",
  nombre_rol_duplicado: "Ya existe un rol con ese nombre",
  same_password: "La contraseña nueva tiene que ser distinta de la temporal.",
  "cambio-no-registrado":
    "Tu contraseña nueva se guardó, pero no pudimos terminar el cambio. Probá de nuevo con otra contraseña distinta de esa.",
  "limite-de-intentos": MENSAJE_LIMITE_DE_INTENTOS,
  "verificacion-transitoria": MENSAJE_ERROR_TRANSITORIO,
  ...MENSAJES_ERROR_CATALOGO,
  desconocido: MENSAJE_ERROR_GENERICO,
};

/** Mensaje amigable de un código de error; los desconocidos se ven como el mensaje genérico. */
export function mensajeErrorAdmin(codigo: string | undefined): string {
  if (codigo && codigo in MENSAJES_ERROR_ADMIN) return MENSAJES_ERROR_ADMIN[codigo as CodigoErrorAdmin];
  return MENSAJE_ERROR_GENERICO;
}

/**
 * Mensajes del cambio obligatorio de contraseña. `huboCambioSinRegistrar` es verdadero cuando el intento anterior terminó
 * en `cambio-no-registrado` (la contraseña nueva ya quedó guardada en Auth pero no se pudo apagar la marca): reenviar esa
 * misma contraseña hace que Auth responda `same_password`, y el texto tiene que explicarlo en vez de hablar de la temporal.
 */
export function mensajeCambioContrasena(codigo: string | undefined, huboCambioSinRegistrar: boolean): string {
  if (codigo === "same_password") {
    return huboCambioSinRegistrar
      ? "Esa contraseña ya quedó guardada en tu intento anterior. Elegí otra contraseña distinta para terminar el cambio."
      : "La contraseña nueva tiene que ser distinta de la temporal.";
  }
  if (codigo === "cambio-no-registrado") {
    return "Tu contraseña nueva se guardó, pero no pudimos terminar el cambio. Probá de nuevo con otra contraseña distinta de esa.";
  }
  return mensajeErrorAdmin(codigo);
}
