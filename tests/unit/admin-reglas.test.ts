import { describe, expect, it } from "vitest";
import type { ActorAdmin, CodigoPermiso, RolParaReglas } from "@/types/admin";
import { accionesSobreRol, accionesSobreUsuario, modulosVisibles, puedeMarcar, rolesAsignables } from "@/utils/admin-reglas";
import { PERMISOS_SUPERADMIN, TODOS_LOS_PERMISOS } from "@/utils/permisos";

// Escenario exacto de CA-31 (mismo que supabase/tests/database/admin-acceso.test.sql):
//   A = {Usuarios y roles: Ver/Crear/Editar/Eliminar, Productos: Ver, Pedidos: Ver}
//   B = {Productos: Ver, Pedidos: Ver, Clientes: Ver} · C = {Productos: Ver} · SA = Superadministrador

const PERMISOS_A: CodigoPermiso[] = [
  "USERS_ROLES:VIEW",
  "USERS_ROLES:CREATE",
  "USERS_ROLES:EDIT",
  "USERS_ROLES:DELETE",
  "PRODUCTS:VIEW",
  "ORDERS:VIEW",
];

const ROL_A: RolParaReglas = { id: "rol-a", esSistema: false, activo: true, permisos: PERMISOS_A };
const ROL_B: RolParaReglas = { id: "rol-b", esSistema: false, activo: true, permisos: ["PRODUCTS:VIEW", "ORDERS:VIEW", "CUSTOMERS:VIEW"] };
const ROL_C: RolParaReglas = { id: "rol-c", esSistema: false, activo: true, permisos: ["PRODUCTS:VIEW"] };
const ROL_C_OFF: RolParaReglas = { ...ROL_C, id: "rol-c-off", activo: false };
const ROL_SA: RolParaReglas = { id: "rol-sa", esSistema: true, activo: true, permisos: [...TODOS_LOS_PERMISOS] };
const ROL_31: RolParaReglas = { id: "rol-31", esSistema: false, activo: true, permisos: [...TODOS_LOS_PERMISOS] };
const ROL_VACIO: RolParaReglas = { id: "rol-vacio", esSistema: false, activo: true, permisos: [] };

const A: ActorAdmin = { id: "u-a", rolId: ROL_A.id, esSuperadmin: false, permisos: new Set(PERMISOS_A) };
const SA: ActorAdmin = { id: "u-sa", rolId: ROL_SA.id, esSuperadmin: true, permisos: PERMISOS_SUPERADMIN };

const TODAS = { editar: true, deshabilitar: true, rehabilitar: false };
const NINGUNA_ROL = { editar: false, deshabilitar: false, rehabilitar: false };

describe("CA-31: acciones sobre roles (A, B, C y el Superadministrador)", () => {
  it("(a) A no edita ni deshabilita su propio rol", () => {
    expect(accionesSobreRol(A, ROL_A)).toEqual(NINGUNA_ROL);
  });

  it("(c) A ve el rol B sin acciones (tiene Clientes: Ver, que A no posee)", () => {
    expect(accionesSobreRol(A, ROL_B)).toEqual(NINGUNA_ROL);
  });

  it("(d) A edita y deshabilita el rol C; si está deshabilitado, lo rehabilita", () => {
    expect(accionesSobreRol(A, ROL_C)).toEqual(TODAS);
    expect(accionesSobreRol(A, ROL_C_OFF)).toEqual({ editar: true, deshabilitar: false, rehabilitar: true });
  });

  it("el rol Superadministrador no ofrece acciones a nadie", () => {
    expect(accionesSobreRol(A, ROL_SA)).toEqual(NINGUNA_ROL);
    expect(accionesSobreRol(SA, ROL_SA)).toEqual(NINGUNA_ROL);
  });

  it("(h) el superadministrador actúa sobre cualquier otro rol, incluso uno con permisos que nadie más tiene", () => {
    expect(accionesSobreRol(SA, ROL_A)).toEqual(TODAS);
    expect(accionesSobreRol(SA, ROL_B)).toEqual(TODAS);
    expect(accionesSobreRol(SA, ROL_31)).toEqual(TODAS);
  });

  it("variante 1: con las 31 casillas marcadas no se es superadministrador (el rol del sistema va antes del subconjunto)", () => {
    const con31: ActorAdmin = { id: "u-31", rolId: ROL_31.id, esSuperadmin: false, permisos: new Set(TODOS_LOS_PERMISOS) };
    expect(accionesSobreRol(con31, ROL_SA)).toEqual(NINGUNA_ROL);
    expect(
      accionesSobreUsuario(con31, { id: "u-sa", activo: true }, ROL_SA),
    ).toEqual({ editar: false, cambiarRol: false, asignarTemporal: false, deshabilitar: false, rehabilitar: false });
    expect(rolesAsignables(con31, [ROL_SA, ROL_C])).toEqual([ROL_C]);
  });

  it("variante 2: un rol DISTINTO con los mismos permisos que el propio sí se puede editar (es subconjunto y no es el propio)", () => {
    const gemelo: RolParaReglas = { ...ROL_A, id: "rol-gemelo" };
    expect(accionesSobreRol(A, gemelo)).toEqual(TODAS);
  });

  it("un rol vacío es subconjunto de cualquiera", () => {
    expect(accionesSobreRol(A, ROL_VACIO)).toEqual(TODAS);
  });
});

