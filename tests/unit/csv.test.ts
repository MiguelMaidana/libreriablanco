import { describe, expect, it } from "vitest";
import { generarCsv, leerCsv } from "@/utils/csv";

function filas(texto: string): string[][] {
  const lectura = leerCsv(texto);
  if (!lectura.ok) throw new Error(`no se pudo leer: ${lectura.motivo}`);
  return lectura.filas;
}

describe("lector CSV (CA-15)", () => {
  it("detecta el separador ; (Excel en español) y ,", () => {
    const punto = leerCsv("sku;nombre;precio\nA1;Cuaderno;1500");
    const coma = leerCsv("sku,nombre,precio\nA1,Cuaderno,1500");
    expect(punto.ok && punto.separador).toBe(";");
    expect(coma.ok && coma.separador).toBe(",");
    expect(filas("sku;nombre;precio\nA1;Cuaderno;1500")).toEqual(filas("sku,nombre,precio\nA1,Cuaderno,1500"));
  });

  it("con ; como separador, la coma decimal no confunde la detección", () => {
    const lectura = leerCsv("sku;nombre;precio\nA1;Cuaderno;12.500,50");
    expect(lectura.ok && lectura.separador).toBe(";");
    expect(filas("sku;nombre;precio\nA1;Cuaderno;12.500,50")[1]).toEqual(["A1", "Cuaderno", "12.500,50"]);
  });

  it("quita el BOM de UTF-8 y da lo mismo con o sin BOM", () => {
    expect(filas("﻿sku;nombre\nA1;Uno")).toEqual(filas("sku;nombre\nA1;Uno"));
    expect(filas("﻿sku;nombre\nA1;Uno")[0][0]).toBe("sku");
  });

  it("entiende comillas, comillas dobles y separadores dentro de un campo", () => {
    expect(filas('sku;descripcion\nA1;"Cuaderno; tapa ""dura"""')[1]).toEqual(["A1", 'Cuaderno; tapa "dura"']);
  });

  it("acepta saltos de línea dentro de un campo entre comillas", () => {
    expect(filas('sku;descripcion\nA1;"línea 1\nlínea 2"\nA2;ok')).toEqual([
      ["sku", "descripcion"],
      ["A1", "línea 1\nlínea 2"],
      ["A2", "ok"],
    ]);
  });

  it("acepta CRLF, LF y CR como fin de línea y descarta las filas vacías", () => {
    const esperado = [["a", "b"], ["1", "2"], ["3", "4"]];
    expect(filas("a;b\r\n1;2\r\n3;4\r\n")).toEqual(esperado);
    expect(filas("a;b\n1;2\n\n3;4\n")).toEqual(esperado);
    expect(filas("a;b\r1;2\r3;4")).toEqual(esperado);
  });

  it("conserva las celdas vacías", () => {
    expect(filas("a;b;c\n1;;3")[1]).toEqual(["1", "", "3"]);
    expect(filas("a;b;c\n;;")[1]).toEqual(["", "", ""]);
  });

  it("archivo vacío o solo espacios: motivo vacio", () => {
    expect(leerCsv("")).toEqual({ ok: false, motivo: "vacio" });
    expect(leerCsv("  \n \r\n")).toEqual({ ok: false, motivo: "vacio" });
    expect(leerCsv("﻿")).toEqual({ ok: false, motivo: "vacio" });
  });

  it("separador no reconocido (tabulación, barra vertical o una sola columna): motivo separador", () => {
    expect(leerCsv("sku\tnombre\nA1\tUno")).toEqual({ ok: false, motivo: "separador" });
    expect(leerCsv("sku|nombre\nA1|Uno")).toEqual({ ok: false, motivo: "separador" });
    expect(leerCsv("sku\nA1")).toEqual({ ok: false, motivo: "separador" });
  });

  it("comillas sin cerrar: motivo comillas", () => {
    expect(leerCsv('sku;nombre\nA1;"sin cerrar')).toEqual({ ok: false, motivo: "comillas" });
  });
});

describe("generador CSV", () => {
  it("escapa comillas, separadores y saltos de línea, y termina cada línea con CRLF", () => {
    const csv = generarCsv([["sku", "descripcion"], ["A1", 'dice "hola"; chau'], ["A2", "a\nb"]]);
    expect(csv).toBe('sku;descripcion\r\nA1;"dice ""hola""; chau"\r\nA2;"a\nb"\r\n');
  });

  it("con BOM lo antepone, y lo que genera se vuelve a leer igual", () => {
    const original = [["sku", "nombre", "precio"], ["A1", 'Cuaderno "x"', "12.500,50"]];
    const csv = generarCsv(original, { conBom: true });
    expect(csv.startsWith("﻿")).toBe(true);
    expect(filas(csv)).toEqual(original);
  });

  it("con separador coma, los campos con coma van entre comillas", () => {
    expect(generarCsv([["a", "1,5"]], { separador: "," })).toBe('a,"1,5"\r\n');
  });
});
