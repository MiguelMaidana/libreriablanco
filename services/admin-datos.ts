import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type {
  CodigoErrorAdmin,
  CodigoPermiso,
  ContextoAdmin,
  LlamadaRpc,
  RolAdmin,
  UsuarioAdmin,
  UsuarioDeRol,
} from "@/types/admin";
import { registrarError, type Resultado } from "@/utils/errores";
import { esCodigoPermiso } from "@/utils/permisos";
import type { DependenciasAcceso } from "./admin-acceso";
import type { DependenciasRoles } from "./admin-roles";
import type { DependenciasUsuarios } from "./admin-usuarios";

/**
 * Acceso real a los datos del panel. Junto con `lib/supabase/admin.ts` y `services/compra-datos.ts` es el único módulo que
 * usa el cliente con la service role (las 5 tablas del panel no tienen ningún privilegio para anon ni authenticated).
 * Solo se importa desde páginas, Server Actions y rutas de servidor, nunca desde un Client Component. No registra
 * contraseñas ni datos personales.
 */

// --- Lecturas -------------------------------------------------------------------------------------------------------

type FilaPermiso = { permissions: { module: string; action: string } | { module: string; action: string }[] | null };
type FilaRol = {
  id: string;
  name: string;
  code: string | null;
  is_system: boolean;
  is_active: boolean;
  role_permissions?: FilaPermiso[];
};
type FilaPerfil = {
  id: string;
  email: string;
  full_name: string;
  role_id: string;
  is_active: boolean;
  must_change_password: boolean;
  roles: FilaRol | FilaRol[] | null;
};

function unico<T>(valor: T | T[] | null): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null;
  return valor;
}

function permisosDeFilas(filas: FilaPermiso[] | undefined): CodigoPermiso[] {
  const codigos: CodigoPermiso[] = [];
  for (const fila of filas ?? []) {
    const permiso = unico(fila.permissions);
    if (!permiso) continue;
    const codigo = `${permiso.module}:${permiso.action}`;
    if (esCodigoPermiso(codigo)) codigos.push(codigo);
  }
  return codigos.sort();
}

const SELECCION_ROL = "id,name,code,is_system,is_active,role_permissions(permissions(module,action))";

/**
 * Perfil del actor con su rol y los permisos vigentes. Devuelve `null` SOLO si la consulta funcionó y no hay fila; si la
 * consulta falla (base o red) LANZA: una falla no es "sin acceso".
 */
