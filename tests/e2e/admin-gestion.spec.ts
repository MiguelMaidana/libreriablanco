import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  capturarServerAction,
  crearAdminConPermisosE2e,
  crearAdminE2e,
  crearRolE2e,
  crearSuperAdminE2e,
  enviarServerAction,
  idsAuthPorEmailE2e,
  limpiarAdminsE2e,
  loginAdminE2e,
  registrarAuditoriaE2e,
  registrarPerfilE2e,
  registrarRolE2e,
  type AdminE2e,
} from "./helpers/admin";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const FULL_USERS = ["VIEW", "CREATE", "EDIT", "DELETE"].map((action) => ({ module: "USERS_ROLES", action }));
const ADMIN_A_PERMISOS = [...FULL_USERS, { module: "PRODUCTS", action: "VIEW" }, { module: "ORDERS", action: "VIEW" }];
const PERMISOS_B = [
  { module: "PRODUCTS", action: "VIEW" },
  { module: "ORDERS", action: "VIEW" },
  { module: "CUSTOMERS", action: "VIEW" },
];
const PERMISOS_C = [{ module: "PRODUCTS", action: "VIEW" }];

let admin: AdminE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  admin = await crearAdminE2e("gestion");
});

test.beforeEach(async () => {
  const accesoNormal = await rest("servicio", "PATCH", `admin_profiles?id=eq.${admin.id}`, { must_change_password: false });
  expect(accesoNormal.status).toBeLessThan(300);
});

test.afterAll(async () => {
  await limpiarAdminsE2e();
});

async function crearRolPorUi(page: Page, nombre: string, permisos: readonly string[] = []): Promise<string> {
  await page.goto("/admin/roles/nuevo");
  await page.getByLabel("Nombre del rol").fill(nombre);
  for (const codigo of permisos) {
    const [modulo, accion] = codigo.split(":");
    await page.getByRole("group", { name: moduloEtiqueta(modulo) }).getByLabel(accionEtiqueta(accion)).check();
  }
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.waitForURL(/\/admin\/roles\?aviso=rol-creado/);
  const rol = await rest("servicio", "GET", `roles?select=id&id=eq.${await buscarRolId(nombre)}`);
  expect(rol.status).toBe(200);
  const id = filaId(rol.json);
  await registrarRolE2e(id);
  await registrarAuditoriaE2e([admin.id], [id]);
  return id;
}

function moduloEtiqueta(modulo: string): string {
  const etiquetas: Record<string, string> = { PRODUCTS: "Productos", ORDERS: "Pedidos", CUSTOMERS: "Clientes", USERS_ROLES: "Usuarios y roles" };
  return etiquetas[modulo] ?? modulo;
}

function accionEtiqueta(accion: string): string {
  const etiquetas: Record<string, string> = { VIEW: "Ver", CREATE: "Crear", EDIT: "Editar", DELETE: "Eliminar" };
  return etiquetas[accion] ?? accion;
}

async function buscarRolId(nombre: string): Promise<string> {
  const roles = await rest("servicio", "GET", `roles?select=id,name&name=eq.${encodeURIComponent(nombre)}`);
  expect(roles.status).toBe(200);
  return filaId(roles.json);
}

function filaId(json: unknown): string {
  if (!Array.isArray(json) || typeof json[0]?.id !== "string") throw new Error("No se encontró la fila local de prueba.");
  return json[0].id;
}

async function permisosDeRol(roleId: string): Promise<Set<string>> {
  const asignados = await rest("servicio", "GET", `role_permissions?select=permission_id&role_id=eq.${roleId}`);
  expect(asignados.status).toBe(200);
  const ids = new Set((asignados.json as { permission_id: string }[]).map((fila) => fila.permission_id));
  const catalogo = await rest("servicio", "GET", "permissions?select=id,module,action");
  expect(catalogo.status).toBe(200);
  return new Set((catalogo.json as { id: string; module: string; action: string }[]).filter((fila) => ids.has(fila.id)).map((fila) => `${fila.module}:${fila.action}`));
}

async function cantidadAuditoria(actorId: string): Promise<number> {
  const filas = await rest("servicio", "GET", `audit_logs?select=id&admin_user_id=eq.${actorId}`);
  expect(filas.status).toBe(200);
  return Array.isArray(filas.json) ? filas.json.length : 0;
}

async function usuarioPorEmail(email: string): Promise<{ id: string; is_active: boolean; role_id: string; full_name: string }> {
  const respuesta = await rest("servicio", "GET", `admin_profiles?select=id,is_active,role_id,full_name,email&email=eq.${encodeURIComponent(email)}`);
  expect(respuesta.status).toBe(200);
  if (!Array.isArray(respuesta.json) || typeof respuesta.json[0]?.id !== "string") throw new Error("No se encontró el perfil local de prueba.");
  return respuesta.json[0] as { id: string; is_active: boolean; role_id: string; full_name: string };
}

async function crearUsuarioPorUi(page: Page, nombre: string, email: string, roleName: string, contrasena = randomBytes(18).toString("base64url")): Promise<string> {
  await page.goto("/admin/usuarios/nuevo");
  await page.getByLabel("Nombre", { exact: true }).fill(nombre);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleName });
  await page.getByLabel("Contraseña temporal").fill(contrasena);
  await page.getByRole("button", { name: "Crear usuario" }).click();
  await expect(page.getByRole("status")).toContainText("Usuario creado");
  const usuario = await usuarioPorEmail(email);
  await registrarPerfilE2e(usuario.id);
  await registrarAuditoriaE2e([admin.id], [usuario.id]);
  return usuario.id;
}

async function capturarCrearRol(page: Page, nombre: string, permisos: readonly string[] = []): Promise<Awaited<ReturnType<typeof capturarServerAction>>> {
  await page.goto("/admin/roles/nuevo");
  await page.getByLabel("Nombre del rol").fill(nombre);
  for (const codigo of permisos) {
    const [modulo, accion] = codigo.split(":");
    await page.getByRole("group", { name: moduloEtiqueta(modulo) }).getByLabel(accionEtiqueta(accion)).check();
  }
  return capturarServerAction(page, () => page.getByRole("button", { name: "Guardar cambios" }).click());
}

async function capturarEditarRol(page: Page, roleId: string, nombre: string, permiso?: { codigo: string; habilitado: boolean }): Promise<Awaited<ReturnType<typeof capturarServerAction>>> {
  await page.goto(`/admin/roles/${roleId}`);
  await page.getByLabel("Nombre del rol").fill(nombre);
  if (permiso) {
    const [modulo, accion] = permiso.codigo.split(":");
    const casilla = page.getByRole("group", { name: moduloEtiqueta(modulo) }).getByLabel(accionEtiqueta(accion));
    if (permiso.habilitado) await casilla.check();
    else await casilla.uncheck();
  }
  return capturarServerAction(page, () => page.getByRole("button", { name: "Guardar cambios" }).click());
}

async function capturarEstadoRol(page: Page, roleId: string, activo: boolean): Promise<Awaited<ReturnType<typeof capturarServerAction>>> {
  await page.goto(`/admin/roles/${roleId}`);
  if (activo) {
    await page.getByRole("button", { name: "Deshabilitar" }).click();
    return capturarServerAction(page, () => page.getByRole("button", { name: "Sí, deshabilitar" }).click());
  }
  return capturarServerAction(page, () => page.getByRole("button", { name: /Rehabilitar/ }).click());
}

async function capturarCrearUsuario(page: Page, nombre: string, email: string, roleName: string): Promise<Awaited<ReturnType<typeof capturarServerAction>>> {
  await page.goto("/admin/usuarios/nuevo");
  await page.getByLabel("Nombre", { exact: true }).fill(nombre);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleName });
  await page.getByLabel("Contraseña temporal").fill(randomBytes(18).toString("base64url"));
  return capturarServerAction(page, () => page.getByRole("button", { name: "Crear usuario" }).click());
}

async function capturarEditarUsuario(page: Page, userId: string, nombre: string, roleName?: string): Promise<Awaited<ReturnType<typeof capturarServerAction>>> {
  await page.goto(`/admin/usuarios/${userId}`);
  await page.getByLabel("Nombre", { exact: true }).fill(nombre);
  if (roleName) await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleName });
  return capturarServerAction(page, () => page.getByRole("button", { name: "Guardar cambios" }).click());
}

async function capturarEstadoUsuario(page: Page, userId: string, activo: boolean): Promise<Awaited<ReturnType<typeof capturarServerAction>>> {
  await page.goto(`/admin/usuarios/${userId}`);
  if (activo) {
    await page.getByRole("button", { name: "Deshabilitar" }).click();
    return capturarServerAction(page, () => page.getByRole("button", { name: "Sí, deshabilitar" }).click());
  }
  return capturarServerAction(page, () => page.getByRole("button", { name: "Rehabilitar", exact: true }).click());
}

async function snapshotPerfil(id: string): Promise<unknown> {
  const respuesta = await rest("servicio", "GET", `admin_profiles?select=id,email,full_name,role_id,is_active,must_change_password&id=eq.${id}`);
  expect(respuesta.status).toBe(200);
  return respuesta.json;
}

async function esperarAuditoria(actorId: string, entityId: string, action: string, anterior: number): Promise<{ before: unknown; after: unknown }> {
  expect(await cantidadAuditoria(actorId)).toBe(anterior + 1);
  const respuesta = await rest("servicio", "GET", `audit_logs?select=id,admin_user_id,entity_type,entity_id,action,before,after&admin_user_id=eq.${actorId}&entity_id=eq.${entityId}&action=eq.${action}&order=id.desc&limit=1`);
  expect(respuesta.status).toBe(200);
  expect(respuesta.json).toHaveLength(1);
  const fila = (respuesta.json as { admin_user_id: string; entity_type: string; entity_id: string; action: string; before: unknown; after: unknown }[])[0];
  expect(fila).toMatchObject({ admin_user_id: actorId, entity_type: action.startsWith("ROLE_") ? "ROLE" : "ADMIN_USER", entity_id: entityId, action });
  if (action.endsWith("_CREATE")) expect(fila.before).toBeNull();
  else expect(fila.before).not.toBeNull();
  expect(fila.after).not.toBeNull();
  return fila;
}

