import { describe, expect, it } from "vitest";
import { armarHrefTienda, leerParametrosTienda } from "@/utils/tienda-params";

const categorias = ["cuadernos", "escritura", "arte"];

describe("leerParametrosTienda", () => {
  it("usa los valores por defecto sin parámetros", () => {
    expect(leerParametrosTienda({}, categorias)).toEqual({ q: "", categoria: null, orden: "destacados", pagina: 1 });
  });

  it("lee búsqueda, categoría, orden y página válidos", () => {
    expect(
      leerParametrosTienda({ q: " rivadavia ", categoria: "cuadernos", orden: "precio-asc", pagina: "2" }, categorias),
    ).toEqual({ q: "rivadavia", categoria: "cuadernos", orden: "precio-asc", pagina: 2 });
  });

  it("acepta los 5 órdenes", () => {
    for (const orden of ["destacados", "precio-asc", "precio-desc", "nombre", "novedades"]) {
      expect(leerParametrosTienda({ orden }, categorias).orden).toBe(orden);
    }
  });

  it("filtra el byte nulo y otros caracteres de control de q (?q=%00 equivale a una búsqueda vacía)", () => {
    expect(leerParametrosTienda({ q: "\u0000" }, categorias).q).toBe("");
    expect(leerParametrosTienda({ q: " cua\u0000derno\u0007 " }, categorias).q).toBe("cuaderno");
  });

  it("ignora un orden desconocido", () => {
    expect(leerParametrosTienda({ orden: "al-azar" }, categorias).orden).toBe("destacados");
  });

  it("ignora una categoría que no existe", () => {
    expect(leerParametrosTienda({ categoria: "no-existe" }, categorias).categoria).toBeNull();
  });

  it("con un parámetro repetido toma el primer valor", () => {
    expect(
      leerParametrosTienda({ q: ["uno", "dos"], categoria: ["arte", "cuadernos"], orden: ["nombre", "precio-asc"] }, categorias),
    ).toMatchObject({ q: "uno", categoria: "arte", orden: "nombre" });
  });

  it("una página inválida vale 1", () => {
    for (const pagina of ["abc", "0", "-3", "2.5", "", "1e3", "99999999999999999999"]) {
      expect(leerParametrosTienda({ pagina }, categorias).pagina).toBe(1);
    }
  });

  it("recorta la búsqueda a 100 caracteres", () => {
    expect(leerParametrosTienda({ q: "a".repeat(300) }, categorias).q).toHaveLength(100);
  });
});

describe("armarHrefTienda", () => {
  it("omite los valores por defecto", () => {
    expect(armarHrefTienda()).toBe("/tienda");
    expect(armarHrefTienda({ q: "", categoria: null, orden: "destacados", pagina: 1 })).toBe("/tienda");
  });

  it("incluye solo lo que no es por defecto", () => {
    expect(armarHrefTienda({ categoria: "arte" })).toBe("/tienda?categoria=arte");
    expect(armarHrefTienda({ orden: "novedades", pagina: 2 })).toBe("/tienda?orden=novedades&pagina=2");
  });

  it("codifica la búsqueda", () => {
    const href = armarHrefTienda({ q: "lápiz & goma" });
    expect(new URL(href, "http://localhost").searchParams.get("q")).toBe("lápiz & goma");
  });
});
