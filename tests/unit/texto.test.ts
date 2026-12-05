import { describe, expect, it } from "vitest";
import { eliminarCaracteresDeControl, limpiarTexto, limpiarTextoMultilinea, normalizarEmail } from "@/utils/texto";

describe("eliminarCaracteresDeControl", () => {
  it("quita el byte nulo", () => {
    expect(eliminarCaracteresDeControl("a\u0000b")).toBe("ab");
  });

  it("quita los controles de \\u0001 a \\u001F y \\u007F", () => {
    expect(eliminarCaracteresDeControl("a\u0001b\u0009c\u000Ad\u001Fe\u007Ff")).toBe("abcdef");
  });

  it("conserva espacios, acentos y emojis", () => {
    expect(eliminarCaracteresDeControl("Ñandú café 📓")).toBe("Ñandú café 📓");
  });
});

describe("limpiarTextoMultilinea", () => {
  it("normaliza CRLF y CR a salto de línea y conserva los renglones del medio", () => {
    expect(limpiarTextoMultilinea("uno\r\ndos\rtres\ncuatro")).toBe("uno\ndos\ntres\ncuatro");
  });

  it("quita el resto de los controles, incluida la tabulación y el byte nulo", () => {
    expect(limpiarTextoMultilinea("a\u0000b\tc\u0001d\u007Fe")).toBe("abcde");
  });

  it("recorta los extremos (también saltos de línea)", () => {
    expect(limpiarTextoMultilinea("  \n hola\nmundo \r\n ")).toBe("hola\nmundo");
  });

  it("conserva acentos y emojis", () => {
    expect(limpiarTextoMultilinea("Ñandú\ncafé 📓")).toBe("Ñandú\ncafé 📓");
  });
});

describe("limpiarTexto", () => {
  it("quita controles y espacios de los extremos", () => {
    expect(limpiarTexto("  Ana\u0000 María  ", 60)).toBe("Ana María");
  });

  it("recorta al máximo", () => {
    expect(limpiarTexto("abcdefghij", 4)).toBe("abcd");
  });
});

describe("normalizarEmail", () => {
  it("recorta y pasa a minúsculas", () => {
    expect(normalizarEmail("  Ana.Perez@Correo.EXAMPLE ")).toBe("ana.perez@correo.example");
  });
});
