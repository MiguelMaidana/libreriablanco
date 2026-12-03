import { describe, expect, it } from "vitest";
import { hrefInternoSeguro, hrefTelefono, urlHttpsSegura } from "@/utils/enlaces-seguros";

describe("hrefInternoSeguro", () => {
  it("acepta rutas internas", () => {
    expect(hrefInternoSeguro("/tienda", "/")).toBe("/tienda");
    expect(hrefInternoSeguro("/", "/tienda")).toBe("/");
    expect(hrefInternoSeguro("/tienda?categoria=arte", "/")).toBe("/tienda?categoria=arte");
  });

  it("rechaza javascript:, //host, http: y valores vacíos", () => {
    for (const valor of ["javascript:alert(1)", "//host.example", "http://host.example", "https://host.example", "", "tienda", "/\\host.example", "/a\nb", null, undefined]) {
      expect(hrefInternoSeguro(valor, "/tienda")).toBe("/tienda");
    }
  });
});

describe("urlHttpsSegura", () => {
  it("acepta https", () => {
    expect(urlHttpsSegura("https://instagram.example/libreria")).toBe("https://instagram.example/libreria");
  });

  it("rechaza javascript:, http: y texto que no es URL", () => {
    for (const valor of ["javascript:alert(1)", "http://host.example", "//host.example", "no es url", "", "   ", null, undefined]) {
      expect(urlHttpsSegura(valor)).toBeNull();
    }
  });
});

describe("hrefTelefono", () => {
  it("arma tel: con + y dígitos", () => {
    expect(hrefTelefono("+54 11 5555-0123 (ejemplo)")).toBe("tel:+541155550123");
    expect(hrefTelefono("011 5555-0123")).toBe("tel:01155550123");
  });

  it("devuelve null con texto vacío o sin dígitos", () => {
    for (const valor of ["", "   ", "sin teléfono", "+", null, undefined]) {
      expect(hrefTelefono(valor)).toBeNull();
    }
  });

  it("solo deja un + inicial y dígitos (el resto del texto se descarta)", () => {
    expect(hrefTelefono("javascript:alert(1) 123")).toBe("tel:1123");
  });
});