describe("CA-31: acciones sobre usuarios", () => {
  const uB = { id: "u-b", activo: true };
  const uC = { id: "u-c", activo: true };
  const uCOff = { id: "u-c-off", activo: false };
  const SIN_ACCIONES = { editar: false, cambiarRol: false, asignarTemporal: false, deshabilitar: false, rehabilitar: false };

  it("(f) sobre uB (rol B) y sobre el superadministrador: sin ninguna acción", () => {
    expect(accionesSobreUsuario(A, uB, ROL_B)).toEqual(SIN_ACCIONES);
    expect(accionesSobreUsuario(A, { id: "u-sa", activo: true }, ROL_SA)).toEqual(SIN_ACCIONES);
    expect(accionesSobreUsuario(A, { id: "u-sa-off", activo: false }, ROL_SA)).toEqual(SIN_ACCIONES);
  });

  it("(f) sobre uC (rol C): editar, cambiar rol, temporal y deshabilitar; si está deshabilitado, rehabilitar", () => {
    expect(accionesSobreUsuario(A, uC, ROL_C)).toEqual({
      editar: true,
      cambiarRol: true,
      asignarTemporal: true,
      deshabilitar: true,
      rehabilitar: false,
    });
    expect(accionesSobreUsuario(A, uCOff, ROL_C)).toEqual({
      editar: true,
      cambiarRol: true,
      asignarTemporal: true,
      deshabilitar: false,
      rehabilitar: true,
    });
  });

  it("CA-14: sobre uno mismo no se ofrece deshabilitar, cambiar rol ni asignar temporal (editar el nombre sí)", () => {
    expect(accionesSobreUsuario(A, { id: A.id, activo: true }, ROL_A)).toEqual({
      editar: true,
      cambiarRol: false,
      asignarTemporal: false,
      deshabilitar: false,
      rehabilitar: false,
    });
    expect(accionesSobreUsuario(SA, { id: SA.id, activo: true }, ROL_SA)).toMatchObject({
      cambiarRol: false,
      asignarTemporal: false,
      deshabilitar: false,
    });
  });

  it("(h) el superadministrador actúa sobre otros, incluidos otros superadministradores", () => {
    expect(accionesSobreUsuario(SA, { id: "u-sa2", activo: true }, ROL_SA)).toEqual({
      editar: true,
      cambiarRol: true,
      asignarTemporal: true,
      deshabilitar: true,
      rehabilitar: false,
    });
  });

  it("CA-18: cada acción exige su permiso (Ver solo; Crear sin Editar; Editar sin Eliminar)", () => {
    const actor = (permisos: CodigoPermiso[]): ActorAdmin => ({ id: "u-x", rolId: "rol-x", esSuperadmin: false, permisos: new Set(permisos) });
    const soloVer = actor(["USERS_ROLES:VIEW", "PRODUCTS:VIEW"]);
    expect(accionesSobreUsuario(soloVer, uC, ROL_C)).toEqual(SIN_ACCIONES);
    expect(accionesSobreRol(soloVer, ROL_C)).toEqual(NINGUNA_ROL);

    const crearSinEditar = actor(["USERS_ROLES:VIEW", "USERS_ROLES:CREATE", "PRODUCTS:VIEW"]);
    expect(accionesSobreUsuario(crearSinEditar, uC, ROL_C).editar).toBe(false);
    expect(accionesSobreRol(crearSinEditar, ROL_C).editar).toBe(false);

    const editarSinEliminar = actor(["USERS_ROLES:VIEW", "USERS_ROLES:EDIT", "PRODUCTS:VIEW"]);
    expect(accionesSobreUsuario(editarSinEliminar, uC, ROL_C)).toMatchObject({ editar: true, deshabilitar: false });
    expect(accionesSobreRol(editarSinEliminar, ROL_C)).toEqual({ editar: true, deshabilitar: false, rehabilitar: false });
  });
});

