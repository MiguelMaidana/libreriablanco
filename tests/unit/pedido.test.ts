import { describe, expect, it } from "vitest";
import type { LineaEnvio, ProductoCatalogo, VarianteCatalogo } from "@/types/pedidos";
import { claveLinea } from "@/utils/carrito";
import { calcularTotales, evaluarCarrito } from "@/utils/pedido";

const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const P3 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const V1 = "11111111-1111-4111-8111-111111111111";
const V2 = "22222222-2222-4222-8222-222222222222";

function producto(cambios: Partial<ProductoCatalogo> & { id: string }): ProductoCatalogo {
  return {
    slug: "producto",
    name: "Producto",
    sku: "SKU-1",
    effective_price: 1000,
    is_available: true,
    has_variants: false,
    ...cambios,
  };
}

function variante(cambios: Partial<VarianteCatalogo> & { id: string; product_id: string }): VarianteCatalogo {
  return { attribute_name: "Tipo", value: "Rayado", is_available: true, ...cambios };
}

function linea(productoId: string, cambios: Partial<LineaEnvio> = {}): LineaEnvio {
  return { productoId, varianteId: null, cantidad: 1, precioVisto: 1000, ...cambios };
}

describe("evaluarCarrito", () => {
  it("nada que cambiar: devuelve los ítems con los datos vigentes y sin cambios", () => {
    const catalogo = [producto({ id: P1, name: "Lapicera", sku: "LAP-1", slug: "lapicera" })];
    const resultado = evaluarCarrito([linea(P1, { cantidad: 3 })], catalogo, []);
    expect(resultado.cambios).toEqual([]);
    expect(resultado.items).toEqual([
      {
        productoId: P1,
        varianteId: null,
        nombre: "Lapicera",
        sku: "LAP-1",
        atributo: null,
        valorVariante: null,
        precioUnitario: 1000,
        cantidad: 3,
      },
    ]);
    expect(resultado.lineasActualizadas).toEqual([
      { productoId: P1, varianteId: null, slug: "lapicera", nombre: "Lapicera", variante: null, precio: 1000, cantidad: 3 },
    ]);
  });

  it("producto inexistente (o no visible): no disponible", () => {
    const resultado = evaluarCarrito([linea(P1)], [], []);
    expect(resultado.cambios).toEqual([{ tipo: "no-disponible", clave: claveLinea(P1, null), nombre: null }]);
    expect(resultado.items).toEqual([]);
    expect(resultado.lineasActualizadas).toEqual([]);
  });

  it("producto sin disponibilidad: no disponible, con su nombre", () => {
    const resultado = evaluarCarrito([linea(P1)], [producto({ id: P1, name: "Sobres", is_available: false })], []);
    expect(resultado.cambios).toEqual([{ tipo: "no-disponible", clave: claveLinea(P1, null), nombre: "Sobres" }]);
  });

  it("variante inexistente: no disponible", () => {
    const catalogo = [producto({ id: P1, has_variants: true })];
    const resultado = evaluarCarrito([linea(P1, { varianteId: V1 })], catalogo, []);
    expect(resultado.cambios).toHaveLength(1);
    expect(resultado.cambios[0].tipo).toBe("no-disponible");
  });

  it("variante sin disponibilidad: no disponible", () => {
    const catalogo = [producto({ id: P1, has_variants: true })];
    const variantes = [variante({ id: V1, product_id: P1, is_available: false })];
    const resultado = evaluarCarrito([linea(P1, { varianteId: V1 })], catalogo, variantes);
    expect(resultado.cambios[0].tipo).toBe("no-disponible");
    expect(resultado.items).toEqual([]);
  });

  it("variante de otro producto: no disponible", () => {
    const catalogo = [producto({ id: P1, has_variants: true }), producto({ id: P2, has_variants: true })];
    const variantes = [variante({ id: V1, product_id: P2 })];
    const resultado = evaluarCarrito([linea(P1, { varianteId: V1 })], catalogo, variantes);
    expect(resultado.cambios[0].tipo).toBe("no-disponible");
  });

  it("producto con variantes: ignora el is_available del producto y usa el de la variante", () => {
    const catalogo = [producto({ id: P1, has_variants: true, is_available: false, name: "Rivadavia" })];
    const variantes = [variante({ id: V1, product_id: P1, value: "Cuadriculado" })];
    const resultado = evaluarCarrito([linea(P1, { varianteId: V1 })], catalogo, variantes);
    expect(resultado.cambios).toEqual([]);
    expect(resultado.items[0]).toMatchObject({ varianteId: V1, atributo: "Tipo", valorVariante: "Cuadriculado" });
    expect(resultado.lineasActualizadas[0].variante).toBe("Tipo: Cuadriculado");
  });

  it("producto con variantes sin variante elegida, o variante en producto sin variantes: no disponible", () => {
    const conVariantes = [producto({ id: P1, has_variants: true })];
    expect(evaluarCarrito([linea(P1)], conVariantes, []).cambios[0].tipo).toBe("no-disponible");

    const sinVariantes = [producto({ id: P2 })];
    const variantes = [variante({ id: V1, product_id: P2 })];
    expect(evaluarCarrito([linea(P2, { varianteId: V1 })], sinVariantes, variantes).cambios[0].tipo).toBe(
      "no-disponible",
    );
  });

  it("precio cambiado: informa el cambio, usa el precio vigente y conserva el ítem", () => {
    const catalogo = [producto({ id: P1, name: "Lapicera", effective_price: 1200 })];
    const resultado = evaluarCarrito([linea(P1, { precioVisto: 1000, cantidad: 2 })], catalogo, []);
    expect(resultado.cambios).toEqual([
      { tipo: "precio", clave: claveLinea(P1, null), nombre: "Lapicera", anterior: 1000, actual: 1200 },
    ]);
    expect(resultado.items[0].precioUnitario).toBe(1200);
    expect(resultado.lineasActualizadas[0].precio).toBe(1200);
  });

  it("compara el precio en centavos (sin falsos cambios por coma flotante)", () => {
    const catalogo = [producto({ id: P1, effective_price: 0.3 })];
    expect(evaluarCarrito([linea(P1, { precioVisto: 0.1 + 0.2 })], catalogo, []).cambios).toEqual([]);
    expect(evaluarCarrito([linea(P1, { precioVisto: 0.31 })], catalogo, []).cambios).toHaveLength(1);
  });

  it("varios cambios a la vez", () => {
    const catalogo = [
      producto({ id: P1, name: "Uno", effective_price: 2000 }),
      producto({ id: P2, name: "Dos", is_available: false }),
      producto({ id: P3, name: "Tres" }),
    ];
    const resultado = evaluarCarrito(
      [linea(P1, { precioVisto: 1500 }), linea(P2), linea(P3, { cantidad: 4 })],
      catalogo,
      [],
    );
    expect(resultado.cambios.map((cambio) => cambio.tipo)).toEqual(["precio", "no-disponible"]);
    expect(resultado.items.map((item) => item.productoId)).toEqual([P1, P3]);
    expect(resultado.lineasActualizadas.map((l) => l.productoId)).toEqual([P1, P3]);
  });

  it("rechaza líneas repetidas", () => {
    const catalogo = [producto({ id: P1 })];
    expect(() => evaluarCarrito([linea(P1), linea(P1)], catalogo, [])).toThrow();
  });
});

describe("calcularTotales", () => {
  it("suma en centavos, sin errores de coma flotante (0.1 + 0.2)", () => {
    const base = { productoId: P1, varianteId: null, nombre: "x", sku: null, atributo: null, valorVariante: null };
    const totales = calcularTotales([
      { ...base, precioUnitario: 0.1, cantidad: 1 },
      { ...base, precioUnitario: 0.2, cantidad: 1 },
    ]);
    expect(totales).toEqual({ subtotal: 0.3, total: 0.3 });
  });

  it("multiplica por la cantidad y el subtotal es igual al total", () => {
    const base = { productoId: P1, varianteId: null, nombre: "x", sku: null, atributo: null, valorVariante: null };
    const totales = calcularTotales([
      { ...base, precioUnitario: 8500, cantidad: 2 },
      { ...base, precioUnitario: 1999.99, cantidad: 3 },
    ]);
    expect(totales.subtotal).toBe(22999.97);
    expect(totales.total).toBe(totales.subtotal);
  });

  it("sin ítems da 0", () => {
    expect(calcularTotales([])).toEqual({ subtotal: 0, total: 0 });
  });
});
