import { describe, expect, it } from "vitest";
import { formatearPrecio, textoCantidadProductos, textoUnidades } from "@/utils/formato";

function sinEspaciosRaros(texto: string): string {
  return texto.replace(/\s/g, " ");
}

describe("formatearPrecio", () => {
  it("formatea en pesos argentinos sin decimales", () => {
    expect(sinEspaciosRaros(formatearPrecio(8500))).toBe("$ 8.500");
    expect(sinEspaciosRaros(formatearPrecio(62000))).toBe("$ 62.000");
    expect(sinEspaciosRaros(formatearPrecio(0))).toBe("$ 0");
  });

  it("no muestra decimales", () => {
    expect(sinEspaciosRaros(formatearPrecio(1234.5))).not.toContain(",");
  });
});

describe("textoCantidadProductos", () => {
  it("usa singular y plural", () => {
    expect(textoCantidadProductos(1)).toBe("1 producto");
    expect(textoCantidadProductos(0)).toBe("0 productos");
    expect(textoCantidadProductos(29)).toBe("29 productos");
  });
});

describe("textoUnidades", () => {
  it("usa singular y plural", () => {
    expect(textoUnidades(1)).toBe("1 unidad");
    expect(textoUnidades(2)).toBe("2 unidades");
    expect(textoUnidades(99)).toBe("99 unidades");
  });
});