describe("rolesAsignables (R11 punto 3)", () => {
  it("(e) A solo puede asignar roles activos que no exceden sus permisos: no ve B ni el Superadministrador", () => {
    expect(rolesAsignables(A, [ROL_SA, ROL_A, ROL_B, ROL_C, ROL_C_OFF, ROL_VACIO]).map((rol) => rol.id)).toEqual([
      "rol-a",
      "rol-c",
      "rol-vacio",
    ]);
  });

  it("el superadministrador ve todos los roles activos, incluido el suyo", () => {
    expect(rolesAsignables(SA, [ROL_SA, ROL_A, ROL_B, ROL_C_OFF]).map((rol) => rol.id)).toEqual(["rol-sa", "rol-a", "rol-b"]);
  });

  it("(g) con los permisos vigentes: si a A se le quita Pedidos: Ver, un rol {Productos, Pedidos} deja de ser asignable", () => {
    const rolProductosPedidos: RolParaReglas = { id: "rol-pp", esSistema: false, activo: true, permisos: ["PRODUCTS:VIEW", "ORDERS:VIEW"] };
    expect(rolesAsignables(A, [rolProductosPedidos])).toHaveLength(1);
    const aReducido: ActorAdmin = { ...A, permisos: new Set(PERMISOS_A.filter((permiso) => permiso !== "ORDERS:VIEW")) };
    expect(rolesAsignables(aReducido, [rolProductosPedidos])).toHaveLength(0);
  });
});

describe("menú y accesos del inicio (CA-17, CA-18)", () => {
  it("Pedidos y Devoluciones dependen de ORDERS:VIEW, igual que las demás secciones de cada módulo", () => {
    expect(modulosVisibles(A).map((modulo) => modulo.clave)).toEqual(["pedidos", "arrepentimientos", "devoluciones", "productos", "usuarios", "roles"]);
    expect(modulosVisibles(SA).map((modulo) => modulo.clave)).toEqual([
      "pedidos", "quejas", "arrepentimientos", "devoluciones", "clientes", "configuracion", "facturas", "productos", "categorias", "usuarios", "roles",
    ]);
    expect(modulosVisibles({ ...A, permisos: new Set(["CUSTOMERS:VIEW", "SETTINGS:VIEW", "INVOICES:VIEW"]) }).map((modulo) => modulo.clave)).toEqual([
      "clientes", "configuracion", "facturas",
    ]);
  });

  it("un rol con solo Productos: Ver ve únicamente Productos", () => {
    const soloProductos: ActorAdmin = { id: "u-x", rolId: "rol-x", esSuperadmin: false, permisos: new Set(["PRODUCTS:VIEW"]) };
    expect(modulosVisibles(soloProductos).map((modulo) => modulo.clave)).toEqual(["productos"]);
  });

  it("un rol con solo Categorías: Ver ve únicamente Categorías, y sin permisos de esos módulos no hay secciones", () => {
    const soloCategorias: ActorAdmin = { id: "u-y", rolId: "rol-y", esSuperadmin: false, permisos: new Set(["CATEGORIES:VIEW"]) };
    expect(modulosVisibles(soloCategorias).map((modulo) => modulo.clave)).toEqual(["categorias"]);
    const sinModulos: ActorAdmin = { id: "u-z", rolId: "rol-z", esSuperadmin: false, permisos: new Set(["PRICES:VIEW"]) };
    expect(modulosVisibles(sinModulos)).toEqual([]);
  });
});