test("CA-07 a CA-09: editar implica Ver, normaliza permisos y rechaza un nombre repetido", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const nombreRol = `E2E matriz ${randomBytes(5).toString("hex")}`;
  const roleId = await crearRolPorUi(page, nombreRol, ["PRODUCTS:EDIT"]);
  const permisos = await permisosDeRol(roleId);
  expect(permisos).toEqual(new Set(["PRODUCTS:VIEW", "PRODUCTS:EDIT"]));

  await page.goto("/admin/roles/nuevo");
  await page.getByLabel("Nombre del rol").fill(`  ${nombreRol.toLocaleUpperCase("es-AR")}  `);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText(/ya existe|repetido/i)).toBeVisible();
  const roles = await rest("servicio", "GET", `roles?select=id&name=eq.${encodeURIComponent(nombreRol)}`);
  expect(roles.status).toBe(200);
  expect(roles.json).toHaveLength(1);
});

test("CA-10: no deshabilita roles con usuarios activos; un rol vacío se deshabilita y rehabilita", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const nombreRol = `E2E con usuario ${randomBytes(5).toString("hex")}`;
  const roleId = await crearRolPorUi(page, nombreRol, ["PRODUCTS:VIEW"]);
  const email = `miembro-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const userId = await crearUsuarioPorUi(page, "Miembro de prueba", email, nombreRol);

  await page.goto(`/admin/roles/${roleId}`);
  const auditoriaAntes = await cantidadAuditoria(admin.id);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
  await expect(page.getByTestId(`acciones-rol-${roleId}`).getByRole("alert")).toContainText("Primero pasá a estos usuarios a otro rol");
  const rolBloqueado = await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleId}`);
  expect(rolBloqueado.json).toMatchObject([{ is_active: true }]);
  expect(await cantidadAuditoria(admin.id)).toBe(auditoriaAntes);

  await page.goto(`/admin/usuarios/${userId}`);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
  await expect.poll(async () => (await usuarioPorEmail(email)).is_active).toBe(false);
  await page.goto(`/admin/roles/${roleId}`);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
  await expect.poll(async () => {
    const estado = await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleId}`);
    return (estado.json as { is_active: boolean }[])[0]?.is_active;
  }).toBe(false);
  await page.getByRole("button", { name: `Rehabilitar el rol ${nombreRol}` }).click();
  await expect.poll(async () => {
    const estado = await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleId}`);
    return (estado.json as { is_active: boolean }[])[0]?.is_active;
  }).toBe(true);
  await registrarAuditoriaE2e([admin.id], [roleId, userId]);
});

test("CA-11 a CA-13: alta duplicada no crea perfil; edición conserva email y registra auditoría", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const roleName = `E2E usuarios ${randomBytes(5).toString("hex")}`;
  const roleId = await crearRolPorUi(page, roleName, ["PRODUCTS:VIEW"]);
  const email = `alta-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const userId = await crearUsuarioPorUi(page, "Nombre inicial", email, roleName);
  const antes = await cantidadAuditoria(admin.id);

  await page.goto("/admin/usuarios/nuevo");
  await page.getByLabel("Nombre", { exact: true }).fill("Duplicado");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleName });
  await page.getByLabel("Contraseña temporal").fill(randomBytes(18).toString("base64url"));
  await page.getByRole("button", { name: "Crear usuario" }).click();
  await expect(page.getByText("Ya existe un usuario con ese email")).toBeVisible();
  const duplicados = await rest("servicio", "GET", `admin_profiles?select=id&email=eq.${encodeURIComponent(email)}`);
  expect(duplicados.json).toHaveLength(1);
  expect(await cantidadAuditoria(admin.id)).toBe(antes);

  await page.goto(`/admin/usuarios/${userId}`);
  await page.getByLabel("Nombre", { exact: true }).fill("Nombre actualizado");
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleName });
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect.poll(async () => (await usuarioPorEmail(email)).full_name).toBe("Nombre actualizado");
  const actualizado = await usuarioPorEmail(email);
  expect(actualizado.role_id).toBe(roleId);
  expect(await cantidadAuditoria(admin.id)).toBe(antes + 1);
  await registrarAuditoriaE2e([admin.id], [roleId, userId]);
});

test("CA-14 a CA-18: controles ocultos no sustituyen autorización; la acción directa rechaza y no audita", async ({ browser, page }) => {
  const roleObjetivo = await crearRolE2e(`E2E objetivo ${randomBytes(5).toString("hex")}`, PERMISOS_C);
  const actor = await crearAdminConPermisosE2e("solo-productos", PERMISOS_C);
  const actorSoloVer = await crearAdminConPermisosE2e("solo-ver", [{ module: "USERS_ROLES", action: "VIEW" }]);
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, admin);
    await fuente.goto(`/admin/roles/${roleObjetivo}`);
    await fuente.getByLabel("Nombre del rol").fill(`E2E objetivo actualizado ${randomBytes(4).toString("hex")}`);
    const captura = await capturarServerAction(fuente, () => fuente.getByRole("button", { name: "Guardar cambios" }).click());

    await loginAdminE2e(page, actor);
    await page.goto("/admin/roles");
    await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();
    const auditAntes = await cantidadAuditoria(actor.id);
    const datosAntes = await rest("servicio", "GET", `roles?select=name,id&id=eq.${roleObjetivo}`);
    const respuesta = await enviarServerAction(page, captura, captura.body);
    expect(respuesta.status).toBe(200);
    expect(respuesta.text).toContain("No tenés permiso para hacer esto.");
    const datosDespues = await rest("servicio", "GET", `roles?select=name,id&id=eq.${roleObjetivo}`);
    expect(datosDespues.json).toEqual(datosAntes.json);
    expect(await cantidadAuditoria(actor.id)).toBe(auditAntes);

    await page.goto("/admin/usuarios");
    await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/admin/login");
    await loginAdminE2e(page, actorSoloVer);
    await page.goto("/admin/roles");
    await expect(page.getByRole("link", { name: new RegExp(`Ver el rol E2E objetivo`) })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Editar el rol E2E objetivo`) })).toHaveCount(0);
    await page.goto(`/admin/roles/${roleObjetivo}`);
    await expect(page.getByText("Podés ver este rol, pero no modificarlo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    const auditVerAntes = await cantidadAuditoria(actorSoloVer.id);
    const respuestaVer = await enviarServerAction(page, captura, captura.body);
    expect(respuestaVer.status).toBe(200);
    expect(respuestaVer.text).toContain("No tenés permiso para hacer esto.");
    expect(await cantidadAuditoria(actorSoloVer.id)).toBe(auditVerAntes);
    await registrarAuditoriaE2e([actor.id, actorSoloVer.id], [roleObjetivo]);
  } finally {
    await fuente.close();
  }
});

