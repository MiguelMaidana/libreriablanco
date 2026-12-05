import { randomBytes } from "node:crypto";
import type { Page, Request } from "@playwright/test";
import { exigirSupabaseLocal, rest } from "./supabase-local";

const DOMINIO = "@e2e-admin.example";
const CLAVE_SERVICE = "SUPABASE_SERVICE_ROLE_KEY";

type Fila = Record<string, unknown>;
type PermisoE2e = { module: string; action: string };
type IdsPropios = { auth: Set<string>; perfiles: Set<string>; roles: Set<string>; auditoria: Set<string> };
const ids: IdsPropios = { auth: new Set(), perfiles: new Set(), roles: new Set(), auditoria: new Set() };

function filas(json: unknown): Fila[] {
  return Array.isArray(json) ? json.filter((fila): fila is Fila => typeof fila === "object" && fila !== null) : [];
}

function cadena(valor: unknown, campo: string): string {
  if (typeof valor !== "string" || !valor) throw new Error(`La respuesta local no contiene ${campo}.`);
  return valor;
}

function claveServicio(): string {
  const clave = process.env[CLAVE_SERVICE];
  if (!clave) throw new Error(`Falta la variable de entorno ${CLAVE_SERVICE} para los e2e.`);
  return clave;
}

function emailE2e(etiqueta: string): string {
  const sufijo = randomBytes(6).toString("hex");
  return `${etiqueta}-${sufijo}${DOMINIO}`;
}