describe("puedeMarcar (casillas de la matriz)", () => {
  it("quien no es superadministrador solo marca lo que posee; el superadministrador marca todo", () => {
    expect(puedeMarcar(A, "PRODUCTS:VIEW")).toBe(true);
    expect(puedeMarcar(A, "CUSTOMERS:VIEW")).toBe(false);
    expect(puedeMarcar(SA, "CUSTOMERS:VIEW")).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Invariante de la variante 10: exploración exhaustiva sobre un universo reducido de permisos.
// Ninguna acción que las reglas permiten a un actor no superadministrador deja a alguien con una celda que el actor no
// poseía: todo rol o usuario sobre el que actúa tiene permisos que son subconjunto de los del actor, y todo rol que puede
// crear, editar o asignar también.
// ---------------------------------------------------------------------------------------------------------------------

const UNIVERSO: CodigoPermiso[] = ["USERS_ROLES:VIEW", "USERS_ROLES:CREATE", "USERS_ROLES:EDIT", "USERS_ROLES:DELETE", "PRODUCTS:VIEW", "ORDERS:VIEW"];

function subconjuntos(): CodigoPermiso[][] {
  const resultado: CodigoPermiso[][] = [];
  for (let mascara = 0; mascara < 1 << UNIVERSO.length; mascara += 1) {
    resultado.push(UNIVERSO.filter((_, indice) => (mascara & (1 << indice)) !== 0));
  }
  return resultado;
}

describe("invariante de escalamiento (exhaustivo sobre 6 permisos: 64 conjuntos)", () => {
  const conjuntos = subconjuntos();

  it("toda acción permitida sobre un rol o un usuario recae en permisos que el actor ya poseía", () => {
    let combinaciones = 0;
    for (const permisosActor of conjuntos) {
      const actor: ActorAdmin = { id: "actor", rolId: "rol-actor", esSuperadmin: false, permisos: new Set(permisosActor) };
      const rolPropio: RolParaReglas = { id: "rol-actor", esSistema: false, activo: true, permisos: permisosActor };
      for (const permisosObjetivo of conjuntos) {
        for (const esSistema of [false, true]) {
          for (const activo of [false, true]) {
            const objetivo: RolParaReglas = { id: "rol-objetivo", esSistema, activo, permisos: esSistema ? UNIVERSO : permisosObjetivo };
            combinaciones += 1;
            const accionesRol = accionesSobreRol(actor, objetivo);
            const accionesUsuario = accionesSobreUsuario(actor, { id: "otro", activo }, objetivo);
            const algunaAccionDeRol = Object.values(accionesRol).some(Boolean);
            const algunaAccionDeUsuario = Object.values(accionesUsuario).some(Boolean);
            if (algunaAccionDeRol || algunaAccionDeUsuario) {
              expect(objetivo.esSistema).toBe(false);
              expect(objetivo.permisos.every((permiso) => permisosActor.includes(permiso))).toBe(true);
            }
            // Un rol asignable nunca trae una celda de más ni es del sistema.
            for (const asignable of rolesAsignables(actor, [objetivo, rolPropio])) {
              expect(asignable.esSistema).toBe(false);
              expect(asignable.permisos.every((permiso) => permisosActor.includes(permiso))).toBe(true);
            }
          }
        }
      }
    }
    expect(combinaciones).toBe(64 * 64 * 4);
  });

  it("el propio rol nunca ofrece acciones, ni siquiera siendo subconjunto de sí mismo", () => {
    for (const permisosActor of conjuntos) {
      const actor: ActorAdmin = { id: "actor", rolId: "rol-actor", esSuperadmin: false, permisos: new Set(permisosActor) };
      const propio: RolParaReglas = { id: "rol-actor", esSistema: false, activo: true, permisos: permisosActor };
      expect(accionesSobreRol(actor, propio)).toEqual(NINGUNA_ROL);
    }
  });

  it("quien no tiene el módulo Usuarios y roles no puede ofrecer ninguna acción (sin Editar ni Eliminar)", () => {
    for (const permisosActor of conjuntos.filter((permisos) => !permisos.includes("USERS_ROLES:EDIT") && !permisos.includes("USERS_ROLES:DELETE"))) {
      const actor: ActorAdmin = { id: "actor", rolId: "rol-actor", esSuperadmin: false, permisos: new Set(permisosActor) };
      for (const permisosObjetivo of conjuntos) {
        const objetivo: RolParaReglas = { id: "rol-objetivo", esSistema: false, activo: true, permisos: permisosObjetivo };
        expect(Object.values(accionesSobreRol(actor, objetivo)).some(Boolean)).toBe(false);
        expect(Object.values(accionesSobreUsuario(actor, { id: "otro", activo: true }, objetivo)).some(Boolean)).toBe(false);
      }
    }
  });
});