test("CA-19 y CA-31(g): roles B/C, superadministrador protegido y formulario obsoleto rechazado", async ({ browser, page }) => {
  const adminA = await crearAdminConPermisosE2e("actor-a", ADMIN_A_PERMISOS);
  const adminB = await crearAdminConPermisosE2e("actor-b", PERMISOS_B);
  const adminC = await crearAdminConPermisosE2e("actor-c", PERMISOS_C);
  const superA = await crearSuperAdminE2e("super-a");
  const superB = await crearSuperAdminE2e("super-b");
  const roleC = adminC.roleId;
  const nombreRoleStale = `E2E rol obsoleto ${randomBytes(4).toString("hex")}`;
  const roleStale = await crearRolE2e(nombreRoleStale, [
    { module: "PRODUCTS", action: "VIEW" },
    { module: "ORDERS", action: "VIEW" },
  ]);
  const saPage = await browser.newPage();
  try {
    await loginAdminE2e(page, adminA);
    await page.goto("/admin/roles");
    await expect(page.getByRole("link", { name: new RegExp(`Ver el rol E2E actor-b`) })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Editar el rol E2E actor-c`) })).toBeVisible();
    await expect(page.getByRole("link", { name: /Editar el rol Superadministrador/i })).toHaveCount(0);
    await page.goto("/admin/usuarios");
    await expect(page.getByRole("link", { name: /Ver a Admin actor-b/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Editar a Admin actor-b/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Editar a Admin actor-c/ })).toBeVisible();

    await page.goto(`/admin/roles/${roleStale}`);
    await page.getByLabel("Nombre del rol").fill("E2E C con pedidos");
    const stale = await capturarServerAction(page, () => page.getByRole("button", { name: "Guardar cambios" }).click());

    await loginAdminE2e(saPage, superA);
    await saPage.goto(`/admin/roles/${adminA.roleId}`);
    await saPage.getByRole("group", { name: "Pedidos" }).getByLabel("Ver").uncheck();
    const auditoriaSuperAntes = await cantidadAuditoria(superA.id);
    await saPage.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(async () => (await permisosDeRol(adminA.roleId)).has("ORDERS:VIEW")).toBe(false);
    expect(await cantidadAuditoria(superA.id)).toBe(auditoriaSuperAntes + 1);
    const auditAntes = await cantidadAuditoria(adminA.id);
    const respuesta = await enviarServerAction(page, stale, stale.body);
    expect(respuesta.status).toBe(200);
    expect(respuesta.text).toContain("Ese rol tiene permisos que vos no tenés, así que no podés usarlo ni modificarlo.");
    const roleAntes = await rest("servicio", "GET", `roles?select=name&id=eq.${roleStale}`);
    expect(roleAntes.json).toEqual([{ name: nombreRoleStale }]);
    expect(await cantidadAuditoria(adminA.id)).toBe(auditAntes);
    await registrarAuditoriaE2e([adminA.id, superA.id, adminB.id, adminC.id, superB.id], [adminA.roleId, roleC, adminB.roleId, adminC.roleId, roleStale]);

    await page.goto(`/admin/usuarios/${superA.id}`);
    await expect(page.getByRole("heading", { name: "Usuario" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await expect(page.getByLabel("Rol", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Ver a este usuario")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Editar a Admin super-a/ })).toHaveCount(0);

    await saPage.goto(`/admin/roles/${adminA.roleId}`);
    await saPage.getByLabel("Nombre del rol").fill(`E2E actor-a actualizado ${randomBytes(4).toString("hex")}`);
    const ownRoleAction = await capturarServerAction(saPage, () => saPage.getByRole("button", { name: "Guardar cambios" }).click());
    const propiasAntes = await cantidadAuditoria(adminA.id);
    const rechazoPropio = await enviarServerAction(page, ownRoleAction, ownRoleAction.body);
    expect(rechazoPropio.status).toBe(200);
    expect(rechazoPropio.text).toContain("No podés hacer esto sobre vos mismo ni sobre tu propio rol.");
    expect(await cantidadAuditoria(adminA.id)).toBe(propiasAntes);

    await saPage.goto(`/admin/roles/${adminA.roleId}`);
    await saPage.getByLabel("Nombre del rol").fill(`E2E actor-a sistema ${randomBytes(4).toString("hex")}`);
    const capturaSistema = await capturarServerAction(saPage, () => saPage.getByRole("button", { name: "Guardar cambios" }).click());
    const nombreAntes = await rest("servicio", "GET", `roles?select=id,name&id=eq.${superA.roleId}`);
    const permisosAntes = await permisosDeRol(superA.roleId);
    const auditoriaSAAntes = await cantidadAuditoria(superA.id);
    const cuerpoSistema = capturaSistema.body.replace(adminA.roleId, superA.roleId);
    expect(cuerpoSistema).not.toBe(capturaSistema.body);
    const rechazoSistema = await enviarServerAction(saPage, capturaSistema, cuerpoSistema);
    expect(rechazoSistema.status).toBe(200);
    expect(rechazoSistema.text).toContain("El rol Superadministrador no se puede modificar ni deshabilitar.");
    const nombreDespues = await rest("servicio", "GET", `roles?select=id,name&id=eq.${superA.roleId}`);
    expect(nombreDespues.json).toEqual(nombreAntes.json);
    expect(await permisosDeRol(superA.roleId)).toEqual(permisosAntes);
    expect(await cantidadAuditoria(superA.id)).toBe(auditoriaSAAntes);
    await registrarAuditoriaE2e([superA.id], [superA.roleId]);
    expect(superA.id).not.toBe(superB.id);
  } finally {
    await saPage.close();
  }
});

test("CA-07/09: rol creado inicia sin usuarios y el rol sistema es de solo lectura", async ({ browser, page }) => {
  const sa = await crearSuperAdminE2e("p01-sa");
  await loginAdminE2e(page, sa);
  const nombre = `E2E P01 ${randomBytes(5).toString("hex")}`;
  const rolId = await crearRolPorUi(page, nombre, ["PRODUCTS:VIEW"]);
  await page.goto(`/admin/roles/${rolId}`);
  await expect(page.getByText("Usuarios activos con este rol: 0")).toBeVisible();

  const rolSistema = await rest("servicio", "GET", "roles?select=id,name,code,is_active&code=eq.SUPER_ADMIN");
  expect(rolSistema.status).toBe(200);
  const sistemaId = filaId(rolSistema.json);
  const estadoAntes = await rest("servicio", "GET", `roles?select=id,name,code,is_active&id=eq.${sistemaId}`);
  const permisosAntes = await permisosDeRol(sistemaId);
  const auditoriaAntes = await cantidadAuditoria(sa.id);
  await page.goto(`/admin/roles/${sistemaId}`);
  await expect(page.getByText("El rol Superadministrador tiene todos los permisos y no se puede modificar ni deshabilitar.")).toBeVisible();
  await expect(page.getByLabel("Nombre del rol")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
  const casillas = page.getByRole("checkbox");
  await expect(casillas).toHaveCount(33); // 7 módulos x 4 + Pedidos: Devolución + Facturación Ver y Emitir + Quejas Ver y Editar
  expect(await casillas.evaluateAll((elementos) => elementos.every((elemento) => (elemento as HTMLInputElement).checked && (elemento as HTMLInputElement).disabled))).toBe(true);

  await page.goto(`/admin/roles/${rolId}`);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  const captura = await capturarServerAction(page, () => page.getByRole("button", { name: "Sí, deshabilitar" }).click());
  const cuerpo = captura.body.replaceAll(rolId, sistemaId);
  expect(cuerpo).not.toBe(captura.body);
  const rechazo = await enviarServerAction(page, captura, cuerpo);
  expect(rechazo.status).toBe(200);
  expect(rechazo.text).toContain("El rol Superadministrador no se puede modificar ni deshabilitar.");
  const estadoDespues = await rest("servicio", "GET", `roles?select=id,name,code,is_active&id=eq.${sistemaId}`);
  expect(estadoDespues.json).toEqual(estadoAntes.json);
  expect(await permisosDeRol(sistemaId)).toEqual(permisosAntes);
  expect(await cantidadAuditoria(sa.id)).toBe(auditoriaAntes);
  await registrarAuditoriaE2e([sa.id], [rolId]);
});

test("CA-10: rol con usuarios identifica bloqueantes y deshabilitado no es asignable", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const nombreRol = `E2E P02 ${randomBytes(5).toString("hex")}`;
  const roleId = await crearRolPorUi(page, nombreRol, ["PRODUCTS:VIEW"]);
  const email = `p02-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const userId = await crearUsuarioPorUi(page, "Bloqueante P02", email, nombreRol);
  let auditoriaAntes = await cantidadAuditoria(admin.id);
  await page.goto(`/admin/roles/${roleId}`);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
  const aviso = page.getByTestId(`acciones-rol-${roleId}`).getByRole("alert");
  await expect(aviso).toContainText("Primero pasá a estos usuarios a otro rol");
  await expect(aviso).toContainText("Bloqueante P02");
  await expect(page.getByRole("heading", { name: nombreRol })).toBeVisible();
  await expect(page.getByText("Activo", { exact: true })).toBeVisible();
  expect((await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleId}`)).json).toEqual([{ is_active: true }]);
  expect(await cantidadAuditoria(admin.id)).toBe(auditoriaAntes);

  await page.goto(`/admin/usuarios/${userId}`);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
  await expect.poll(async () => (await usuarioPorEmail(email)).is_active).toBe(false);
  expect(await cantidadAuditoria(admin.id)).toBe(++auditoriaAntes);

  await page.goto(`/admin/roles/${roleId}`);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
  await expect.poll(async () => (await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleId}`)).json).toEqual([{ is_active: false }]);
  expect(await cantidadAuditoria(admin.id)).toBe(++auditoriaAntes);
  await page.goto("/admin/usuarios/nuevo");
  await expect(page.getByLabel("Rol", { exact: true }).locator("option", { hasText: nombreRol })).toHaveCount(0);
  await page.goto(`/admin/roles/${roleId}`);
  await page.getByRole("button", { name: `Rehabilitar el rol ${nombreRol}` }).click();
  await expect.poll(async () => (await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleId}`)).json).toEqual([{ is_active: true }]);
  expect(await cantidadAuditoria(admin.id)).toBe(++auditoriaAntes);
  await page.goto("/admin/usuarios/nuevo");
  await expect(page.getByLabel("Rol", { exact: true }).locator("option", { hasText: nombreRol })).toHaveCount(1);
  await registrarAuditoriaE2e([admin.id], [roleId, userId]);
});

test("CA-11/12: usuario aparece activo, cambia de rol y conserva email sin alta Auth duplicada", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const roleName = `E2E P03 C ${randomBytes(5).toString("hex")}`;
  const roleOther = `E2E P03 D ${randomBytes(5).toString("hex")}`;
  const roleId = await crearRolPorUi(page, roleName, ["PRODUCTS:VIEW"]);
  const roleOtherId = await crearRolPorUi(page, roleOther, ["ORDERS:VIEW"]);
  const email = `p03-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const temporal = randomBytes(18).toString("base64url");
  await page.goto("/admin/usuarios/nuevo");
  await page.getByLabel("Nombre", { exact: true }).fill("Usuario P03 inicial");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleName });
  await page.getByLabel("Contraseña temporal").fill(temporal);
  await page.getByRole("button", { name: "Crear usuario" }).click();
  await expect(page.getByRole("status")).toHaveText(/Usuario creado\. Pasale la contraseña temporal a la persona por fuera del sistema/);
  const userId = (await usuarioPorEmail(email)).id;
  await registrarPerfilE2e(userId);
  await registrarAuditoriaE2e([admin.id], [userId]);
  await page.goto("/admin/usuarios");
  const fila = page.locator('tr[data-testid="fila-usuario"]').filter({ hasText: email });
  await expect(fila.getByText("Activo", { exact: true })).toBeVisible();
  await expect(fila).toContainText("Activo");
  const idsAntes = await idsAuthPorEmailE2e(email);
  expect(idsAntes).toEqual(new Set([userId]));
  const auditAntesAlta = await cantidadAuditoria(admin.id);
  await page.goto("/admin/usuarios/nuevo");
  await page.getByLabel("Nombre", { exact: true }).fill("Duplicado P03");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleName });
  await page.getByLabel("Contraseña temporal").fill(randomBytes(18).toString("base64url"));
  await page.getByRole("button", { name: "Crear usuario" }).click();
  await expect(page.getByText("Ya existe un usuario con ese email")).toBeVisible();
  const duplicados = await rest("servicio", "GET", `admin_profiles?select=id&email=eq.${encodeURIComponent(email)}`);
  expect(duplicados.status).toBe(200);
  expect(duplicados.json).toEqual([{ id: userId }]);
  expect(await idsAuthPorEmailE2e(email)).toEqual(idsAntes);
  expect(await cantidadAuditoria(admin.id)).toBe(auditAntesAlta);

  await page.goto(`/admin/usuarios/${userId}`);
  await expect(page.getByRole("heading", { name: "Editar usuario" })).toBeVisible();
  await expect(page.getByText(`${email} (no se puede cambiar)`)).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  await page.getByLabel("Nombre", { exact: true }).fill("Usuario P03 editado");
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: roleOther });
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect.poll(async () => (await usuarioPorEmail(email)).role_id).toBe(roleOtherId);
  const editCapture = await capturarServerAction(page, async () => {
    await page.getByLabel("Nombre", { exact: true }).fill("Usuario P03 email-forzado");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
  });
  const bodyConEmail = editCapture.body.replace(/("rolId"\s*:\s*"[^"]+")/, `$1,"email":"alterado-${randomBytes(4).toString("hex")}@e2e-admin.example"`);
  expect(bodyConEmail).not.toBe(editCapture.body);
  const emailForzado = await enviarServerAction(page, editCapture, bodyConEmail);
  expect(emailForzado.status).toBe(200);
  const actualizado = await usuarioPorEmail(email);
  expect(actualizado).toMatchObject({ id: userId, role_id: roleOtherId, full_name: "Usuario P03 email-forzado" });
  const emailPersistido = await rest("servicio", "GET", `admin_profiles?select=email&id=eq.${userId}`);
  expect(emailPersistido.json).toEqual([{ email }]);
  expect(await cantidadAuditoria(admin.id)).toBe(auditAntesAlta + 2);
  await registrarAuditoriaE2e([admin.id], [roleId, roleOtherId, userId]);
});

