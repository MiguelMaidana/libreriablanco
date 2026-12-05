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

  it("el motivo en dos renglones conserva el salto de línea y CRLF se normaliza", () => {
    const resultado = validarArrepentimiento(entrada({ motivo: "Primera línea\r\nSegunda línea" }));
    expect(resultado.ok && resultado.datos.motivo).toBe("Primera línea\nSegunda línea");
    const simple = validarArrepentimiento(entrada({ motivo: "Primera\nSegunda" }));
    expect(simple.ok && simple.datos.motivo).toBe("Primera\nSegunda");
  });

  it("los 1000 caracteres del motivo cuentan los saltos de línea", () => {
    expect(validarArrepentimiento(entrada({ motivo: `${"m".repeat(499)}\n${"m".repeat(500)}` })).ok).toBe(true);
    expect(errores({ motivo: `${"m".repeat(500)}\n${"m".repeat(500)}` }).motivo).toMatch(/máximo 1000/);
  });

  it("los demás campos no se vuelven multilínea: el número de pedido pierde los saltos de línea", () => {
    const resultado = validarArrepentimiento(entrada({ numeroPedido: "LB\n1001" }));
    expect(resultado.ok && resultado.datos.numeroPedido).toBe("LB1001");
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
