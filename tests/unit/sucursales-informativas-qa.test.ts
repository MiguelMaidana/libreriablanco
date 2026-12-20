import { describe, expect, it } from "vitest";
import { esUrlMapsValida, normalizarUrlMaps } from "@/utils/maps";

describe("QA cruzado de enlaces de Maps", () => {
  it("aplica el límite de 500 caracteres después de normalizar el enlace", () => {
    const prefijo = "https://www.google.com/maps/";
    const exacta = `${prefijo}${"a".repeat(500 - prefijo.length)}`;
    const excedida = `${exacta}a`;

    expect(exacta).toHaveLength(500);
    expect(esUrlMapsValida(exacta)).toBe(true);
    expect(esUrlMapsValida(excedida)).toBe(false);
    expect(esUrlMapsValida(normalizarUrlMaps(` ${exacta} `))).toBe(true);
    expect(esUrlMapsValida(normalizarUrlMaps(` ${excedida} `))).toBe(false);
  });

  it.each([
    "https://www.google.com./maps/place/ejemplo",
    "https://www.google.com\\@sitio-ajeno.example/maps/place/ejemplo",
    "https://maps.app.goo.gl/codigo.ejemplo",
    "https://maps.app.goo.gl/codigo/extra",
  ])("rechaza autoridad/ruta que parece Maps pero no está en la lista cerrada: %s", (url) => {
    expect(esUrlMapsValida(url)).toBe(false);
  });
});