test("CA-06/13: temporal asignada por UI bloquea ingreso y acción ya abierta", async ({ browser, page }) => {
  const rolU = await crearRolE2e(`E2E P04 U ${randomBytes(5).toString("hex")}`, [
    { module: "USERS_ROLES", action: "VIEW" },
    { module: "USERS_ROLES", action: "EDIT" },
  ]);
  const rolUName = (await rest("servicio", "GET", `roles?select=name&id=eq.${rolU}`)).json as { name: string }[];
  const email = `p04-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const temporalInicial = randomBytes(18).toString("base64url");
  await loginAdminE2e(page, admin);
  const userId = await crearUsuarioPorUi(page, "Usuario P04", email, rolUName[0].name, temporalInicial);
  const prepararAccesoU = await rest("servicio", "PATCH", `admin_profiles?id=eq.${userId}`, { must_change_password: false });
  expect(prepararAccesoU.status).toBeLessThan(300);
  const temporalNueva = randomBytes(18).toString("base64url");
  const actorPage = await browser.newPage();
  const usuarioPage = await browser.newPage();
  try {
    await loginAdminE2e(usuarioPage, { id: userId, email, password: temporalInicial, roleId: rolU });
    await usuarioPage.goto(`/admin/usuarios/${userId}`);
    await expect(usuarioPage.getByRole("form", { name: "Editar usuario" })).toBeVisible();
    await usuarioPage.getByLabel("Nombre", { exact: true }).fill("Usuario P04 sin guardar");

    await loginAdminE2e(actorPage, admin);
    await actorPage.goto(`/admin/usuarios/${userId}`);
    await actorPage.getByRole("button", { name: "Asignar nueva contraseña temporal" }).click();
    await actorPage.locator('form[aria-label="Asignar nueva contraseña temporal"]').getByLabel("Nueva contraseña temporal").fill(temporalNueva);
    const auditAntes = await cantidadAuditoria(admin.id);
    await actorPage.getByRole("button", { name: "Guardar contraseña temporal" }).click();
    await expect(actorPage.getByTestId(`acciones-usuario-${userId}`).getByRole("status")).toContainText("Listo. Pasale la nueva contraseña temporal a la persona por fuera del sistema");
    await expect.poll(async () => (await rest("servicio", "GET", `admin_profiles?select=must_change_password&id=eq.${userId}`)).json).toEqual([{ must_change_password: true }]);
    expect(await cantidadAuditoria(admin.id)).toBe(auditAntes + 1);
    const auditoria = await rest("servicio", "GET", `audit_logs?select=before,after&admin_user_id=eq.${admin.id}&entity_id=eq.${userId}&action=eq.USER_TEMP_PASSWORD_SET`);
    expect(auditoria.status).toBe(200);
    expect(JSON.stringify(auditoria.json)).not.toContain(temporalNueva);
    expect(JSON.stringify(auditoria.json)).not.toMatch(/"(?:password|contrasena)"\s*:/i);

    const auditPendiente = await cantidadAuditoria(userId);
    await usuarioPage.getByRole("button", { name: "Guardar cambios" }).click();
    expect((await usuarioPorEmail(email)).full_name).toBe("Usuario P04");
    expect(await cantidadAuditoria(userId)).toBe(auditPendiente);

    await expect.poll(async () => new URL(usuarioPage.url()).pathname).toMatch(/^\/admin\/(?:login|cambiar-contrasena)$/);
    const rutaTrasAccion = new URL(usuarioPage.url()).pathname;
    if (rutaTrasAccion === "/admin/cambiar-contrasena") {
      await expect(usuarioPage.getByRole("heading", { name: "Elegí tu nueva contraseña" })).toBeVisible();
      await expect(usuarioPage.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
      await usuarioPage.goto("/admin/usuarios");
      await expect(usuarioPage).toHaveURL(/\/admin\/cambiar-contrasena$/);
    } else {
      expect(rutaTrasAccion).toBe("/admin/login");
      await usuarioPage.goto("/admin");
      await expect(usuarioPage).toHaveURL(/\/admin\/login$/);
      await usuarioPage.goto("/admin/login");
      await usuarioPage.getByLabel("Email").fill(email);
      await usuarioPage.getByLabel("Contraseña").fill(temporalNueva);
      await usuarioPage.getByRole("button", { name: "Ingresar" }).click();
      await expect(usuarioPage).toHaveURL(/\/admin\/cambiar-contrasena$/);
    }
    await expect(usuarioPage.getByRole("heading", { name: "Elegí tu nueva contraseña" })).toBeVisible();
    await expect(usuarioPage.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();

    const formularioCambio = usuarioPage.locator('form[aria-label="Elegir una nueva contraseña"]');
    await formularioCambio.getByLabel("Nueva contraseña", { exact: true }).fill(randomBytes(4).toString("hex"));
    await formularioCambio.getByLabel("Repetí la nueva contraseña", { exact: true }).fill(randomBytes(4).toString("hex"));
    await formularioCambio.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(formularioCambio.getByText(/al menos 8 caracteres/i)).toBeVisible();
    await formularioCambio.getByLabel("Nueva contraseña", { exact: true }).fill(temporalNueva);
    await formularioCambio.getByLabel("Repetí la nueva contraseña", { exact: true }).fill(`${temporalNueva}distinta`);
    await formularioCambio.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(formularioCambio.getByText("Las dos contraseñas tienen que ser iguales.")).toBeVisible();
    await formularioCambio.getByLabel("Nueva contraseña", { exact: true }).fill(temporalNueva);
    await formularioCambio.getByLabel("Repetí la nueva contraseña", { exact: true }).fill(temporalNueva);
    await formularioCambio.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(formularioCambio.getByText("La contraseña nueva tiene que ser distinta de la temporal.")).toBeVisible();

    const nueva = randomBytes(24).toString("base64url");
    await formularioCambio.getByLabel("Nueva contraseña", { exact: true }).fill(nueva);
    await formularioCambio.getByLabel("Repetí la nueva contraseña", { exact: true }).fill(nueva);
    await formularioCambio.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(usuarioPage).toHaveURL(/\/admin(?:\?.*)?$/);
    await expect.poll(async () => (await rest("servicio", "GET", `admin_profiles?select=must_change_password&id=eq.${userId}`)).json).toEqual([{ must_change_password: false }]);
    await usuarioPage.getByRole("button", { name: "Cerrar sesión" }).click();
    await usuarioPage.waitForURL("**/admin/login");
    await loginAdminE2e(usuarioPage, { id: userId, email, password: nueva, roleId: rolU });
    await expect(usuarioPage.getByRole("heading", { name: "Hola, Usuario P04" })).toBeVisible();
  } finally {
    await actorPage.close();
    await usuarioPage.close();
    await registrarAuditoriaE2e([admin.id, userId], [rolU, userId]);
  }
});

test("CA-14: propio perfil no permite cambiar rol deshabilitar ni asignar temporal", async ({ browser, page }) => {
  const actor = await crearAdminConPermisosE2e("p05-actor", ADMIN_A_PERMISOS);
  const otroRol = await crearRolE2e(`E2E P05 destino ${randomBytes(4).toString("hex")}`, PERMISOS_C);
  const sa = await crearSuperAdminE2e("p05-sa");
  const otroRolNombre = (await rest("servicio", "GET", `roles?select=name&id=eq.${otroRol}`)).json as { name: string }[];
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, sa);
    await fuente.goto(`/admin/usuarios/${actor.id}`);
    await expect(fuente.getByRole("heading", { name: "Editar usuario" })).toBeVisible();
    await expect(fuente.getByLabel("Nombre", { exact: true })).toBeEditable();
    await fuente.getByLabel("Rol", { exact: true }).selectOption({ label: otroRolNombre[0].name });
    const roleCapture = await capturarServerAction(fuente, async () => {
      await fuente.getByRole("button", { name: "Guardar cambios" }).click();
    });
    await fuente.goto(`/admin/usuarios/${actor.id}`);
    await fuente.getByRole("button", { name: "Deshabilitar" }).click();
    const stateCapture = await capturarServerAction(fuente, () => fuente.getByRole("button", { name: "Sí, deshabilitar" }).click());
    await fuente.goto(`/admin/usuarios/${actor.id}`);
    await fuente.getByRole("button", { name: "Asignar nueva contraseña temporal" }).click();
    await fuente.locator('form[aria-label="Asignar nueva contraseña temporal"]').getByLabel("Nueva contraseña temporal").fill(randomBytes(20).toString("base64url"));
    const tempCapture = await capturarServerAction(fuente, () => fuente.getByRole("button", { name: "Guardar contraseña temporal" }).click());

    const perfilAntes = await rest("servicio", "GET", `admin_profiles?select=id,email,full_name,role_id,is_active,must_change_password&id=eq.${actor.id}`);
    const authAntes = await idsAuthPorEmailE2e(actor.email);
    const auditoriaAntes = await cantidadAuditoria(actor.id);
    await loginAdminE2e(page, actor);
    await page.goto(`/admin/usuarios/${actor.id}`);
    await expect(page.getByLabel("Nombre", { exact: true })).toBeEditable();
    await expect(page.getByLabel("Rol", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Asignar nueva contraseña temporal" })).toHaveCount(0);
    for (const captura of [roleCapture, stateCapture, tempCapture]) {
      const rechazo = await enviarServerAction(page, captura, captura.body);
      expect(rechazo.status).toBe(200);
      expect(rechazo.text).toContain("No podés hacer esto sobre vos mismo ni sobre tu propio rol.");
      expect((await rest("servicio", "GET", `admin_profiles?select=id,email,full_name,role_id,is_active,must_change_password&id=eq.${actor.id}`)).json).toEqual(perfilAntes.json);
      expect(await idsAuthPorEmailE2e(actor.email)).toEqual(authAntes);
      expect(await cantidadAuditoria(actor.id)).toBe(auditoriaAntes);
    }
    await registrarAuditoriaE2e([actor.id, sa.id], [actor.roleId, otroRol, actor.id]);
  } finally {
    await fuente.close();
  }
});

test("CA-15: con dos superadministradores uno deshabilita al otro", async ({ page }) => {
  const sa1 = await crearSuperAdminE2e("p06-sa1");
  const sa2 = await crearSuperAdminE2e("p06-sa2");
  await loginAdminE2e(page, sa1);
  await page.goto(`/admin/usuarios/${sa2.id}`);
  const antes = await cantidadAuditoria(sa1.id);
  await page.getByRole("button", { name: "Deshabilitar" }).click();
  await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
  await expect.poll(async () => (await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${sa2.id}`)).json).toEqual([{ is_active: false }]);
  expect(await cantidadAuditoria(sa1.id)).toBe(antes + 1);
  expect((await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${sa1.id}`)).json).toEqual([{ is_active: true }]);
  expect(await idsAuthPorEmailE2e(sa2.email)).toEqual(new Set([sa2.id]));
  const registro = await rest("servicio", "GET", `audit_logs?select=admin_user_id,entity_type,entity_id,action&admin_user_id=eq.${sa1.id}&entity_id=eq.${sa2.id}&action=eq.USER_DISABLE`);
  expect(registro.status).toBe(200);
  expect(registro.json).toHaveLength(1);
  expect(registro.json).toEqual([expect.objectContaining({ admin_user_id: sa1.id, entity_type: "ADMIN_USER", entity_id: sa2.id, action: "USER_DISABLE" })]);
  await registrarAuditoriaE2e([sa1.id], [sa2.id]);
});

test("CA-17: sin permiso Ver no ve secciones y rechaza crear y deshabilitar por POST", async ({ browser, page }) => {
  const sa = await crearSuperAdminE2e("p07-sa");
  const actor = await crearAdminConPermisosE2e("p07-sin-permisos", []);
  const objetivo = await crearAdminConPermisosE2e("p07-objetivo", PERMISOS_C);
  const roleName = `E2E P07 nuevo ${randomBytes(4).toString("hex")}`;
  const emailNuevo = `p07-nuevo-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const roleNameObjetivo = ((await rest("servicio", "GET", `roles?select=name&id=eq.${objetivo.roleId}`)).json as { name: string }[])[0].name;
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, sa);
    const crearRol = await capturarCrearRol(fuente, roleName, ["PRODUCTS:VIEW"]);
    const crearUsuario = await capturarCrearUsuario(fuente, "Intento P07", emailNuevo, roleNameObjetivo);
    const deshabilitarRol = await capturarEstadoRol(fuente, objetivo.roleId, true);
    const deshabilitarUsuario = await capturarEstadoUsuario(fuente, objetivo.id, true);
    const roleAntes = await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${objetivo.roleId}`);
    const userAntes = await snapshotPerfil(objetivo.id);
    const authAntes = await idsAuthPorEmailE2e(objetivo.email);
    const auditAntes = await cantidadAuditoria(actor.id);

    await loginAdminE2e(page, actor);
    await expect(page.getByText("Todavía no tenés secciones habilitadas. Pedile acceso a quien administra el sistema (un superadministrador).")).toBeVisible();
    await expect(page.getByRole("link", { name: "Usuarios", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Roles", exact: true })).toHaveCount(0);
    await page.goto("/admin/usuarios");
    await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();
    await page.goto("/admin/roles");
    await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();

    for (const captura of [crearRol, crearUsuario, deshabilitarRol, deshabilitarUsuario]) {
      const rechazo = await enviarServerAction(page, captura, captura.body);
      expect(rechazo.status).toBe(200);
      expect(rechazo.text).toContain("No tenés permiso para hacer esto.");
      expect(await cantidadAuditoria(actor.id)).toBe(auditAntes);
    }
    expect((await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${objetivo.roleId}`)).json).toEqual(roleAntes.json);
    expect(await snapshotPerfil(objetivo.id)).toEqual(userAntes);
    expect(await idsAuthPorEmailE2e(objetivo.email)).toEqual(authAntes);
    expect((await rest("servicio", "GET", `roles?select=id&name=eq.${encodeURIComponent(roleName)}`)).json).toEqual([]);
    expect(await idsAuthPorEmailE2e(emailNuevo)).toEqual(new Set());
    await registrarAuditoriaE2e([sa.id, actor.id], [objetivo.roleId, objetivo.id]);
  } finally {
    await fuente.close();
  }
});

