import { describe, expect, it } from "vitest";
import type { ProductoTarjeta } from "@/types/catalogo";
import { modeloTarjeta } from "@/utils/tarjeta-producto";

function producto(cambios: Partial<ProductoTarjeta> = {}): ProductoTarjeta {
  return {
    id: "id-1",
    slug: "cuaderno",
    name: "Cuaderno",
    brand: "Rivadavia",
    image_path: null,
    price: 1000,
    promo_price: null,
    effective_price: 1000,
    is_offer: false,
    is_new: false,
    is_available: true,
    has_variants: false,
    category_name: "Cuadernos",
    category_icon: "📓",
    ...cambios,
  };
}

describe("modeloTarjeta", () => {
  it("producto en oferta: badge OFERTA, precio vigente y precio anterior", () => {
    const modelo = modeloTarjeta(producto({ is_offer: true, promo_price: 800, effective_price: 800 }));
    expect(modelo.badge).toBe("OFERTA");
    expect(modelo.precioVigente).toBe(800);
    expect(modelo.precioAnterior).toBe(1000);
  });

  it("producto nuevo: badge NUEVO", () => {
    expect(modeloTarjeta(producto({ is_new: true })).badge).toBe("NUEVO");
  });

  it("oferta y novedad a la vez: un solo badge, OFERTA", () => {
    const modelo = modeloTarjeta(producto({ is_offer: true, is_new: true, promo_price: 800, effective_price: 800 }));
    expect(modelo.badge).toBe("OFERTA");
  });

  it("sin oferta ni novedad: sin badge y sin precio anterior", () => {
    const modelo = modeloTarjeta(producto());
    expect(modelo.badge).toBeNull();
    expect(modelo.precioAnterior).toBeNull();
    expect(modelo.precioVigente).toBe(1000);
  });

  it("no disponible: muestra Sin disponibilidad", () => {
    expect(modeloTarjeta(producto({ is_available: false })).textoDisponibilidad).toBe("Sin disponibilidad");
    expect(modeloTarjeta(producto({ is_available: true })).textoDisponibilidad).toBeNull();
  });

  it("agregable: sin variantes y con disponibilidad; con variantes lleva al detalle", () => {
    const simple = modeloTarjeta(producto());
    expect(simple.id).toBe("id-1");
    expect(simple.tieneVariantes).toBe(false);
    expect(simple.agregable).toBe(true);

    const conVariantes = modeloTarjeta(producto({ has_variants: true }));
    expect(conVariantes.tieneVariantes).toBe(true);
    expect(conVariantes.agregable).toBe(false);

    const sinDisponibilidad = modeloTarjeta(producto({ is_available: false }));
    expect(sinDisponibilidad.agregable).toBe(false);
  });

  it("el modelo no contiene SKU ni stock", () => {
    const conSku = { ...producto(), sku: "EJ-SECRETO-123", stock: 50 } as ProductoTarjeta;
    const modelo = modeloTarjeta(conSku);
    const texto = JSON.stringify(modelo);
    expect(Object.keys(modelo)).not.toContain("sku");
    expect(Object.keys(modelo)).not.toContain("stock");
    expect(texto).not.toContain("EJ-SECRETO-123");
  });
});
