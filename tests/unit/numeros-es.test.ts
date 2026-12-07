import { describe, expect, it } from "vitest";
import { parsearNumeroEs } from "@/utils/numeros-es";

const valor = (entrada: unknown) => {
  const resultado = parsearNumeroEs(entrada);
  return resultado.ok ? resultado.valor : null;
};

describe("números como los escribe Excel en español (CA-15)", () => {
  it("12.500,50 es 12500,5 y 12500 es 12500", () => {
    expect(valor("12.500,50")).toBe(12500.5);
    expect(valor("12500")).toBe(12500);
  });

  it("coma decimal sin miles", () => {
    expect(valor("12,5")).toBe(12.5);
    expect(valor("0,99")).toBe(0.99);
    expect(valor("1500,00")).toBe(1500);
  });

  it("puntos de miles en grupos de tres, con o sin coma", () => {
    expect(valor("1.234.567")).toBe(1234567);
    expect(valor("1.234.567,89")).toBe(1234567.89);
  });

  it("acepta espacios en los extremos y números ya numéricos", () => {
    expect(valor("  300 ")).toBe(300);
    expect(valor(42)).toBe(42);
  });

  it("un solo punto sin coma es ambiguo: error (¿12,5 o 12 mil 500?)", () => {
    expect(valor("12.500")).toBeNull();
    expect(valor("12.5")).toBeNull();
    expect(valor("1.5")).toBeNull();
  });

  it("miles mal agrupados, símbolos, letras y notación científica son error", () => {
    expect(valor("12.50.0,5")).toBeNull();
    expect(valor("$ 1500")).toBeNull();
    expect(valor("1500 pesos")).toBeNull();
    expect(valor("1e3")).toBeNull();
    expect(valor("12,5,5")).toBeNull();
    expect(valor("12,")).toBeNull();
    expect(valor(",5")).toBeNull();
  });

  it("vacío, no texto y no finito son error", () => {
    expect(valor("")).toBeNull();
    expect(valor("   ")).toBeNull();
    expect(valor(null)).toBeNull();
    expect(valor(undefined)).toBeNull();
    expect(valor({})).toBeNull();
    expect(valor(Number.NaN)).toBeNull();
    expect(valor(Number.POSITIVE_INFINITY)).toBeNull();
    expect(valor("9".repeat(40))).toBeNull();
  });

  it("acepta un signo menos delante (la validación de rango la hace quien lo usa)", () => {
    expect(valor("-12,5")).toBe(-12.5);
  });
});