test("CA-18: solo Ver niega mutaciones y Crear sin Editar solo da altas", async ({ browser, page }) => {
  const sa = await crearSuperAdminE2e("p08-sa");
  const ver = await crearAdminConPermisosE2e("p08-view", [{ module: "USERS_ROLES", action: "VIEW" }]);
  const crear = await crearAdminConPermisosE2e("p08-create", [
    { module: "USERS_ROLES", action: "VIEW" },
    { module: "USERS_ROLES", action: "CREATE" },
  ]);
  const objetivo = await crearAdminConPermisosE2e("p08-objetivo", PERMISOS_C);
  const rolObjetivo = ((await rest("servicio", "GET", `roles?select=name&id=eq.${objetivo.roleId}`)).json as { name: string }[])[0].name;
  const nombreNuevoK = `E2E P08 K ${randomBytes(4).toString("hex")}`;
  const emailNuevoK = `p08-k-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const emailNuevoV = `p08-v-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, sa);
    const accionesV = [
      await capturarCrearRol(fuente, `E2E P08 V ${randomBytes(4).toString("hex")}`, ["PRODUCTS:VIEW"]),
      await capturarEditarRol(fuente, objetivo.roleId, `P08 rol editado ${randomBytes(4).toString("hex")}`),
      await capturarEstadoRol(fuente, objetivo.roleId, true),
      await capturarCrearUsuario(fuente, "Intento V", emailNuevoV, rolObjetivo),
      await capturarEditarUsuario(fuente, objetivo.id, `P08 usuario editado ${randomBytes(4).toString("hex")}`),
      await capturarEstadoUsuario(fuente, objetivo.id, true),
    ];
    const rolAntesV = await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${objetivo.roleId}`);
    const userAntesV = await snapshotPerfil(objetivo.id);
    const authAntesV = await idsAuthPorEmailE2e(objetivo.email);
    const auditAntesV = await cantidadAuditoria(ver.id);
    await loginAdminE2e(page, ver);
    await page.goto("/admin/roles");
    await expect(page.getByRole("link", { name: new RegExp(`Ver el rol E2E p08-objetivo`) })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Editar el rol E2E p08-objetivo`) })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Crear rol", exact: true })).toHaveCount(0);
    await page.goto(`/admin/roles/${objetivo.roleId}`);
    await expect(page.getByText("Podés ver este rol, pero no modificarlo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await page.goto("/admin/usuarios");
    await expect(page.getByRole("link", { name: /Ver a Admin p08-objetivo/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Crear usuario", exact: true })).toHaveCount(0);
    await page.goto(`/admin/usuarios/${objetivo.id}`);
    await expect(page.getByRole("heading", { name: "Usuario" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Editar usuario" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    for (const captura of accionesV) {
      const rechazo = await enviarServerAction(page, captura, captura.body);
      expect(rechazo.status).toBe(200);
      expect(rechazo.text).toContain("No tenés permiso para hacer esto.");
      expect(await cantidadAuditoria(ver.id)).toBe(auditAntesV);
    }
    expect((await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${objetivo.roleId}`)).json).toEqual(rolAntesV.json);
    expect(await snapshotPerfil(objetivo.id)).toEqual(userAntesV);
    expect(await idsAuthPorEmailE2e(objetivo.email)).toEqual(authAntesV);
    expect(await idsAuthPorEmailE2e(emailNuevoV)).toEqual(new Set());

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/admin/login");
    await loginAdminE2e(page, crear);
    const auditAntesK = await cantidadAuditoria(crear.id);
    const roleK = await crearRolPorUi(page, nombreNuevoK);
    expect(await cantidadAuditoria(crear.id)).toBe(auditAntesK + 1);
    const profileK = await crearUsuarioPorUi(page, "Usuario creado por K", emailNuevoK, nombreNuevoK);
    await expect.poll(async () => (await usuarioPorEmail(emailNuevoK)).role_id).toBe(roleK);
    expect(await cantidadAuditoria(crear.id)).toBe(auditAntesK + 2);
    await page.goto(`/admin/roles/${roleK}`);
    await expect(page.getByText("Podés ver este rol, pero no modificarlo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await page.goto(`/admin/usuarios/${profileK}`);
    await expect(page.getByRole("heading", { name: "Usuario" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Editar usuario" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);

    const editarRolK = await capturarEditarRol(fuente, roleK, `P08 rol K editado ${randomBytes(4).toString("hex")}`);
    const editarUsuarioK = await capturarEditarUsuario(fuente, profileK, "P08 usuario K editado");
    const roleAntesK = await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${roleK}`);
    const userAntesK = await snapshotPerfil(profileK);
    const denegadoRolK = await enviarServerAction(page, editarRolK, editarRolK.body);
    const denegadoUsuarioK = await enviarServerAction(page, editarUsuarioK, editarUsuarioK.body);
    expect(denegadoRolK.status).toBe(200);
    expect(denegadoRolK.text).toContain("No tenés permiso para hacer esto.");
    expect(denegadoUsuarioK.status).toBe(200);
    expect(denegadoUsuarioK.text).toContain("No tenés permiso para hacer esto.");
    expect((await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${roleK}`)).json).toEqual(roleAntesK.json);
    expect(await snapshotPerfil(profileK)).toEqual(userAntesK);
    expect(await cantidadAuditoria(crear.id)).toBe(auditAntesK + 2);
    await registrarAuditoriaE2e([sa.id, ver.id, crear.id], [objetivo.roleId, objetivo.id, roleK, profileK]);
  } finally {
    await fuente.close();
  }
});

test("CA-31(a,b): actor A no administra su rol ni crea permisos ajenos", async ({ browser, page }) => {
  const actor = await crearAdminConPermisosE2e("p09-a", ADMIN_A_PERMISOS);
  const sa = await crearSuperAdminE2e("p09-sa");
  const nombreNuevo = `E2E P09 clientes ${randomBytes(4).toString("hex")}`;
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, sa);
    const estadoPropio = await capturarEstadoRol(fuente, actor.roleId, true);
    const crearConClientes = await capturarCrearRol(fuente, nombreNuevo, ["CUSTOMERS:VIEW"]);
    await loginAdminE2e(page, actor);
    await page.goto(`/admin/roles/${actor.roleId}`);
    await expect(page.getByText("Podés ver este rol, pero no modificarlo.")).toBeVisible();
    await expect(page.getByLabel("Nombre del rol")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await page.goto("/admin/roles/nuevo");
    const clientes = page.getByRole("group", { name: "Clientes" });
    await expect(clientes.getByLabel("Ver")).toBeDisabled();
    const estadoAntes = await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${actor.roleId}`);
    const permisosAntes = await permisosDeRol(actor.roleId);
    const auditAntes = await cantidadAuditoria(actor.id);
    const rechazoPropio = await enviarServerAction(page, estadoPropio, estadoPropio.body);
    expect(rechazoPropio.status).toBe(200);
    expect(rechazoPropio.text).toContain("No podés hacer esto sobre vos mismo ni sobre tu propio rol.");
    const rechazoClientes = await enviarServerAction(page, crearConClientes, crearConClientes.body);
    expect(rechazoClientes.status).toBe(200);
    expect(rechazoClientes.text).toContain("Ese rol tiene permisos que vos no tenés, así que no podés usarlo ni modificarlo.");
    expect((await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${actor.roleId}`)).json).toEqual(estadoAntes.json);
    expect(await permisosDeRol(actor.roleId)).toEqual(permisosAntes);
    expect((await rest("servicio", "GET", `roles?select=id&name=eq.${encodeURIComponent(nombreNuevo)}`)).json).toEqual([]);
    expect(await cantidadAuditoria(actor.id)).toBe(auditAntes);
    await registrarAuditoriaE2e([sa.id, actor.id], [actor.roleId]);
  } finally {
    await fuente.close();
  }
});

test("CA-31(c,d): rol excedente queda protegido y rol C admite solo permisos propios", async ({ browser, page }) => {
  const actor = await crearAdminConPermisosE2e("p10-a", ADMIN_A_PERMISOS);
  const sa = await crearSuperAdminE2e("p10-sa");
  const roleB = await crearRolE2e(`E2E P10 B ${randomBytes(4).toString("hex")}`, PERMISOS_B);
  const roleBInactivo = await crearRolE2e(`E2E P10 B inactivo ${randomBytes(4).toString("hex")}`, PERMISOS_B);
  const nombreB = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleB}`)).json as { name: string }[])[0].name;
  const nombreBInactivo = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleBInactivo}`)).json as { name: string }[])[0].name;
  expect((await rest("servicio", "PATCH", `roles?id=eq.${roleBInactivo}`, { is_active: false })).status).toBeLessThan(300);
  const roleCName = `E2E P10 C ${randomBytes(4).toString("hex")}`;
  const roleC = await crearRolE2e(roleCName, PERMISOS_C);
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, sa);
    const editarB = await capturarEditarRol(fuente, roleB, `${nombreB} editado`, { codigo: "CUSTOMERS:VIEW", habilitado: false });
    const deshabilitarB = await capturarEstadoRol(fuente, roleB, true);
    const rehabilitarB = await capturarEstadoRol(fuente, roleBInactivo, false);
    await loginAdminE2e(page, actor);
    await page.goto("/admin/roles");
    await expect(page.getByRole("link", { name: new RegExp(`Ver el rol ${nombreB}`) })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Editar el rol ${nombreB}`) })).toHaveCount(0);
    await expect(page.getByRole("link", { name: new RegExp(`Ver el rol ${nombreBInactivo}`) })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Editar el rol ${nombreBInactivo}`) })).toHaveCount(0);
    await page.goto(`/admin/roles/${roleB}`);
    await expect(page.getByRole("heading", { name: nombreB })).toBeVisible();
    await expect(page.getByText("Podés ver este rol, pero no modificarlo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await page.goto(`/admin/roles/${roleBInactivo}`);
    await expect(page.getByRole("heading", { name: nombreBInactivo })).toBeVisible();
    await expect(page.getByRole("button", { name: /Rehabilitar/ })).toHaveCount(0);
    const bAntes = await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${roleB}`);
    const bInactivoAntes = await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${roleBInactivo}`);
    const permisosBAntes = await permisosDeRol(roleB);
    const auditAntesB = await cantidadAuditoria(actor.id);
    for (const captura of [editarB, deshabilitarB, rehabilitarB]) {
      const rechazo = await enviarServerAction(page, captura, captura.body);
      expect(rechazo.status).toBe(200);
      expect(rechazo.text).toContain("Ese rol tiene permisos que vos no tenés, así que no podés usarlo ni modificarlo.");
      expect(await cantidadAuditoria(actor.id)).toBe(auditAntesB);
    }
    expect((await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${roleB}`)).json).toEqual(bAntes.json);
    expect((await rest("servicio", "GET", `roles?select=id,name,is_active&id=eq.${roleBInactivo}`)).json).toEqual(bInactivoAntes.json);
    expect(await permisosDeRol(roleB)).toEqual(permisosBAntes);

    await page.goto("/admin/roles");
    await expect(page.getByRole("link", { name: new RegExp(`Editar el rol ${roleCName}`) })).toBeVisible();
    await page.goto(`/admin/roles/${roleC}`);
    await page.getByRole("group", { name: "Pedidos" }).getByLabel("Ver").check();
    const auditAntesC = await cantidadAuditoria(actor.id);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(async () => (await permisosDeRol(roleC)).has("ORDERS:VIEW")).toBe(true);
    expect(await cantidadAuditoria(actor.id)).toBe(auditAntesC + 1);
    const clientesAntes = await permisosDeRol(roleC);
    const auditAntesExceso = await cantidadAuditoria(actor.id);
    const anadirClientes = await capturarEditarRol(fuente, roleC, `${roleCName} sin cambios`, { codigo: "CUSTOMERS:VIEW", habilitado: true });
    const rechazoClientes = await enviarServerAction(page, anadirClientes, anadirClientes.body);
    expect(rechazoClientes.status).toBe(200);
    expect(rechazoClientes.text).toContain("Ese rol tiene permisos que vos no tenés, así que no podés usarlo ni modificarlo.");
    expect(await permisosDeRol(roleC)).toEqual(clientesAntes);
    expect(await cantidadAuditoria(actor.id)).toBe(auditAntesExceso);
    await page.goto(`/admin/roles/${roleC}`);
    await page.getByRole("button", { name: "Deshabilitar" }).click();
    await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
    await expect.poll(async () => (await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleC}`)).json).toEqual([{ is_active: false }]);
    expect(await cantidadAuditoria(actor.id)).toBe(auditAntesExceso + 1);
    await page.getByRole("button", { name: `Rehabilitar el rol ${roleCName}` }).click();
    await expect.poll(async () => (await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleC}`)).json).toEqual([{ is_active: true }]);
    expect(await cantidadAuditoria(actor.id)).toBe(auditAntesExceso + 2);
    await registrarAuditoriaE2e([sa.id, actor.id], [roleB, roleBInactivo, roleC]);
  } finally {
    await fuente.close();
  }
});

