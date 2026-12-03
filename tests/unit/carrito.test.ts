import { describe, expect, it } from "vitest";
import type { LineaCarrito } from "@/types/pedidos";
import {
  agregarLinea,
  cambiarCantidad,
  claveLinea,
  leerCarritoGuardado,
  quitarLinea,
  serializarCarrito,
  subtotalLinea,
  totalCarrito,
  unidadesCarrito,
} from "@/utils/carrito";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const V1 = "33333333-3333-4333-8333-333333333333";
const V2 = "44444444-4444-4444-8444-444444444444";

function linea(parcial: Partial<LineaCarrito> = {}): LineaCarrito {
  return {
    productoId: P1,
    varianteId: V1,
    slug: "cuaderno",
    nombre: "Cuaderno",
    variante: "Tipo: Rayado",
    precio: 8500,
    cantidad: 1,
    ...parcial,
  };
}

describe("claveLinea", () => {
  it("combina producto y variante", () => {
    expect(claveLinea(P1, V1)).toBe(`${P1}:${V1}`);
    expect(claveLinea(P1, null)).toBe(`${P1}:`);
  });
});

describe("agregarLinea", () => {
  it("suma las unidades de la misma línea (2 + 3 = 5)", () => {
    const resultado = agregarLinea(agregarLinea([], linea({ cantidad: 2 })), linea({ cantidad: 3 }));
    expect(resultado).toHaveLength(1);
    expect(resultado[0].cantidad).toBe(5);
  });

  it("tiene tope en 99 (98 + 5 = 99)", () => {
    const resultado = agregarLinea([linea({ cantidad: 98 })], linea({ cantidad: 5 }));
    expect(resultado[0].cantidad).toBe(99);
  });

  it("trata cada variante como una línea distinta", () => {
    const resultado = agregarLinea([linea()], linea({ varianteId: V2, variante: "Tipo: Cuadriculado" }));
    expect(resultado).toHaveLength(2);
  });

  it("no modifica la lista original", () => {
    const original = [linea()];
    agregarLinea(original, linea());
    expect(original[0].cantidad).toBe(1);
  });
});

describe("cambiarCantidad, quitarLinea y unidades", () => {
  const lineas = [linea({ cantidad: 2 }), linea({ productoId: P2, varianteId: null, variante: null, cantidad: 1 })];

  it("cambia la cantidad de una línea y la ajusta a 1-99", () => {
    expect(cambiarCantidad(lineas, claveLinea(P1, V1), 7)[0].cantidad).toBe(7);
    expect(cambiarCantidad(lineas, claveLinea(P1, V1), 0)[0].cantidad).toBe(1);
    expect(cambiarCantidad(lineas, claveLinea(P1, V1), 500)[0].cantidad).toBe(99);
  });

  it("ignora una cantidad no entera", () => {
    expect(cambiarCantidad(lineas, claveLinea(P1, V1), 2.5)[0].cantidad).toBe(2);
  });

  it("quita una línea", () => {
    const resultado = quitarLinea(lineas, claveLinea(P1, V1));
    expect(resultado).toHaveLength(1);
    expect(resultado[0].productoId).toBe(P2);
  });

  it("cuenta unidades (2 cuadernos + 1 lapicera = 3)", () => {
    expect(unidadesCarrito(lineas)).toBe(3);
    expect(unidadesCarrito([])).toBe(0);
  });
});

describe("totales en centavos", () => {
  it("el subtotal de una línea no tiene errores de coma flotante", () => {
    expect(subtotalLinea({ precio: 0.1, cantidad: 3 })).toBe(0.3);
  });

  it("el total suma los subtotales", () => {
    expect(totalCarrito([linea({ precio: 8500, cantidad: 2 }), linea({ productoId: P2, precio: 7500, cantidad: 1 })])).toBe(24500);
    expect(totalCarrito([linea({ precio: 0.1, cantidad: 1 }), linea({ productoId: P2, precio: 0.2, cantidad: 1 })])).toBe(0.3);
    expect(totalCarrito([])).toBe(0);
  });
});

describe("leerCarritoGuardado", () => {
  it("devuelve un carrito vacío con texto ausente, vacío o JSON roto", () => {
    expect(leerCarritoGuardado(null)).toEqual([]);
    expect(leerCarritoGuardado(undefined)).toEqual([]);
    expect(leerCarritoGuardado("")).toEqual([]);
    expect(leerCarritoGuardado("{no es json")).toEqual([]);
    expect(leerCarritoGuardado('{"a":1}')).toEqual([]);
  });

  it("restaura un carrito serializado", () => {
    const lineas = [linea({ cantidad: 3 }), linea({ productoId: P2, varianteId: null, variante: null })];
    expect(leerCarritoGuardado(serializarCarrito(lineas))).toEqual(lineas);
  });

  it("descarta las líneas corruptas sin romper", () => {
    const crudo = JSON.stringify([
      linea(),
      null,
      "texto",
      { ...linea({ productoId: P2 }), productoId: "no-es-uuid" },
      { ...linea({ productoId: P2 }), nombre: "" },
      { ...linea({ productoId: P2 }), precio: -5 },
      { ...linea({ productoId: P2 }), precio: "8500" },
      { ...linea({ productoId: P2 }), varianteId: 7 },
    ]);
    expect(leerCarritoGuardado(crudo)).toEqual([linea()]);
  });

  it("ajusta al rango una cantidad entera fuera de 1-99 y descarta la no numérica o no entera", () => {
    const base = linea({ productoId: P2, varianteId: null, variante: null });
    expect(leerCarritoGuardado(JSON.stringify([{ ...base, cantidad: 0 }]))[0].cantidad).toBe(1);
    expect(leerCarritoGuardado(JSON.stringify([{ ...base, cantidad: 100 }]))[0].cantidad).toBe(99);
    expect(leerCarritoGuardado(JSON.stringify([{ ...base, cantidad: 2.5 }]))).toEqual([]);
    expect(leerCarritoGuardado(JSON.stringify([{ ...base, cantidad: "abc" }]))).toEqual([]);
    expect(leerCarritoGuardado(JSON.stringify([{ ...base, cantidad: null }]))).toEqual([]);
  });

  it("une las líneas repetidas con tope en 99", () => {
    const resultado = leerCarritoGuardado(JSON.stringify([linea({ cantidad: 60 }), linea({ cantidad: 60 })]));
    expect(resultado).toHaveLength(1);
    expect(resultado[0].cantidad).toBe(99);
  });
});
