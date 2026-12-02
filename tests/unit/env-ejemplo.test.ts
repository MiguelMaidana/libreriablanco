import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// CA-07: .env.ejemplo lista las variables del contrato sin valores reales.
const contenido = readFileSync(resolve(__dirname, "../../.env.ejemplo"), "utf8");

const asignaciones = contenido
  .split(/\r?\n/)
  .filter((linea) => linea.trim() !== "" && !linea.trim().startsWith("#"))
  .map((linea) => {
    const indice = linea.indexOf("=");
    return { clave: linea.slice(0, indice).trim(), valor: linea.slice(indice + 1).trim() };
  });

const clavesEsperadas = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_WHATSAPP_NUMBER",
];

describe(".env.ejemplo (CA-07)", () => {
  it("lista exactamente las 4 variables del contrato", () => {
    expect(asignaciones.map((a) => a.clave).sort()).toEqual([...clavesEsperadas].sort());
  });

  it("todas las variables tienen valor vacío (sin valores reales)", () => {
    for (const { clave, valor } of asignaciones) {
      expect(valor, `${clave} debe estar vacía`).toBe("");
    }
  });

  it("la service role no usa el prefijo NEXT_PUBLIC_", () => {
    expect(asignaciones.some((a) => a.clave.startsWith("NEXT_PUBLIC_") && a.clave.includes("SERVICE_ROLE"))).toBe(false);
  });
});