test("CA-31(e): actor A solo asigna roles subconjunto", async ({ browser, page }) => {
  const actor = await crearAdminConPermisosE2e("p11-a", ADMIN_A_PERMISOS);
  const sa = await crearSuperAdminE2e("p11-sa");
  const roleB = await crearRolE2e(`E2E P11 B ${randomBytes(4).toString("hex")}`, PERMISOS_B);
  const roleC = await crearRolE2e(`E2E P11 C ${randomBytes(4).toString("hex")}`, PERMISOS_C);
  const roleD = await crearRolE2e(`E2E P11 D ${randomBytes(4).toString("hex")}`, []);
  const nombreB = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleB}`)).json as { name: string }[])[0].name;
  const nombreC = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleC}`)).json as { name: string }[])[0].name;
  const nombreD = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleD}`)).json as { name: string }[])[0].name;
  const emailUC = `p11-uc-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  await loginAdminE2e(page, admin);
  const uCId = await crearUsuarioPorUi(page, "uC P11", emailUC, nombreD);
  expect((await rest("servicio", "PATCH", `admin_profiles?id=eq.${uCId}`, { must_change_password: false })).status).toBeLessThan(300);
  const emailNuevo = `p11-nuevo-${randomBytes(5).toString("hex")}@e2e-admin.example`;
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, sa);
    const crearB = await capturarCrearUsuario(fuente, "Intento B P11", emailNuevo, nombreB);
    const editarB = await capturarEditarUsuario(fuente, uCId, "uC P11 editado", nombreB);
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/admin/login");
    await loginAdminE2e(page, actor);
    await page.goto("/admin/usuarios/nuevo");
    const selector = page.getByLabel("Rol", { exact: true });
    await expect(selector.getByRole("option", { name: nombreC })).toHaveCount(1);
    await expect(selector.getByRole("option", { name: nombreD })).toHaveCount(1);
    await expect(selector.getByRole("option", { name: nombreB })).toHaveCount(0);
    await expect(selector.getByRole("option", { name: "Superadministrador" })).toHaveCount(0);
    const auditoriaAntes = await cantidadAuditoria(actor.id);
    const authAntes = await idsAuthPorEmailE2e(emailNuevo);
    expect(authAntes).toEqual(new Set());
    for (const captura of [crearB, editarB]) {
      const rechazo = await enviarServerAction(page, captura, captura.body);
      expect(rechazo.status).toBe(200);
      expect(rechazo.text).toContain("Ese rol tiene permisos que vos no tenés, así que no podés usarlo ni modificarlo.");
      expect(await cantidadAuditoria(actor.id)).toBe(auditoriaAntes);
      expect(await idsAuthPorEmailE2e(emailNuevo)).toEqual(authAntes);
    }
    expect((await rest("servicio", "GET", `admin_profiles?select=id,email,full_name,role_id,is_active,must_change_password&id=eq.${uCId}`)).json).toEqual([
      { id: uCId, email: emailUC, full_name: "uC P11", role_id: roleD, is_active: true, must_change_password: false },
    ]);

    const roleCNombreAntes = await cantidadAuditoria(actor.id);
    const nuevoValido = `p11-valido-${randomBytes(4).toString("hex")}@e2e-admin.example`;
    const userValido = await crearUsuarioPorUi(page, "Usuario P11 válido", nuevoValido, nombreC);
    expect((await usuarioPorEmail(nuevoValido)).role_id).toBe(roleC);
    expect(await idsAuthPorEmailE2e(nuevoValido)).toEqual(new Set([userValido]));
    expect(await cantidadAuditoria(actor.id)).toBe(roleCNombreAntes + 1);
    await page.goto(`/admin/usuarios/${uCId}`);
    const opcionesEditar = page.getByLabel("Rol", { exact: true });
    await expect(opcionesEditar.getByRole("option", { name: nombreC })).toHaveCount(1);
    await expect(opcionesEditar.getByRole("option", { name: nombreD })).toHaveCount(1);
    await opcionesEditar.selectOption({ label: nombreC });
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(async () => (await usuarioPorEmail(emailUC)).role_id).toBe(roleC);
    expect(await cantidadAuditoria(actor.id)).toBe(roleCNombreAntes + 2);
    await registrarAuditoriaE2e([sa.id, actor.id, admin.id], [roleB, roleC, roleD, uCId, userValido]);
  } finally {
    await fuente.close();
  }
});

