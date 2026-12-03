import { describe, expect, it } from "vitest";
import { validarArrepentimiento } from "@/lib/validations/arrepentimiento";
import { CAMPO_TRAMPA } from "@/lib/validations/campos";

function entrada(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return { numeroPedido: "LB-1001", email: "Ana@Correo.example", motivo: "Me arrepentí", ...parcial };
}

function errores(parcial: Record<string, unknown>): Record<string, string> {
  const resultado = validarArrepentimiento(entrada(parcial));
  if (resultado.ok) throw new Error("se esperaba un rechazo");
  return resultado.errores;
}

describe("validarArrepentimiento", () => {
  it("acepta datos válidos y normaliza el email", () => {
    expect(validarArrepentimiento(entrada())).toEqual({
      ok: true,
      datos: { numeroPedido: "LB-1001", email: "ana@correo.example", motivo: "Me arrepentí" },
    });
  });

  it("el motivo es opcional", () => {
    for (const motivo of [undefined, null, "", "   "]) {
      const resultado = validarArrepentimiento(entrada({ motivo }));
      expect(resultado.ok && resultado.datos.motivo).toBeNull();
    }
  });

  it("exige número de pedido y email", () => {
    expect(Object.keys(errores({ numeroPedido: "", email: "" })).sort()).toEqual(["email", "numeroPedido"]);
  });

  it("rechaza un email inválido", () => {
    expect(errores({ email: "sin-arroba" }).email).toBeDefined();
  });

  it("rechaza los largos excedidos", () => {
    expect(errores({ numeroPedido: "L".repeat(31) }).numeroPedido).toMatch(/máximo 30/);
    expect(errores({ motivo: "m".repeat(1001) }).motivo).toMatch(/máximo 1000/);
    expect(validarArrepentimiento(entrada({ numeroPedido: "L".repeat(30), motivo: "m".repeat(1000) })).ok).toBe(true);
  });

  it("rechaza valores de tipo incorrecto y entradas que no son objeto", () => {
    expect(errores({ numeroPedido: 5, email: {}, motivo: 7 })).toHaveProperty("numeroPedido");
    for (const valor of [null, undefined, "x", [], 3]) {
      expect(validarArrepentimiento(valor).ok).toBe(false);
    }
  });

  it("detecta el campo trampa lleno sin dar pistas", () => {
    expect(validarArrepentimiento(entrada({ [CAMPO_TRAMPA]: "spam" }))).toEqual({ ok: false, esBot: true, errores: {} });
    expect(validarArrepentimiento(entrada({ [CAMPO_TRAMPA]: "" })).ok).toBe(true);
  });
});
