import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { borrarAuthE2e, crearAdminE2e, crearAuthSinPerfilE2e, limpiarAdminsE2e, type AdminE2e } from "./helpers/admin";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });

type Objeto = Record<string, unknown>;
const tablas = ["roles", "permissions", "role_permissions", "admin_profiles", "audit_logs"];

function anonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) throw new Error("Falta la variable de entorno NEXT_PUBLIC_SUPABASE_ANON_KEY para los e2e.");
  return key;
}

async function tokenDe(email: string, password: string): Promise<string> {
  const origen = exigirSupabaseLocal();
  const respuesta = await fetch(`${origen}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cuerpo: unknown = await respuesta.json();
  if (!respuesta.ok || typeof cuerpo !== "object" || cuerpo === null || typeof (cuerpo as Objeto).access_token !== "string") {
    throw new Error("No se pudo obtener la sesión del usuario local de prueba.");
  }
  return (cuerpo as Objeto).access_token as string;
}

async function restConJwt(token: string, metodo: "GET" | "POST" | "PATCH" | "DELETE", ruta: string, cuerpo?: unknown) {
  const origen = exigirSupabaseLocal();
  const respuesta = await fetch(`${origen}/rest/v1/${ruta}`, {
    method: metodo,
    headers: { apikey: anonKey(), Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return respuesta.status;
}

test.describe("CA-20: las tablas y funciones administrativas no son públicas", () => {
  let adminActivo: AdminE2e;
  let adminDeshabilitado: AdminE2e;
  let sinPerfil: Awaited<ReturnType<typeof crearAuthSinPerfilE2e>>;

  test.beforeAll(async () => {
    exigirSupabaseLocal();
    await limpiarAdminsE2e();
    adminActivo = await crearAdminE2e("rls-activo");
    adminDeshabilitado = await crearAdminE2e("rls-deshabilitado");
    await rest("servicio", "PATCH", `admin_profiles?id=eq.${adminDeshabilitado.id}`, { is_active: false });
    sinPerfil = await crearAuthSinPerfilE2e();
  });

  test.afterAll(async () => {
    await borrarAuthE2e(sinPerfil.id);
    await limpiarAdminsE2e();
  });

  for (const tabla of tablas) {
    test(`${tabla}: anon, usuario sin perfil, deshabilitado y activo no pueden leer ni escribir`, async () => {
      const tokens = [await tokenDe(sinPerfil.email, sinPerfil.password), await tokenDe(adminDeshabilitado.email, adminDeshabilitado.password), await tokenDe(adminActivo.email, adminActivo.password)];
      expect((await rest("anon", "GET", `${tabla}?select=*`)).status).toBeGreaterThanOrEqual(400);
      for (const token of tokens) {
        expect(await restConJwt(token, "GET", `${tabla}?select=*`)).toBeGreaterThanOrEqual(400);
        expect(await restConJwt(token, "POST", tabla, {})).toBeGreaterThanOrEqual(400);
        expect(await restConJwt(token, "PATCH", `${tabla}?id=not.is.null`, {})).toBeGreaterThanOrEqual(400);
        expect(await restConJwt(token, "DELETE", `${tabla}?id=not.is.null`)).toBeGreaterThanOrEqual(400);
      }
    });
  }

  test("anon y JWT autenticado no pueden ejecutar una función admin_*", async () => {
    const body = { p_actor: adminActivo.id, p_name: "Forzado", p_permissions: [] };
    expect((await rest("anon", "POST", "rpc/admin_create_role", body)).status).toBeGreaterThanOrEqual(400);
    const token = await tokenDe(adminActivo.email, adminActivo.password);
    expect(await restConJwt(token, "POST", "rpc/admin_create_role", body)).toBeGreaterThanOrEqual(400);
  });

  test("CA-21: Supabase rechaza registro público y contraseñas por debajo de ocho caracteres", async () => {
    const origen = exigirSupabaseLocal();
    const respuesta = await fetch(`${origen}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: anonKey(), "Content-Type": "application/json" },
      body: JSON.stringify({ email: `signup-${randomBytes(5).toString("hex")}@e2e-admin.example`, password: "abcdefg" }),
    });
    expect(respuesta.status).toBeGreaterThanOrEqual(400);
  });
});
