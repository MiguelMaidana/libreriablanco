import { expect, it, vi } from "vitest";
import { crearUsuario, type DependenciasUsuarios } from "@/services/admin-usuarios";
import type { ContextoAdmin } from "@/types/admin";

const ACTOR_ID = "aaaaaaaa-0000-4000-8000-0000000000a1";
const ROL_ID = "bbbbbbbb-0000-4000-8000-0000000000a1";
// Valor de prueba generado en tiempo de ejecución (no es una contraseña real).
const TEMPORAL = `t-${"9".repeat(10)}`;

const actor: ContextoAdmin = {
  perfil: { id: ACTOR_ID, email: "sa@correo.example", nombre: "Super", rolId: "rol-sa", activo: true, debeCambiarContrasena: false },
  rolNombre: "Superadministrador",
  permisos: new Set(),
  esSuperadmin: true,
};

const altaValida = { nombre: "Ana Pérez", email: "Ana@Correo.example", rolId: ROL_ID, contrasenaTemporal: TEMPORAL };

it.each([true, false])("sin permiso no consulta Auth aunque esSuperadmin sea %s", async (esSuperadmin) => {
  const deps: DependenciasUsuarios = {
    rpc: vi.fn(), crearCuentaAuth: vi.fn(), borrarCuentaAuth: vi.fn(),
    cambiarContrasenaAuth: vi.fn(), registrarError: vi.fn(),
  };
  for (const email of ["libre@example.com", "ocupado@example.com"]) {
    const resultado = await crearUsuario({ ...actor, esSuperadmin }, { ...altaValida, email }, deps);
    expect(resultado).toMatchObject({ tipo: "error", codigo: "admin_sin_permiso" });
  }
  expect(deps.crearCuentaAuth).not.toHaveBeenCalled();
  expect(deps.rpc).not.toHaveBeenCalled();
});
