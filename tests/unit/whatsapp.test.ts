import { describe, expect, it } from "vitest";
import {
  armarUrlWhatsApp,
  esNumeroWhatsApp,
  mensajeArrepentimiento,
  mensajeConsultaGeneral,
  mensajeListaUtiles,
  mensajeProducto,
} from "@/utils/whatsapp";

describe("esNumeroWhatsApp", () => {
  it("acepta solo dígitos de 8 a 15", () => {
    expect(esNumeroWhatsApp("541155550123")).toBe(true);
    expect(esNumeroWhatsApp("12345678")).toBe(true);
    expect(esNumeroWhatsApp("123456789012345")).toBe(true);
  });

  it("rechaza lo demás", () => {
    for (const numero of ["1234567", "1234567890123456", "+541155550123", "54 11 5555", "abc", "", null, undefined]) {
      expect(esNumeroWhatsApp(numero)).toBe(false);
    }
  });
});

describe("armarUrlWhatsApp", () => {
  it("arma la URL de wa.me con el mensaje codificado", () => {
    const url = armarUrlWhatsApp("541155550123", "Hola, quería consultar por:\nCuaderno — Rayado & más #1?");
    expect(url).not.toBeNull();
    expect(url!.startsWith("https://wa.me/541155550123?text=")).toBe(true);
    const texto = new URL(url!).searchParams.get("text");
    expect(texto).toBe("Hola, quería consultar por:\nCuaderno — Rayado & más #1?");
    // Los caracteres reservados quedaron codificados.
    const consulta = url!.split("?text=")[1];
    expect(consulta).not.toMatch(/[\n&#? ]/);
    expect(consulta).toContain("%0A");
    expect(consulta).toContain("%26");
    expect(consulta).toContain("%23");
    expect(consulta).toContain("%3F");
  });

  it("devuelve null si el número falta o es inválido", () => {
    expect(armarUrlWhatsApp(null, "hola")).toBeNull();
    expect(armarUrlWhatsApp(undefined, "hola")).toBeNull();
    expect(armarUrlWhatsApp("abc", "hola")).toBeNull();
    expect(armarUrlWhatsApp("", "hola")).toBeNull();
  });
});

describe("mensajes", () => {
  it("consulta general", () => {
    expect(mensajeConsultaGeneral()).toBe("Hola, quería hacer una consulta.");
  });

  it("producto sin variante", () => {
    expect(mensajeProducto("Cuaderno Rivadavia A4")).toBe("Hola, quería consultar por:\nCuaderno Rivadavia A4");
  });

  it("producto con variante", () => {
    expect(mensajeProducto("Cuaderno Rivadavia A4", "Rayado")).toBe(
      "Hola, quería consultar por:\nCuaderno Rivadavia A4 — Rayado",
    );
  });

  it("arrepentimiento con el código de constancia", () => {
    expect(mensajeArrepentimiento("ARR-ABCD2345")).toBe(
      "Hola, solicité el botón de arrepentimiento. Código de constancia: ARR-ABCD2345.",
    );
  });

  it("lista de útiles", () => {
    expect(mensajeListaUtiles()).toBe("Hola, quiero mandarles mi lista de útiles para que me la armen.");
  });
});