test("CA-31(f): usuarios superiores no tienen acciones y uC sí", async ({ browser, page }) => {
  const actor = await crearAdminConPermisosE2e("p12-a", ADMIN_A_PERMISOS);
  const sa1 = await crearSuperAdminE2e("p12-sa1");
  const sa2 = await crearSuperAdminE2e("p12-sa2");
  const roleB = await crearRolE2e(`E2E P12 B ${randomBytes(4).toString("hex")}`, PERMISOS_B);
  const roleC = await crearRolE2e(`E2E P12 C ${randomBytes(4).toString("hex")}`, PERMISOS_C);
  const roleC2 = await crearRolE2e(`E2E P12 C2 ${randomBytes(4).toString("hex")}`, PERMISOS_C);
  const nombreB = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleB}`)).json as { name: string }[])[0].name;
  const nombreC = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleC}`)).json as { name: string }[])[0].name;
  const nombreC2 = ((await rest("servicio", "GET", `roles?select=name&id=eq.${roleC2}`)).json as { name: string }[])[0].name;
  await loginAdminE2e(page, admin);
  const userBId = await crearUsuarioPorUi(page, "uB P12 activo", `p12-b-${randomBytes(4).toString("hex")}@e2e-admin.example`, nombreB);
  const userBInactiveId = await crearUsuarioPorUi(page, "uB P12 inactivo", `p12-bi-${randomBytes(4).toString("hex")}@e2e-admin.example`, nombreB);
  const userCEmail = `p12-c-${randomBytes(4).toString("hex")}@e2e-admin.example`;
  const userCId = await crearUsuarioPorUi(page, "uC P12", userCEmail, nombreC);
  for (const id of [userBId, userBInactiveId, userCId]) {
    expect((await rest("servicio", "PATCH", `admin_profiles?id=eq.${id}`, { must_change_password: false })).status).toBeLessThan(300);
  }
  expect((await rest("servicio", "PATCH", `admin_profiles?id=eq.${userBInactiveId}`, { is_active: false })).status).toBeLessThan(300);
  expect((await rest("servicio", "PATCH", `admin_profiles?id=eq.${sa2.id}`, { is_active: false })).status).toBeLessThan(300);
  const fuente = await browser.newPage();
  try {
    await loginAdminE2e(fuente, sa1);
    const editB = await capturarEditarUsuario(fuente, userBId, "uB P12 cambiado", nombreC);
    const roleBAction = await capturarEditarUsuario(fuente, userBId, "uB P12 rol", nombreC);
    const tempB = await (async () => {
      await fuente.goto(`/admin/usuarios/${userBId}`);
      await fuente.getByRole("button", { name: "Asignar nueva contraseña temporal" }).click();
      await fuente.locator('form[aria-label="Asignar nueva contraseña temporal"]').getByLabel("Nueva contraseña temporal").fill(randomBytes(24).toString("base64url"));
      return capturarServerAction(fuente, () => fuente.getByRole("button", { name: "Guardar contraseña temporal" }).click());
    })();
    const disableB = await capturarEstadoUsuario(fuente, userBId, true);
    const rehabInactiveB = await capturarEstadoUsuario(fuente, userBInactiveId, false);
    const rehabInactiveSA2 = await capturarEstadoUsuario(fuente, sa2.id, false);
    const capturesB = [editB, roleBAction, tempB, disableB];
    const capturesSA1 = [editB, roleBAction, tempB, disableB].map((capture) => ({ ...capture, body: capture.body.replaceAll(userBId, sa1.id) }));
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/admin/login");
    await loginAdminE2e(page, actor);
    await page.goto("/admin/usuarios");
    await expect(page.getByRole("link", { name: /Ver a uB P12 activo/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Editar a uB P12 activo/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Ver a Admin p12-sa1/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Editar a Admin p12-sa1/ })).toHaveCount(0);
    await page.goto(`/admin/usuarios/${userBId}`);
    await expect(page.getByRole("heading", { name: "Usuario" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Editar usuario" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Asignar nueva contraseña temporal" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await page.goto(`/admin/usuarios/${sa1.id}`);
    await expect(page.getByRole("form", { name: "Editar usuario" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Asignar nueva contraseña temporal" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deshabilitar" })).toHaveCount(0);
    await page.goto(`/admin/usuarios/${userBInactiveId}`);
    await expect(page.getByRole("heading", { name: "Usuario" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Editar usuario" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Rehabilitar", exact: true })).toHaveCount(0);
    await page.goto(`/admin/usuarios/${sa2.id}`);
    await expect(page.getByRole("heading", { name: "Usuario" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Editar usuario" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Rehabilitar", exact: true })).toHaveCount(0);

    const snapshotB = await snapshotPerfil(userBId);
    const snapshotBInactive = await snapshotPerfil(userBInactiveId);
    const snapshotSA = await snapshotPerfil(sa1.id);
    const snapshotSA2 = await snapshotPerfil(sa2.id);
    const authB = await idsAuthPorEmailE2e((snapshotB as { email: string }[])[0].email);
    const authBInactive = await idsAuthPorEmailE2e((snapshotBInactive as { email: string }[])[0].email);
    const authSA = await idsAuthPorEmailE2e(sa1.email);
    const authSA2 = await idsAuthPorEmailE2e(sa2.email);
    const auditAntes = await cantidadAuditoria(actor.id);
    const rechazos: { captura: Awaited<ReturnType<typeof capturarServerAction>>; destino: string; expected: string }[] = [
      ...capturesB.map((captura) => ({ captura, destino: userBId, expected: "Esa persona tiene un rol con permisos que vos no tenés, así que no podés modificarla." })),
      ...capturesSA1.map((captura) => ({ captura, destino: sa1.id, expected: "Solo un superadministrador puede hacer esto con un superadministrador." })),
      { captura: rehabInactiveB, destino: userBInactiveId, expected: "Esa persona tiene un rol con permisos que vos no tenés, así que no podés modificarla." },
      { captura: rehabInactiveSA2, destino: sa2.id, expected: "Solo un superadministrador puede hacer esto con un superadministrador." },
    ];
    for (const { captura, destino, expected } of rechazos) {
      const cuerpo = captura.body.replaceAll(userBId, destino);
      const rechazo = await enviarServerAction(page, captura, cuerpo);
      expect(rechazo.status).toBe(200);
      expect(rechazo.text).toContain(expected);
      expect(await cantidadAuditoria(actor.id)).toBe(auditAntes);
    }
    expect(await snapshotPerfil(userBId)).toEqual(snapshotB);
    expect(await snapshotPerfil(userBInactiveId)).toEqual(snapshotBInactive);
    expect(await snapshotPerfil(sa1.id)).toEqual(snapshotSA);
    expect(await snapshotPerfil(sa2.id)).toEqual(snapshotSA2);
    expect(await idsAuthPorEmailE2e((snapshotB as { email: string }[])[0].email)).toEqual(authB);
    expect(await idsAuthPorEmailE2e((snapshotBInactive as { email: string }[])[0].email)).toEqual(authBInactive);
    expect(await idsAuthPorEmailE2e(sa1.email)).toEqual(authSA);
    expect(await idsAuthPorEmailE2e(sa2.email)).toEqual(authSA2);
    expect((await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${userBInactiveId}`)).json).toEqual([{ is_active: false }]);
    expect((await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${sa2.id}`)).json).toEqual([{ is_active: false }]);

    await page.goto(`/admin/usuarios/${userCId}`);
    await expect(page.getByRole("heading", { name: "Editar usuario" })).toBeVisible();
    const auditUCAntes = await cantidadAuditoria(actor.id);
    await page.getByLabel("Nombre", { exact: true }).fill("uC P12 editado");
    await page.getByLabel("Rol", { exact: true }).selectOption({ label: nombreC2 });
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect.poll(async () => (await usuarioPorEmail(userCEmail)).role_id).toBe(roleC2);
    expect(await cantidadAuditoria(actor.id)).toBe(auditUCAntes + 1);
    await page.goto(`/admin/usuarios/${userCId}`);
    await page.getByRole("button", { name: "Asignar nueva contraseña temporal" }).click();
    await page.locator('form[aria-label="Asignar nueva contraseña temporal"]').getByLabel("Nueva contraseña temporal").fill(randomBytes(24).toString("base64url"));
    await page.getByRole("button", { name: "Guardar contraseña temporal" }).click();
    await expect(page.getByTestId(`acciones-usuario-${userCId}`).getByRole("status")).toContainText("Pasale la nueva contraseña temporal");
    expect((await rest("servicio", "GET", `admin_profiles?select=must_change_password&id=eq.${userCId}`)).json).toEqual([{ must_change_password: true }]);
    expect(await cantidadAuditoria(actor.id)).toBe(auditUCAntes + 2);
    const auditTemporal = await rest("servicio", "GET", `audit_logs?select=before,after&admin_user_id=eq.${actor.id}&entity_id=eq.${userCId}&action=eq.USER_TEMP_PASSWORD_SET`);
    expect(JSON.stringify(auditTemporal.json)).not.toMatch(/"(?:password|contrasena)"\s*:/i);

    await page.goto(`/admin/usuarios/${userCId}`);
    await page.getByRole("button", { name: "Deshabilitar" }).click();
    await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
    await expect.poll(async () => (await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${userCId}`)).json).toEqual([{ is_active: false }]);
    expect(await cantidadAuditoria(actor.id)).toBe(auditUCAntes + 3);
    await page.getByRole("button", { name: "Rehabilitar", exact: true }).click();
    await expect.poll(async () => (await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${userCId}`)).json).toEqual([{ is_active: true }]);
    expect(await cantidadAuditoria(actor.id)).toBe(auditUCAntes + 4);
    await registrarAuditoriaE2e([sa1.id, sa2.id, actor.id, admin.id], [roleB, roleC, roleC2, userBId, userBInactiveId, userCId, sa1.id, sa2.id]);
  } finally {
    await fuente.close();
  }
});

