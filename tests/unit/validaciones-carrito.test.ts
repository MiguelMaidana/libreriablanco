import { describe, expect, it } from "vitest";
import { validarLineasCarrito } from "@/lib/validations/carrito";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const V1 = "33333333-3333-4333-8333-333333333333";

function linea(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return { productoId: P1, varianteId: null, cantidad: 2, precioVisto: 8500, ...parcial };
}

function unoMalo(parcial: Record<string, unknown>): boolean {
  return validarLineasCarrito([linea(parcial)]).ok;
}

describe("validarLineasCarrito", () => {
  it("acepta líneas válidas (con y sin variante)", () => {
    const resultado = validarLineasCarrito([linea(), linea({ productoId: P2, varianteId: V1, cantidad: 99, precioVisto: 0.5 })]);
    expect(resultado).toEqual({
      ok: true,
      lineas: [
        { productoId: P1, varianteId: null, cantidad: 2, precioVisto: 8500 },
        { productoId: P2, varianteId: V1, cantidad: 99, precioVisto: 0.5 },
      ],
    });
  });

  it("rechaza (no ajusta) una cantidad no numérica, no entera o fuera de 1-99", () => {
    for (const cantidad of [0, -1, 100, 2.5, "2", "abc", null, undefined, NaN, Infinity]) {
      expect(unoMalo({ cantidad })).toBe(false);
    }
  });

  it("rechaza un precio visto negativo, cero, NaN, infinito o de otro tipo", () => {
    for (const precioVisto of [-5, 0, NaN, Infinity, "8500", null, undefined]) {
      expect(unoMalo({ precioVisto })).toBe(false);
    }
  });

  it("rechaza uuid inválidos", () => {
    for (const productoId of ["no-es-uuid", "", 5, null, undefined, ` ${P1}`]) {
      expect(unoMalo({ productoId })).toBe(false);
    }
    for (const varianteId of ["no-es-uuid", "", 5, undefined]) {
      expect(unoMalo({ varianteId })).toBe(false);
    }
  });

  it("rechaza una lista vacía, más de 50 líneas y cualquier cosa que no sea una lista", () => {
    expect(validarLineasCarrito([]).ok).toBe(false);
    const muchas = Array.from({ length: 51 }, (_, indice) =>
      linea({ productoId: `00000000-0000-4000-8000-${String(indice).padStart(12, "0")}` }),
    );
    expect(validarLineasCarrito(muchas).ok).toBe(false);
    expect(validarLineasCarrito(muchas.slice(0, 50)).ok).toBe(true);
    for (const valor of [null, undefined, "x", 5, {}, [null], ["texto"], [[]]]) {
      expect(validarLineasCarrito(valor).ok).toBe(false);
    }
  });

  it("rechaza claves repetidas", () => {
    expect(validarLineasCarrito([linea(), linea({ cantidad: 3 })]).ok).toBe(false);
    expect(validarLineasCarrito([linea({ productoId: P1.toUpperCase() }), linea()]).ok).toBe(false);
  });

  it("ignora los campos extra: nombre, SKU y precio de verdad salen de la base", () => {
    const resultado = validarLineasCarrito([linea({ nombre: "Hack", sku: "X", precio: 1, total: 1 })]);
    expect(resultado.ok && resultado.lineas[0]).toEqual({ productoId: P1, varianteId: null, cantidad: 2, precioVisto: 8500 });
  });
});
