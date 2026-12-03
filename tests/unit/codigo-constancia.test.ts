import { describe, expect, it } from "vitest";
import { ALFABETO_CONSTANCIA, generarCodigoConstancia } from "@/utils/codigo-constancia";

describe("generarCodigoConstancia", () => {
  it("tiene el formato ARR-XXXXXXXX con el alfabeto sin ambiguos", () => {
    const codigo = generarCodigoConstancia(Math.random);
    expect(codigo).toMatch(/^ARR-[A-Z2-9]{8}$/);
    expect(codigo.slice(4)).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
  });

  it("el alfabeto no tiene 0, O, 1, I ni L", () => {
    for (const ambiguo of ["0", "O", "1", "I", "L"]) expect(ALFABETO_CONSTANCIA).not.toContain(ambiguo);
  });

  it("es determinista con el azar inyectado y cubre los extremos del alfabeto", () => {
    expect(generarCodigoConstancia(() => 0)).toBe("ARR-AAAAAAAA");
    expect(generarCodigoConstancia(() => 0.999999)).toBe("ARR-99999999");
    const secuencia = [0, 1 / 31, 2 / 31, 3 / 31, 4 / 31, 5 / 31, 6 / 31, 7 / 31];
    let posicion = 0;
    expect(generarCodigoConstancia(() => secuencia[posicion++] + 0.001)).toBe("ARR-ABCDEFGH");
  });

  it("nunca se sale del alfabeto aunque el azar devuelva 1", () => {
    expect(generarCodigoConstancia(() => 1)).toBe("ARR-99999999");
  });
});