test("CA-19/31(h,i): superadministrador gestiona objetivos permitidos y audita sin secretos", async ({ page }) => {
  const sa = await crearSuperAdminE2e("p13-sa");
  await loginAdminE2e(page, sa);
  const nombreB = `E2E P13 B ${randomBytes(4).toString("hex")}`;
  const auditCrearB = await cantidadAuditoria(sa.id);
  const roleB = await crearRolPorUi(page, nombreB, ["PRODUCTS:VIEW"]);
  await esperarAuditoria(sa.id, roleB, "ROLE_CREATE", auditCrearB);

  const auditEditarB = await cantidadAuditoria(sa.id);
  await page.goto(`/admin/roles/${roleB}`);
  await page.getByLabel("Nombre del rol").fill(`${nombreB} editado`);
  await page.getByRole("group", { name: "Pedidos" }).getByLabel("Ver").check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect.poll(async () => (await permisosDeRol(roleB)).has("ORDERS:VIEW")).toBe(true);
  await esperarAuditoria(sa.id, roleB, "ROLE_PERMISSIONS_CHANGE", auditEditarB);
  await expect.poll(async () => (await rest("servicio", "GET", `roles?select=name&id=eq.${roleB}`)).json).toEqual([{ name: `${nombreB} editado` }]);

  const nombreC = `E2E P13 C ${randomBytes(4).toString("hex")}`;
  const auditCrearC = await cantidadAuditoria(sa.id);
  const roleC = await crearRolPorUi(page, nombreC, ["ORDERS:VIEW"]);
  await esperarAuditoria(sa.id, roleC, "ROLE_CREATE", auditCrearC);

  const userBEmail = `p13-b-${randomBytes(4).toString("hex")}@e2e-admin.example`;
  let antes = await cantidadAuditoria(sa.id);
  const userB = await crearUsuarioPorUi(page, "uB P13 inicial", userBEmail, `${nombreB} editado`);
  await esperarAuditoria(sa.id, userB, "USER_CREATE", antes);
  antes = await cantidadAuditoria(sa.id);
  await page.goto(`/admin/usuarios/${userB}`);
  await page.getByLabel("Nombre", { exact: true }).fill("uB P13 editado");
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: nombreC });
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect.poll(async () => (await usuarioPorEmail(userBEmail)).role_id).toBe(roleC);
  await esperarAuditoria(sa.id, userB, "USER_ROLE_CHANGE", antes);

  const tempB = randomBytes(24).toString("base64url");
  antes = await cantidadAuditoria(sa.id);
  await page.goto(`/admin/usuarios/${userB}`);
  await page.getByRole("button", { name: "Asignar nueva contraseña temporal" }).click();
  await page.locator('form[aria-label="Asignar nueva contraseña temporal"]').getByLabel("Nueva contraseña temporal").fill(tempB);
  await page.getByRole("button", { name: "Guardar contraseña temporal" }).click();
  await expect(page.getByTestId(`acciones-usuario-${userB}`).getByRole("status")).toContainText("Pasale la nueva contraseña temporal");
  const auditTempB = await esperarAuditoria(sa.id, userB, "USER_TEMP_PASSWORD_SET", antes);
  expect(JSON.stringify(auditTempB)).not.toContain(tempB);
  expect(JSON.stringify(auditTempB)).not.toMatch(/"(?:password|contrasena)"\s*:/i);
  expect((await rest("servicio", "GET", `admin_profiles?select=must_change_password&id=eq.${userB}`)).json).toEqual([{ must_change_password: true }]);

  for (const activo of [false, true]) {
    antes = await cantidadAuditoria(sa.id);
    await page.goto(`/admin/usuarios/${userB}`);
    if (activo) await page.getByRole("button", { name: "Rehabilitar", exact: true }).click();
    else {
      await page.getByRole("button", { name: "Deshabilitar" }).click();
      await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
    }
    await expect.poll(async () => (await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${userB}`)).json).toEqual([{ is_active: activo }]);
    await esperarAuditoria(sa.id, userB, activo ? "USER_ENABLE" : "USER_DISABLE", antes);
  }

  const userCEmail = `p13-c-${randomBytes(4).toString("hex")}@e2e-admin.example`;
  antes = await cantidadAuditoria(sa.id);
  const userC = await crearUsuarioPorUi(page, "uC P13 inicial", userCEmail, nombreC);
  await esperarAuditoria(sa.id, userC, "USER_CREATE", antes);
  antes = await cantidadAuditoria(sa.id);
  await page.goto(`/admin/usuarios/${userC}`);
  await page.getByLabel("Nombre", { exact: true }).fill("uC P13 editado");
  await page.getByLabel("Rol", { exact: true }).selectOption({ label: `${nombreB} editado` });
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect.poll(async () => (await usuarioPorEmail(userCEmail)).role_id).toBe(roleB);
  await esperarAuditoria(sa.id, userC, "USER_ROLE_CHANGE", antes);

  const tempC = randomBytes(24).toString("base64url");
  antes = await cantidadAuditoria(sa.id);
  await page.goto(`/admin/usuarios/${userC}`);
  await page.getByRole("button", { name: "Asignar nueva contraseña temporal" }).click();
  await page.locator('form[aria-label="Asignar nueva contraseña temporal"]').getByLabel("Nueva contraseña temporal").fill(tempC);
  await page.getByRole("button", { name: "Guardar contraseña temporal" }).click();
  await expect(page.getByTestId(`acciones-usuario-${userC}`).getByRole("status")).toContainText("Pasale la nueva contraseña temporal");
  const auditTempC = await esperarAuditoria(sa.id, userC, "USER_TEMP_PASSWORD_SET", antes);
  expect(JSON.stringify(auditTempC)).not.toContain(tempC);
  expect(JSON.stringify(auditTempC)).not.toMatch(/"(?:password|contrasena)"\s*:/i);
  expect((await rest("servicio", "GET", `admin_profiles?select=must_change_password&id=eq.${userC}`)).json).toEqual([{ must_change_password: true }]);

  for (const userId of [userC, userB]) {
    for (const activo of [false, true, false]) {
      antes = await cantidadAuditoria(sa.id);
      await page.goto(`/admin/usuarios/${userId}`);
      if (activo) await page.getByRole("button", { name: "Rehabilitar", exact: true }).click();
      else {
        await page.getByRole("button", { name: "Deshabilitar" }).click();
        await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
      }
      await expect.poll(async () => (await rest("servicio", "GET", `admin_profiles?select=is_active&id=eq.${userId}`)).json).toEqual([{ is_active: activo }]);
      await esperarAuditoria(sa.id, userId, activo ? "USER_ENABLE" : "USER_DISABLE", antes);
    }
  }

  for (const roleId of [roleB, roleC]) {
    const name = roleId === roleB ? `${nombreB} editado` : nombreC;
    for (const activo of [false, true]) {
      antes = await cantidadAuditoria(sa.id);
      await page.goto(`/admin/roles/${roleId}`);
      if (activo) await page.getByRole("button", { name: `Rehabilitar el rol ${name}` }).click();
      else {
        await page.getByRole("button", { name: "Deshabilitar" }).click();
        await page.getByRole("button", { name: "Sí, deshabilitar" }).click();
      }
      await expect.poll(async () => (await rest("servicio", "GET", `roles?select=is_active&id=eq.${roleId}`)).json).toEqual([{ is_active: activo }]);
      await esperarAuditoria(sa.id, roleId, activo ? "ROLE_ENABLE" : "ROLE_DISABLE", antes);
    }
  }
  await registrarAuditoriaE2e([sa.id], [roleB, roleC, userB, userC]);
});
