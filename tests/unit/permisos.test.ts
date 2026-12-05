import { describe, expect, it } from "vitest";
import {
  ACCIONES,
  codigoPermiso,
  esCodigoPermiso,
  esSubconjunto,
  MODULOS,
  normalizarPermisos,
  PERMISOS_SUPERADMIN,
  tienePermiso,
  TODOS_LOS_PERMISOS,
} from "@/utils/permisos";

describe("catálogo de permisos", () => {
  it("tiene 7 módulos x 4 acciones = 28 celdas, en el orden de la matriz", () => {
    expect(MODULOS).toEqual(["PRODUCTS", "PRICES", "CATEGORIES", "ORDERS", "CUSTOMERS", "SETTINGS", "USERS_ROLES"]);
    expect(ACCIONES).toEqual(["VIEW", "CREATE", "EDIT", "DELETE"]);
    expect(TODOS_LOS_PERMISOS).toHaveLength(28);
    expect(new Set(TODOS_LOS_PERMISOS).size).toBe(28);
    expect(PERMISOS_SUPERADMIN.size).toBe(28);
  });

  it("no hay módulos de Stock ni de Facturación (la matriz es la de la spec ajustada)", () => {
    expect(MODULOS.some((modulo) => /STOCK|BILLING|INVOICE/.test(modulo))).toBe(false);
    expect(MODULOS).toContain("PRICES");
    expect(MODULOS).toContain("CATEGORIES");
  });

  it("codigoPermiso y esCodigoPermiso", () => {
    expect(codigoPermiso("USERS_ROLES", "EDIT")).toBe("USERS_ROLES:EDIT");
    expect(esCodigoPermiso("PRODUCTS:VIEW")).toBe(true);
    expect(esCodigoPermiso("STOCK:VIEW")).toBe(false);
    expect(esCodigoPermiso("PRODUCTS:ADMIN")).toBe(false);
    expect(esCodigoPermiso(5)).toBe(false);
  });
});

describe("normalizarPermisos", () => {
  it("Crear, Editar y Eliminar marcan Ver del mismo módulo (CA-07)", () => {
    expect([...normalizarPermisos(["PRODUCTS:EDIT"])].sort()).toEqual(["PRODUCTS:EDIT", "PRODUCTS:VIEW"]);
    expect([...normalizarPermisos(["ORDERS:CREATE", "CUSTOMERS:DELETE"])].sort()).toEqual([
      "CUSTOMERS:DELETE",
      "CUSTOMERS:VIEW",
      "ORDERS:CREATE",
      "ORDERS:VIEW",
    ]);
  });

  it("Ver solo no agrega nada y lo que no es del catálogo se descarta", () => {
    expect([...normalizarPermisos(["PRODUCTS:VIEW", "STOCK:VIEW", 3, null])]).toEqual(["PRODUCTS:VIEW"]);
  });
});

describe("esSubconjunto (sobre la matriz completa)", () => {
  const rolB = ["PRODUCTS:VIEW", "ORDERS:VIEW", "CUSTOMERS:VIEW"];
  const rolA = ["USERS_ROLES:VIEW", "USERS_ROLES:CREATE", "USERS_ROLES:EDIT", "USERS_ROLES:DELETE", "PRODUCTS:VIEW", "ORDERS:VIEW"];

  it("un rol vacío es subconjunto de cualquiera, incluso de otro vacío", () => {
    expect(esSubconjunto([], rolA)).toBe(true);
    expect(esSubconjunto([], [])).toBe(true);
  });

  it("un rol igual es subconjunto", () => {
    expect(esSubconjunto(rolA, new Set(rolA))).toBe(true);
  });

  it("una celda de más lo deja afuera (CA-31 j)", () => {
    expect(esSubconjunto(rolB, rolA)).toBe(false);
    expect(esSubconjunto([...rolA, "SETTINGS:VIEW"], rolA)).toBe(false);
  });

  it("el módulo Usuarios y roles se incluye en la comparación", () => {
    expect(esSubconjunto(["USERS_ROLES:VIEW"], ["PRODUCTS:VIEW"])).toBe(false);
    expect(esSubconjunto(["USERS_ROLES:VIEW"], rolA)).toBe(true);
  });

  it("los 28 permisos solo son subconjunto de un conjunto con los 28", () => {
    expect(esSubconjunto(TODOS_LOS_PERMISOS, PERMISOS_SUPERADMIN)).toBe(true);
    expect(esSubconjunto(TODOS_LOS_PERMISOS, TODOS_LOS_PERMISOS.slice(1))).toBe(false);
  });
});

describe("tienePermiso", () => {
  it("consulta una celda", () => {
    const permisos = new Set(["PRODUCTS:VIEW"]);
    expect(tienePermiso(permisos, "PRODUCTS", "VIEW")).toBe(true);
    expect(tienePermiso(permisos, "PRODUCTS", "EDIT")).toBe(false);
  });
});
