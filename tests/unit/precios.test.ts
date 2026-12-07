import { describe, expect, it } from "vitest";
import { calcularGanancia, calcularMargen, perdidaPorUnidad, precioEfectivo } from "@/utils/precios";

describe("ganancia y margen (RN-11, CA-05)", () => {
  it("costo 1000 y precio 1500: ganás $500 y es el 33 % del precio", () => {
    expect(calcularGanancia(1500, 1000)).toBe(500);
    expect(calcularMargen(1500, 1000)).toBe(33);
  });

  it("el margen es sobre la venta (ganancia / precio) y se redondea al entero", () => {
    expect(calcularMargen(2000, 1000)).toBe(50);
    expect(calcularMargen(300, 100)).toBe(67);
    expect(calcularMargen(1000, 1000)).toBe(0);
  });

  it("con precio menor al costo la ganancia y el margen son negativos", () => {
    expect(calcularGanancia(800, 1000)).toBe(-200);
    expect(calcularMargen(800, 1000)).toBe(-25);
  });

  it("sin precio válido no hay margen que mostrar", () => {
    expect(calcularMargen(0, 100)).toBe(0);
    expect(calcularMargen(-5, 100)).toBe(0);
  });

  it("la ganancia se redondea a centavos", () => {
    expect(calcularGanancia(10.1, 0.2)).toBe(9.9);
  });
});

describe("precio efectivo y pérdida contra el precio efectivo (D-16)", () => {
  it("la oferta menor al precio es el precio efectivo; si no, el precio", () => {
    expect(precioEfectivo(1500, 1200)).toBe(1200);
    expect(precioEfectivo(1500, null)).toBe(1500);
    expect(precioEfectivo(1500, undefined)).toBe(1500);
    expect(precioEfectivo(1500, 1500)).toBe(1500);
    expect(precioEfectivo(1500, 1800)).toBe(1500);
  });

  it("con precio 800 y costo 1000 se pierden $200 por unidad", () => {
    expect(perdidaPorUnidad(800, null, 1000)).toBe(200);
  });

  it("la oferta cuenta: precio 1500, oferta 900 y costo 1000 pierde $100", () => {
    expect(perdidaPorUnidad(1500, 900, 1000)).toBe(100);
  });

  it("sin pérdida o sin costo devuelve 0", () => {
    expect(perdidaPorUnidad(1500, null, 1000)).toBe(0);
    expect(perdidaPorUnidad(1000, null, 1000)).toBe(0);
    expect(perdidaPorUnidad(800, null, null)).toBe(0);
    expect(perdidaPorUnidad(800, null, undefined)).toBe(0);
  });
});
