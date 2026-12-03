import { describe, expect, it } from "vitest";
import { filasTransferencia } from "@/utils/transferencia";

const VACIO = { alias: null, cbu: null, holder: null, bank: null, instructions: null };

describe("filasTransferencia", () => {
  it("todas las filas configuradas, en orden", () => {
    const filas = filasTransferencia({
      alias: "libreria.blanco",
      cbu: "0000003100000000000001",
      holder: "Librería Blanco",
      bank: "Banco Ejemplo",
      instructions: "Enviá el comprobante por WhatsApp.",
    });
    expect(filas?.map((fila) => fila.etiqueta)).toEqual(["Alias", "CBU/CVU", "Titular", "Banco/billetera", "Instrucciones"]);
  });

  it("solo las configuradas", () => {
    expect(filasTransferencia({ ...VACIO, alias: "mi.alias", holder: "Blanco" })).toEqual([
      { etiqueta: "Alias", valor: "mi.alias" },
      { etiqueta: "Titular", valor: "Blanco" },
    ]);
  });

  it("ninguna configurada: null", () => {
    expect(filasTransferencia(VACIO)).toBeNull();
  });

  it("cadenas vacías o de espacios cuentan como no configuradas y el valor se recorta", () => {
    expect(filasTransferencia({ ...VACIO, alias: "   ", cbu: "", holder: "  Blanco  " })).toEqual([
      { etiqueta: "Titular", valor: "Blanco" },
    ]);
    expect(filasTransferencia({ ...VACIO, alias: "  ", bank: "" })).toBeNull();
  });
});
