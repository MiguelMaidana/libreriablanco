import { describe, expect, it } from "vitest";
import { ajustarPagina, listaDePaginas, rangoDePagina, TAMANO_PAGINA, totalPaginas } from "@/utils/paginacion";

describe("paginación", () => {
  it("el tamaño de página es 24", () => {
    expect(TAMANO_PAGINA).toBe(24);
  });

  it("calcula el total de páginas", () => {
    expect(totalPaginas(0)).toBe(1);
    expect(totalPaginas(1)).toBe(1);
    expect(totalPaginas(24)).toBe(1);
    expect(totalPaginas(25)).toBe(2);
    expect(totalPaginas(29)).toBe(2);
    expect(totalPaginas(48)).toBe(2);
    expect(totalPaginas(49)).toBe(3);
  });

  it("una página inválida pasa a 1", () => {
    for (const pagina of [0, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(ajustarPagina(pagina, 100)).toBe(1);
    }
  });

  it("una página mayor que la última pasa a la última", () => {
    expect(ajustarPagina(9, 29)).toBe(2);
    expect(ajustarPagina(2, 29)).toBe(2);
    expect(ajustarPagina(3, 0)).toBe(1);
  });

  it("calcula el rango de la página", () => {
    expect(rangoDePagina(1)).toEqual({ desde: 0, hasta: 23 });
    expect(rangoDePagina(2)).toEqual({ desde: 24, hasta: 47 });
  });

  it("arma la lista de páginas", () => {
    expect(listaDePaginas(1, 1)).toEqual([1]);
    expect(listaDePaginas(1, 2)).toEqual([1, 2]);
    expect(listaDePaginas(2, 3)).toEqual([1, 2, 3]);
    expect(listaDePaginas(1, 10)).toEqual([1, 2, "...", 10]);
    expect(listaDePaginas(5, 10)).toEqual([1, "...", 4, 5, 6, "...", 10]);
    expect(listaDePaginas(10, 10)).toEqual([1, "...", 9, 10]);
    expect(listaDePaginas(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });
});
