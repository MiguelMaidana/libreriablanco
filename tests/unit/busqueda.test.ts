import { describe, expect, it } from "vitest";
import { escaparLike, normalizarTexto, palabrasDeBusqueda } from "@/utils/busqueda";

describe("normalizarTexto", () => {
  it("pasa a minúsculas", () => {
    expect(normalizarTexto("RIVADAVIA")).toBe("rivadavia");
  });

  it("quita acentos", () => {
    expect(normalizarTexto("RIVADAVÍA Éxito Emecé")).toBe("rivadavia exito emece");
  });

  it("convierte la ñ en n", () => {
    expect(normalizarTexto("Ñandú Cañón")).toBe("nandu canon");
  });
});

describe("escaparLike", () => {
  it("escapa %, _ y \\", () => {
    expect(escaparLike("100%")).toBe("100\\%");
    expect(escaparLike("a_b")).toBe("a\\_b");
    expect(escaparLike("a\\b")).toBe("a\\\\b");
  });

  it("deja igual un texto sin comodines", () => {
    expect(escaparLike("cuaderno")).toBe("cuaderno");
  });
});

describe("palabrasDeBusqueda", () => {
  it("separa por espacios y normaliza", () => {
    expect(palabrasDeBusqueda("  Cuaderno   RIVADAVÍA ")).toEqual(["cuaderno", "rivadavia"]);
  });

  it("devuelve una lista vacía con texto vacío", () => {
    expect(palabrasDeBusqueda("   ")).toEqual([]);
  });

  it("recorta el texto a 100 caracteres", () => {
    const largo = "a".repeat(150);
    const palabras = palabrasDeBusqueda(largo);
    expect(palabras).toHaveLength(1);
    expect(palabras[0]).toHaveLength(100);
  });

  it("elimina el byte nulo y otros caracteres de control", () => {
    expect(palabrasDeBusqueda("\u0000")).toEqual([]);
    expect(palabrasDeBusqueda("cua\u0000derno\u0001 \u007Frivadavia")).toEqual(["cuaderno", "rivadavia"]);
  });

  it("un ISBN con guiones se busca sin guiones y sin guiones queda igual", () => {
    expect(palabrasDeBusqueda("978-950-07-1234-5")).toEqual(["9789500712345"]);
    expect(palabrasDeBusqueda("9789500712345")).toEqual(["9789500712345"]);
    expect(palabrasDeBusqueda("0-306-40615-X")).toEqual(["030640615x"]);
    expect(palabrasDeBusqueda("borges 978-950-07-1234-5")).toEqual(["borges", "9789500712345"]);
  });

  it("lo que no tiene forma de ISBN conserva sus guiones", () => {
    expect(palabrasDeBusqueda("sku-12")).toEqual(["sku-12"]);
    expect(palabrasDeBusqueda("1-2-3")).toEqual(["1-2-3"]);
    expect(palabrasDeBusqueda("a-b-c-d-e-f-g-h-i-j")).toEqual(["a-b-c-d-e-f-g-h-i-j"]);
    expect(palabrasDeBusqueda("978-950-07-1234-5-1-2-3")).toEqual(["978-950-07-1234-5-1-2-3"]);
  });

  it("toma como máximo 6 palabras", () => {
    expect(palabrasDeBusqueda("uno dos tres cuatro cinco seis siete ocho")).toEqual([
      "uno",
      "dos",
      "tres",
      "cuatro",
      "cinco",
      "seis",
    ]);
  });
});