async function authAdmin(metodo: "GET" | "POST" | "DELETE", ruta: string, cuerpo?: unknown): Promise<{ status: number; json: Fila | null }> {
  const origen = exigirSupabaseLocal();
  const respuesta = await fetch(`${origen}/auth/v1/admin/users${ruta}`, {
    method: metodo,
    headers: { apikey: claveServicio(), Authorization: `Bearer ${claveServicio()}`, "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const json: unknown = await respuesta.json().catch(() => null);
  if (json !== null && (typeof json !== "object" || Array.isArray(json))) throw new Error(`Auth local devolvió una respuesta inesperada (${respuesta.status}).`);
  return { status: respuesta.status, json: json as Fila | null };
}

async function comprobarAusenciaAuth(id: string): Promise<void> {
  const respuesta = await authAdmin("GET", `/${encodeURIComponent(id)}`);
  if (respuesta.status !== 404) throw new Error(`El usuario Auth de prueba ${id} sigue presente tras la limpieza.`);
}

async function borrarAuthRegistrado(id: string): Promise<void> {
  const borrado = await authAdmin("DELETE", `/${encodeURIComponent(id)}`);
  if (borrado.status < 200 || borrado.status >= 300) throw new Error(`No se pudo borrar el usuario Auth de prueba (${borrado.status}).`);
  await comprobarAusenciaAuth(id);
  ids.auth.delete(id);
}

export type AdminE2e = { id: string; email: string; password: string; roleId: string };

export async function registrarRolE2e(id: string): Promise<void> {
  ids.roles.add(id);
}

export async function registrarPerfilE2e(id: string): Promise<void> {
  ids.perfiles.add(id);
  ids.auth.add(id);
}

/** Registra las filas de auditoría vinculadas a actores o entidades propias de esta corrida. */
export async function registrarAuditoriaE2e(actorIds: readonly string[] = [], entityIds: readonly string[] = []): Promise<void> {
  const consultas: Promise<{ status: number; json: unknown }>[] = [];
  if (actorIds.length) consultas.push(rest("servicio", "GET", `audit_logs?select=id&admin_user_id=in.(${actorIds.join(",")})`));
  if (entityIds.length) consultas.push(rest("servicio", "GET", `audit_logs?select=id&entity_id=in.(${entityIds.join(",")})`));
  for (const respuesta of await Promise.all(consultas)) {
    if (respuesta.status !== 200) throw new Error(`No se pudo registrar la auditoría de prueba (${respuesta.status}).`);
    for (const fila of filas(respuesta.json)) {
      if (typeof fila.id === "string" || typeof fila.id === "number") ids.auditoria.add(String(fila.id));
    }
  }
}

export async function crearRolE2e(nombre: string, permisos: readonly PermisoE2e[]): Promise<string> {
  exigirSupabaseLocal();
  const creado = await rest("servicio", "POST", "roles?select=id", { name: nombre, is_system: false });
  if (creado.status >= 300) throw new Error(`No se pudo crear el rol local de prueba (${creado.status}).`);
  const roleId = cadena(filas(creado.json)[0]?.id, "role id");
  ids.roles.add(roleId);
  const catalogo = await rest("servicio", "GET", "permissions?select=id,module,action");
  if (catalogo.status !== 200) throw new Error(`No se pudo leer el catálogo local de permisos (${catalogo.status}).`);
  const requeridos = new Set(permisos.map((permiso) => `${permiso.module}:${permiso.action}`));
  const permissionIds = filas(catalogo.json)
    .filter((fila) => requeridos.has(`${fila.module}:${fila.action}`))
    .map((fila) => fila.id);
  if (permissionIds.length !== requeridos.size) throw new Error("El catálogo local no contiene todos los permisos solicitados.");
  if (permissionIds.length) {
    const asignacion = await rest("servicio", "POST", "role_permissions", permissionIds.map((permissionId) => ({ role_id: roleId, permission_id: permissionId })));
    if (asignacion.status >= 300) throw new Error(`No se pudieron asignar permisos al rol de prueba (${asignacion.status}).`);
  }
  return roleId;
}

export async function crearAdminConPermisosE2e(etiqueta: string, permisos: readonly PermisoE2e[]): Promise<AdminE2e> {
  exigirSupabaseLocal();
  const email = emailE2e(etiqueta);
  const password = randomBytes(24).toString("base64url");
  const roleId = await crearRolE2e(`E2E ${etiqueta} ${randomBytes(4).toString("hex")}`, permisos);
  const cuenta = await authAdmin("POST", "", { email, password, email_confirm: true });
  if (cuenta.status < 200 || cuenta.status >= 300) throw new Error(`No se pudo crear la cuenta Auth local de prueba (${cuenta.status}).`);
  const id = cadena(cuenta.json?.id, "Auth user id");
  ids.auth.add(id);
  const perfil = await rest("servicio", "POST", "admin_profiles", {
    id,
    email,
    full_name: `Admin ${etiqueta}`,
    role_id: roleId,
    is_active: true,
    must_change_password: false,
  });
  if (perfil.status >= 300) throw new Error(`No se pudo crear el perfil local de prueba (${perfil.status}); Auth queda registrado para limpieza.`);
  ids.perfiles.add(id);
  return { id, email, password, roleId };
}

/** Crea una cuenta local con el catálogo completo de permisos. */
export async function crearAdminE2e(etiqueta = "admin"): Promise<AdminE2e> {
  const catalogo = await rest("servicio", "GET", "permissions?select=module,action");
  if (catalogo.status !== 200) throw new Error(`No se pudo leer el catálogo local de permisos (${catalogo.status}).`);
  return crearAdminConPermisosE2e(etiqueta, filas(catalogo.json).map((fila) => ({ module: cadena(fila.module, "permission module"), action: cadena(fila.action, "permission action") })));
}

/** Crea un superadministrador descartable vinculado al rol de sistema sembrado por la migración local. */
export async function crearSuperAdminE2e(etiqueta: string): Promise<AdminE2e> {
  exigirSupabaseLocal();
  const roles = await rest("servicio", "GET", "roles?select=id&code=eq.SUPER_ADMIN");
  if (roles.status !== 200) throw new Error(`No se pudo consultar el rol Superadministrador local (${roles.status}).`);
  const roleId = cadena(filas(roles.json)[0]?.id, "SUPER_ADMIN role id");
  const email = emailE2e(etiqueta);
  const password = randomBytes(24).toString("base64url");
  const cuenta = await authAdmin("POST", "", { email, password, email_confirm: true });
  if (cuenta.status < 200 || cuenta.status >= 300) throw new Error(`No se pudo crear la cuenta Auth local de prueba (${cuenta.status}).`);
  const id = cadena(cuenta.json?.id, "Auth user id");
  ids.auth.add(id);
  const perfil = await rest("servicio", "POST", "admin_profiles", {
    id,
    email,
    full_name: `Admin ${etiqueta}`,
    role_id: roleId,
    is_active: true,
    must_change_password: false,
  });
  if (perfil.status >= 300) throw new Error(`No se pudo crear el perfil Superadministrador local (${perfil.status}); Auth queda registrado para limpieza.`);
  ids.perfiles.add(id);
  return { id, email, password, roleId };
}

export async function loginAdminE2e(page: Page, admin: AdminE2e): Promise<void> {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Contraseña").fill(admin.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/admin");
}

/** Limpia únicamente las IDs anotadas en memoria por esta corrida y comprueba cada eliminación. */
export async function limpiarAdminsE2e(): Promise<void> {
  exigirSupabaseLocal();
  const actores = [...ids.auth];
  const entidades = [...ids.roles, ...ids.perfiles];
  await registrarAuditoriaE2e(actores, entidades);

  if (ids.auditoria.size) {
    const filtro = `in.(${[...ids.auditoria].join(",")})`;
    const borrado = await rest("servicio", "DELETE", `audit_logs?id=${filtro}`);
    if (borrado.status < 200 || borrado.status >= 300) throw new Error(`No se pudo borrar la auditoría de prueba (${borrado.status}).`);
    const restante = await rest("servicio", "GET", `audit_logs?select=id&id=${filtro}`);
    if (restante.status !== 200 || filas(restante.json).length) throw new Error("Quedó auditoría propia después de la limpieza.");
    ids.auditoria.clear();
  }

  for (const id of ids.perfiles) {
    const borrado = await rest("servicio", "DELETE", `admin_profiles?id=eq.${encodeURIComponent(id)}`);
    if (borrado.status < 200 || borrado.status >= 300) throw new Error(`No se pudo borrar el perfil de prueba (${borrado.status}).`);
    const restante = await rest("servicio", "GET", `admin_profiles?select=id&id=eq.${encodeURIComponent(id)}`);
    if (restante.status !== 200 || filas(restante.json).length) throw new Error(`Quedó el perfil propio ${id} después de la limpieza.`);
    ids.perfiles.delete(id);
  }
  for (const id of ids.auth) await borrarAuthRegistrado(id);

  for (const id of ids.roles) {
    const permisos = await rest("servicio", "DELETE", `role_permissions?role_id=eq.${encodeURIComponent(id)}`);
    if (permisos.status < 200 || permisos.status >= 300) throw new Error(`No se pudieron borrar permisos del rol propio (${permisos.status}).`);
    const borrado = await rest("servicio", "DELETE", `roles?id=eq.${encodeURIComponent(id)}`);
    if (borrado.status < 200 || borrado.status >= 300) throw new Error(`No se pudo borrar el rol propio (${borrado.status}).`);
    const restante = await rest("servicio", "GET", `roles?select=id&id=eq.${encodeURIComponent(id)}`);
    if (restante.status !== 200 || filas(restante.json).length) throw new Error(`Quedó el rol propio ${id} después de la limpieza.`);
    ids.roles.delete(id);
  }
}

/** Crea Auth sin perfil; ambas IDs se registran para limpieza. */
export async function crearAuthSinPerfilE2e(): Promise<{ id: string; email: string; password: string }> {
  exigirSupabaseLocal();
  const email = emailE2e("sin-perfil");
  const password = randomBytes(24).toString("base64url");
  const creado = await authAdmin("POST", "", { email, password, email_confirm: true });
  if (creado.status < 200 || creado.status >= 300) throw new Error(`No se pudo crear la cuenta Auth local de prueba (${creado.status}).`);
  const id = cadena(creado.json?.id, "Auth user id");
  ids.auth.add(id);
  return { id, email, password };
}

/** Lee todas las páginas de Auth local y devuelve solo IDs que coincidan con el email consultado. */
export async function idsAuthPorEmailE2e(email: string): Promise<Set<string>> {
  exigirSupabaseLocal();
  const porPagina = 100;
  let pagina = 1;
  const encontrados = new Set<string>();
  while (true) {
    const respuesta = await authAdmin("GET", `?page=${pagina}&per_page=${porPagina}`);
    if (respuesta.status !== 200 || !respuesta.json || !Array.isArray(respuesta.json.users)) {
      throw new Error(`No se pudo leer la página ${pagina} de usuarios Auth locales (${respuesta.status}).`);
    }
    const usuarios = filas(respuesta.json.users);
    for (const usuario of usuarios) {
      if (typeof usuario.email === "string" && usuario.email.toLocaleLowerCase("en-US") === email.toLocaleLowerCase("en-US")) {
        if (typeof usuario.id !== "string") throw new Error("La página Auth local contiene una coincidencia sin ID.");
        encontrados.add(usuario.id);
      }
    }
    if (typeof respuesta.json.total === "number") {
      if (pagina * porPagina >= respuesta.json.total) break;
    } else if (usuarios.length < porPagina) {
      break;
    }
    pagina += 1;
  }
  return encontrados;
}

/** Borra una cuenta Auth y la quita del registro solo después de confirmar que ya no existe. */
export async function borrarAuthE2e(id: string): Promise<void> {
  if (!ids.auth.has(id)) throw new Error("Se rechazó limpiar una cuenta Auth que no creó esta corrida.");
  await borrarAuthRegistrado(id);
}

export type ServerActionCapturada = { url: string; headers: Record<string, string>; body: string };

function esAccion(peticion: Request): boolean {
  return peticion.method() === "POST" && Boolean(peticion.headers()["next-action"]);
}

/** Captura y aborta un POST genuino del formulario autorizado para reutilizar su contrato en un actor restringido. */
export async function capturarServerAction(page: Page, enviarFormulario: () => Promise<void>): Promise<ServerActionCapturada> {
  let capturada: ServerActionCapturada | undefined;
  await page.route("**/*", async (route) => {
    const peticion = route.request();
    if (!capturada && esAccion(peticion)) {
      const body = peticion.postData();
      if (body) {
        const headers = await peticion.allHeaders();
        capturada = {
          url: peticion.url(),
          body,
          headers: Object.fromEntries(Object.entries(headers).filter(([nombre]) => !["cookie", "host", "content-length", "connection", "accept-encoding"].includes(nombre))),
        };
        await route.abort();
        return;
      }
    }
    await route.continue();
  });
  await enviarFormulario();
  await page.unrouteAll({ behavior: "wait" });
  if (!capturada) throw new Error("El formulario autorizado no emitió un POST de Server Action capturable.");
  return capturada;
}

/** Reenvía la petición genuina con el contexto/cookies del actor bajo prueba y solo cambia el cuerpo indicado. */
export async function enviarServerAction(page: Page, captura: ServerActionCapturada, body: string): Promise<{ status: number; text: string }> {
  const response = await page.context().request.post(captura.url, { headers: captura.headers, data: body });
  return { status: response.status(), text: await response.text() };
}
