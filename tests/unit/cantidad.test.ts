import { describe, expect, it } from "vitest";
import { ajustarCantidad, CANTIDAD_MAXIMA, CANTIDAD_MINIMA } from "@/utils/cantidad";

describe("ajustarCantidad", () => {
  it("los límites son 1 y 99", () => {
    expect(CANTIDAD_MINIMA).toBe(1);
    expect(CANTIDAD_MAXIMA).toBe(99);
  });

  it("no baja de 1", () => {
    expect(ajustarCantidad(1, -1)).toBe(1);
  });

  it("no sube de 99", () => {
    expect(ajustarCantidad(99, 1)).toBe(99);
  });

  it("incrementa y decrementa dentro del rango", () => {
    expect(ajustarCantidad(1, 1)).toBe(2);
    expect(ajustarCantidad(5, 1)).toBe(6);
    expect(ajustarCantidad(5, -1)).toBe(4);
    expect(ajustarCantidad(2, -1)).toBe(1);
    expect(ajustarCantidad(98, 1)).toBe(99);
  });

  it("un valor que no es entero (NaN, decimal, infinito) vuelve a 1", () => {
    expect(ajustarCantidad(Number.NaN, 1)).toBe(1);
    expect(ajustarCantidad(2.5, 1)).toBe(1);
    expect(ajustarCantidad(Number.POSITIVE_INFINITY, -1)).toBe(1);
  });

  it("un entero fuera de rango se limita al extremo más cercano", () => {
    expect(ajustarCantidad(0, 1)).toBe(1);
    expect(ajustarCantidad(0, -1)).toBe(1);
    expect(ajustarCantidad(-5, 1)).toBe(1);
    expect(ajustarCantidad(100, 1)).toBe(99);
    expect(ajustarCantidad(100, -1)).toBe(99);
    expect(ajustarCantidad(500, -1)).toBe(99);
  });

  it("siempre devuelve un valor dentro de 1..99", () => {
    for (const actual of [Number.NaN, -10, 0, 1, 2.5, 50, 99, 100, 1000]) {
      for (const cambio of [-1, 1]) {
        const resultado = ajustarCantidad(actual, cambio);
        expect(resultado).toBeGreaterThanOrEqual(1);
        expect(resultado).toBeLessThanOrEqual(99);
      }
    }
  });
});
