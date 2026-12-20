import { describe, expect, it } from "vitest";
import { esUrlMapsValida, normalizarUrlMaps, urlComoLlegarMaps, urlIndicacionesMaps, urlMapaEmbebido } from "@/utils/maps";

describe("URLs de Google Maps de sucursales", () => {
  it("codifica direcciones y omite URL derivada cuando no hay dirección", () => {
    expect(urlIndicacionesMaps("Av. Siempre Viva 123 (ejemplo)"))
      .toBe("https://www.google.com/maps/dir/?api=1&destination=Av.%20Siempre%20Viva%20123%20(ejemplo)");
    expect(urlMapaEmbebido(" Av. Siempre Viva 123 (ejemplo) ")).toContain("Av.%20Siempre%20Viva%20123");
    expect(urlIndicacionesMaps("  ")).toBeNull();
    expect(urlMapaEmbebido(null)).toBeNull();
  });

  it("acepta solo hosts y rutas aprobados de Maps", () => {
    for (const host of ["google.com", "www.google.com", "maps.google.com", "google.com.ar", "www.google.com.ar"]) {
      expect(esUrlMapsValida(`https://${host}/maps/place/ejemplo`), host).toBe(true);
    }
    expect(esUrlMapsValida("https://maps.app.goo.gl/codigoEjemplo")).toBe(true);
  });

  it("rechaza vectores maliciosos y formas que el flujo de guardado debe normalizar", () => {
    const invalidas = [
      "https://nombre@www.google.com/maps/place/ejemplo",
      "https://www.google.com@sitio-ajeno.example/maps/place/ejemplo",
      "https://www.google.com:444/maps/place/ejemplo",
      "http://www.google.com/maps/place/ejemplo",
      "https://www.google.com.evil/maps/place/ejemplo",
      "https://www.google.com.sitio-ajeno.example/maps/place/ejemplo",
      "https://www.google.com/search?q=ejemplo",
      "https://maps.app.goo.gl/",
      "https://sitio-ajeno.example/maps/place/ejemplo",
      "https://falso.google.com/maps/place/ejemplo",
      "HTTPS://WWW.GOOGLE.COM/maps/place/ejemplo",
      " https://www.google.com/maps/place/ejemplo ",
      "javascript:alert(1)",
      "https://www.google.com/maps/place/ejemplo\n",
      "https://www.google.com/maps/../search",
      "https://www.google.com/maps/%2e%2e/search",
      `https://www.google.com/maps/${"a".repeat(500)}`,
    ];
    for (const valor of invalidas) expect(esUrlMapsValida(valor), valor).toBe(false);
    expect(normalizarUrlMaps(" HTTPS://WWW.GOOGLE.COM/maps/place/ejemplo "))
      .toBe("https://www.google.com/maps/place/ejemplo");
  });

  it("prefiere manual válido solo para Cómo llegar y lo revalida al renderizar", () => {
    const direccion = "Calle Uno 42 (ejemplo)";
    const manual = "https://maps.google.com/maps/place/manual";
    expect(urlComoLlegarMaps(direccion, manual)).toBe(manual);
    expect(urlMapaEmbebido(direccion)).toContain(encodeURIComponent(direccion));
    expect(urlComoLlegarMaps(direccion, "https://sitio-ajeno.example/"))
      .toBe(urlIndicacionesMaps(direccion));
    expect(urlComoLlegarMaps(null, manual)).toBeNull();
  });
});
