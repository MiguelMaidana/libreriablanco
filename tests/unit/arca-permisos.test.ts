import { describe, expect, it } from "vitest";
import { etiquetaAccionPermiso, ETIQUETAS_MODULOS } from "@/lib/content/admin";
import { esCodigoPermiso, normalizarPermisos, PERMISOS_SUPERADMIN, tienePermiso, TODOS_LOS_PERMISOS } from "@/utils/permisos";

describe("permisos de Facturación", () => {
  it("la matriz ofrece Ver y Emitir con el código Crear y los incluye para SUPER_ADMIN", () => {
    expect(ETIQUETAS_MODULOS.INVOICES).toBe("Facturación");
    expect(etiquetaAccionPermiso("INVOICES", "VIEW")).toBe("Ver");
    expect(etiquetaAccionPermiso("INVOICES", "CREATE")).toBe("Emitir");
    expect(TODOS_LOS_PERMISOS.filter((codigo) => codigo.startsWith("INVOICES:"))).toEqual(["INVOICES:VIEW", "INVOICES:CREATE"]);
    expect(PERMISOS_SUPERADMIN.has("INVOICES:VIEW")).toBe(true);
    expect(PERMISOS_SUPERADMIN.has("INVOICES:CREATE")).toBe(true);
  });

  it("Emitir incluye Ver, pero no hay permisos de Editar o Eliminar", () => {
    const permisos = normalizarPermisos(["INVOICES:CREATE"]);
    expect(tienePermiso(permisos, "INVOICES", "VIEW")).toBe(true);
    expect(tienePermiso(permisos, "INVOICES", "CREATE")).toBe(true);
    expect(esCodigoPermiso("INVOICES:EDIT")).toBe(false);
    expect(esCodigoPermiso("INVOICES:DELETE")).toBe(false);
  });
});