export async function leerContextoAdmin(usuarioId: string): Promise<ContextoAdmin | null> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin
    .from("admin_profiles")
    .select(`id,email,full_name,role_id,is_active,must_change_password,roles(${SELECCION_ROL})`)
    .eq("id", usuarioId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el perfil (${error.code ?? "sin código"})`);
  if (!data) return null;

  const fila = data as unknown as FilaPerfil;
  const rol = unico(fila.roles);
  if (!rol) throw new Error("El perfil no tiene un rol legible");
  const esSuperadmin = rol.code === "SUPER_ADMIN";
  // Un rol deshabilitado no da permisos (la base también lo rechaza).
  const permisos = new Set<CodigoPermiso>(rol.is_active ? permisosDeFilas(rol.role_permissions) : []);
  return {
    perfil: {
      id: fila.id,
      email: fila.email,
      nombre: fila.full_name,
      rolId: fila.role_id,
      activo: fila.is_active,
      debeCambiarContrasena: fila.must_change_password,
    },
    rolNombre: rol.name,
    permisos,
    esSuperadmin,
  };
}

function aRolAdmin(fila: FilaRol, usuariosActivos: number): RolAdmin {
  return {
    id: fila.id,
    nombre: fila.name,
    codigo: fila.code,
    esSistema: fila.is_system,
    activo: fila.is_active,
    permisos: permisosDeFilas(fila.role_permissions),
    usuariosActivos,
  };
}

async function contarUsuariosActivosPorRol(): Promise<Map<string, number>> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("admin_profiles").select("role_id").eq("is_active", true);
  if (error) throw new Error(`No se pudieron contar los usuarios (${error.code ?? "sin código"})`);
  const conteo = new Map<string, number>();
  for (const fila of (data ?? []) as { role_id: string }[]) conteo.set(fila.role_id, (conteo.get(fila.role_id) ?? 0) + 1);
  return conteo;
}

/** Todos los roles con sus permisos y la cantidad de usuarios activos. */
export async function listarRoles(): Promise<Resultado<RolAdmin[]>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("roles").select(SELECCION_ROL).order("is_system", { ascending: false }).order("name");
    if (error) throw new Error(`No se pudieron leer los roles (${error.code ?? "sin código"})`);
    const conteo = await contarUsuariosActivosPorRol();
    return { ok: true, data: ((data ?? []) as unknown as FilaRol[]).map((fila) => aRolAdmin(fila, conteo.get(fila.id) ?? 0)) };
  } catch (falla) {
    registrarError("admin-datos.listarRoles", falla);
    return { ok: false };
  }
}

/** Un rol por id; `data: null` si no existe. */
export async function obtenerRol(id: string): Promise<Resultado<RolAdmin | null>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("roles").select(SELECCION_ROL).eq("id", id).maybeSingle();
    if (error) throw new Error(`No se pudo leer el rol (${error.code ?? "sin código"})`);
    if (!data) return { ok: true, data: null };
    const conteo = await contarUsuariosActivosPorRol();
    return { ok: true, data: aRolAdmin(data as unknown as FilaRol, conteo.get(id) ?? 0) };
  } catch (falla) {
    registrarError("admin-datos.obtenerRol", falla);
    return { ok: false };
  }
}

function aUsuarioAdmin(fila: FilaPerfil): UsuarioAdmin {
  const rol = unico(fila.roles);
  return {
    id: fila.id,
    email: fila.email,
    nombre: fila.full_name,
    rolId: fila.role_id,
    rolNombre: rol?.name ?? "",
    activo: fila.is_active,
    debeCambiarContrasena: fila.must_change_password,
  };
}

const SELECCION_USUARIO = "id,email,full_name,role_id,is_active,must_change_password,roles(id,name,code,is_system,is_active)";

export async function listarUsuarios(): Promise<Resultado<UsuarioAdmin[]>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("admin_profiles").select(SELECCION_USUARIO).order("full_name");
    if (error) throw new Error(`No se pudieron leer los usuarios (${error.code ?? "sin código"})`);
    return { ok: true, data: ((data ?? []) as unknown as FilaPerfil[]).map(aUsuarioAdmin) };
  } catch (falla) {
    registrarError("admin-datos.listarUsuarios", falla);
    return { ok: false };
  }
}

export async function obtenerUsuario(id: string): Promise<Resultado<UsuarioAdmin | null>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("admin_profiles").select(SELECCION_USUARIO).eq("id", id).maybeSingle();
    if (error) throw new Error(`No se pudo leer el usuario (${error.code ?? "sin código"})`);
    return { ok: true, data: data ? aUsuarioAdmin(data as unknown as FilaPerfil) : null };
  } catch (falla) {
    registrarError("admin-datos.obtenerUsuario", falla);
    return { ok: false };
  }
}

/** Usuarios activos de un rol. Lanza si la consulta falla. */
export async function usuariosActivosDeRol(rolId: string): Promise<UsuarioDeRol[]> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin
    .from("admin_profiles")
    .select("id,full_name,email")
    .eq("role_id", rolId)
    .eq("is_active", true)
    .order("full_name");
  if (error) throw new Error(`No se pudieron leer los usuarios del rol (${error.code ?? "sin código"})`);
  return ((data ?? []) as { id: string; full_name: string; email: string }[]).map((fila) => ({
    id: fila.id,
    nombre: fila.full_name,
    email: fila.email,
  }));
}

// --- Funciones SQL admin_* ------------------------------------------------------------------------------------------

const CODIGOS_SQL: ReadonlySet<string> = new Set<CodigoErrorAdmin>([
  "admin_sin_permiso",
  "admin_cambio_pendiente",
  "admin_no_encontrado",
  "admin_rol_excede",
  "admin_usuario_excede",
  "admin_solo_superadmin",
  "admin_rol_sistema",
  "admin_propio",
  "admin_ultimo_superadmin",
  "admin_rol_con_usuarios",
  "admin_rol_inactivo",
  "admin_permisos_invalidos",
  "admin_nombre_invalido",
  "admin_email_invalido",
  "admin_sin_cambio_pendiente",
  // Funciones admin_catalog_* (admin-catalogo)
  "catalogo_datos_invalidos",
  "catalogo_precio_invalido",
  "catalogo_oferta_invalida",
  "catalogo_precio_menor_oferta",
  "catalogo_costo_invalido",
  "catalogo_precio_bajo_costo",
  "catalogo_sku_duplicado",
  "catalogo_categoria_duplicada",
  "catalogo_producto_con_pedidos",
  "catalogo_categoria_con_productos",
  "catalogo_categoria_inactiva",
  "catalogo_tiene_variantes",
  "catalogo_variante_repetida",
  "catalogo_isbn_invalido",
  "catalogo_iva_invalido",
  "catalogo_foto_invalida",
  "catalogo_foto_modificada",
  "catalogo_demasiadas_fotos",
  "catalogo_demasiadas_subidas",
  "catalogo_foto_no_subida",
  "catalogo_planilla_invalida",
]);

/** Traduce el error de PostgREST al código del panel (el mensaje de la excepción SQL ES el código). */
function codigoDeErrorSql(error: { code?: string; message?: string; details?: string }): CodigoErrorAdmin {
  const mensaje = (error.message ?? "").trim();
  if (CODIGOS_SQL.has(mensaje)) return mensaje as CodigoErrorAdmin;
  if (error.code === "23505") {
    const texto = `${error.message ?? ""} ${error.details ?? ""}`;
    if (texto.includes("admin_profiles_email_unico")) return "email_duplicado";
    if (texto.includes("roles_name_unico")) return "nombre_rol_duplicado";
    if (texto.includes("products_sku_unico")) return "catalogo_sku_duplicado";
    if (texto.includes("categories_name_unico")) return "catalogo_categoria_duplicada";
  }
  registrarError("admin-datos.rpc", `código ${error.code ?? "sin código"}`);
  return "desconocido";
}

/** Llama a una función `admin_*` con la service role. Una falla de red LANZA (el servicio la trata como error genérico). */
export const llamarRpc: LlamadaRpc = async (funcion, argumentos) => {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc(funcion, argumentos);
  if (error) return { ok: false, codigo: codigoDeErrorSql(error), detalle: typeof error.details === "string" ? error.details : undefined };
  return { ok: true, data };
};

// --- Conteos del inicio (RF-43) -------------------------------------------------------------------------------------

/** Usuarios activos del panel. `data: null` si la consulta falla. */
export async function contarUsuariosActivos(): Promise<number | null> {
  try {
    const admin = crearClienteAdmin();
    const { count, error } = await admin.from("admin_profiles").select("id", { count: "exact", head: true }).eq("is_active", true);
    if (error) throw new Error(`No se pudieron contar los usuarios (${error.code ?? "sin código"})`);
    return count ?? 0;
  } catch (falla) {
    registrarError("admin-datos.contarUsuariosActivos", falla);
    return null;
  }
}

/** Roles activos. `null` si la consulta falla. */
export async function contarRolesActivos(): Promise<number | null> {
  try {
    const admin = crearClienteAdmin();
    const { count, error } = await admin.from("roles").select("id", { count: "exact", head: true }).eq("is_active", true);
    if (error) throw new Error(`No se pudieron contar los roles (${error.code ?? "sin código"})`);
    return count ?? 0;
  } catch (falla) {
    registrarError("admin-datos.contarRolesActivos", falla);
    return null;
  }
}

// --- Dependencias reales de los servicios ---------------------------------------------------------------------------

export const depsUsuarios: DependenciasUsuarios = {
  rpc: llamarRpc,
  async crearCuentaAuth(email, contrasena) {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.auth.admin.createUser({ email, password: contrasena, email_confirm: true });
    if (error || !data.user) {
      if (error && (error.code === "email_exists" || error.code === "user_already_exists")) {
        return { ok: false, codigo: "email_existente" };
      }
      registrarError("admin-datos.crearCuentaAuth", error ?? "sin usuario");
      return { ok: false, codigo: "otro" };
    }
    return { ok: true, id: data.user.id };
  },
  async borrarCuentaAuth(usuarioId) {
    const admin = crearClienteAdmin();
    const { error } = await admin.auth.admin.deleteUser(usuarioId);
    if (error) throw new Error(`No se pudo borrar la cuenta de Auth (${error.code ?? "sin código"})`);
  },
  async cambiarContrasenaAuth(usuarioId, contrasena) {
    const admin = crearClienteAdmin();
    const { error } = await admin.auth.admin.updateUserById(usuarioId, { password: contrasena });
    if (error) throw new Error(`No se pudo cambiar la contraseña en Auth (${error.code ?? "sin código"})`);
  },
  registrarError,
};

export const depsRoles: DependenciasRoles = {
  rpc: llamarRpc,
  usuariosActivosDeRol,
  registrarError,
};

export const depsAcceso: DependenciasAcceso = {
  async iniciarSesionAuth(email, contrasena) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: contrasena });
    if (error || !data.user) {
      if (error?.code === "over_request_rate_limit" || error?.status === 429) return { ok: false, codigo: "limite" };
      if (error?.code === "invalid_credentials") return { ok: false, codigo: "credenciales" };
      registrarError("admin-datos.iniciarSesion", error ?? "sin usuario");
      return { ok: false, codigo: "otro" };
    }
    return { ok: true, usuarioId: data.user.id };
  },
  async cerrarSesion() {
    const supabase = await createClient();
    await supabase.auth.signOut();
  },
  leerContexto: leerContextoAdmin,
  async actualizarContrasena(nueva) {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password: nueva });
    if (error) return { ok: false, codigo: error.code ?? "desconocido" };
    return { ok: true };
  },
  async completarCambioEnBase(usuarioId) {
    const respuesta = await llamarRpc("admin_complete_password_change", { p_user: usuarioId });
    if (!respuesta.ok) throw new Error(`admin_complete_password_change falló (${respuesta.codigo})`);
  },
  registrarError,
};
