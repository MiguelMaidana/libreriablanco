import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { definicionesEnTexto, escanearTokensFueraDeGlobals } from "./helpers/escanear-tokens";

const raiz = resolve(__dirname, "../..");
const css = readFileSync(resolve(raiz, "app/globals.css"), "utf8");

function bloque(inicio: RegExp): string {
  const match = inicio.exec(css);
  if (!match) throw new Error(`No se encontró el bloque ${inicio}`);
  let i = css.indexOf("{", match.index) + 1;
  const desde = i;
  let nivel = 1;
  while (nivel > 0 && i < css.length) {
    if (css[i] === "{") nivel++;
    if (css[i] === "}") nivel--;
    i++;
  }
  return css.slice(desde, i - 1);
}

function normalizar(valor: string): string {
  return valor.replace(/\s+/g, " ").trim();
}

function declaracion(contenido: string, nombre: string): string | undefined {
  const match = new RegExp(`(?:^|[\\s;])${nombre.replace(/[-]/g, "\\-")}\\s*:\\s*([^;]+);`).exec(contenido);
  return match ? normalizar(match[1]) : undefined;
}

const root = bloque(/:root\s*\{/);
const theme = bloque(/@theme\s+inline\s*\{/);

const tokensColor: Record<string, string> = {
  background: "0 0% 99%",
  foreground: "0 0% 12%",
  card: "0 0% 100%",
  popover: "0 0% 100%",
  primary: "0 72% 51%",
  "primary-foreground": "0 0% 100%",
  secondary: "0 0% 96%",
  muted: "0 0% 95%",
  "muted-foreground": "0 0% 45%",
  accent: "0 85% 96%",
  "accent-foreground": "0 72% 41%",
  destructive: "0 84.2% 60.2%",
  border: "0 0% 90%",
  input: "0 0% 90%",
  ring: "0 72% 51%",
};

// Tokens agregados por la feature tienda-publica (verde de WhatsApp #25D366 y badge NUEVO).
const tokensNuevos: Record<string, string> = {
  whatsapp: "142.4 70.2% 48.6%",
  "badge-new": "142 76% 30%",
};

const otrosTokens: Record<string, string> = {
  radius: ".5rem",
  "hero-gradient": "linear-gradient(135deg, hsl(0 72% 51%) 0%, hsl(0 80% 40%) 100%)",
  "card-shadow": "0 2px 12px -2px hsl(0 0% 0% / .08)",
  "card-shadow-hover": "0 8px 24px -4px hsl(0 0% 0% / .12)",
};

/** Nombres de todos los tokens que define `:root` (sin el prefijo `--`). */
function tokensDeRoot(): string[] {
  return Array.from(root.matchAll(/(?:^|[\s;])--([a-z0-9-]+)\s*:/g), (match) => match[1]);
}

describe("tokens de diseño (CA-03)", () => {
  it("son 15 tokens de color", () => {
    expect(Object.keys(tokensColor)).toHaveLength(15);
  });

  for (const [token, valor] of Object.entries({ ...tokensColor, ...tokensNuevos, ...otrosTokens })) {
    it(`--${token} tiene el valor exacto en :root`, () => {
      expect(declaracion(root, `--${token}`)).toBe(valor);
    });
  }

  for (const token of [...Object.keys(tokensColor), ...Object.keys(tokensNuevos)]) {
    it(`--${token} está mapeado como utilidad de color en @theme inline`, () => {
      expect(declaracion(theme, `--color-${token}`)).toBe(`hsl(var(--${token}))`);
    });
  }

  it("el verde de WhatsApp y el del badge NUEVO son distintos entre sí", () => {
    expect(tokensNuevos.whatsapp).not.toBe(tokensNuevos["badge-new"]);
    expect(declaracion(root, "--whatsapp")).not.toBe(declaracion(root, "--badge-new"));
  });

  it("el radio está mapeado desde --radius", () => {
    for (const nombre of ["sm", "md", "lg", "xl"]) {
      expect(declaracion(theme, `--radius-${nombre}`)).toContain("var(--radius)");
    }
  });

  it("las sombras están mapeadas a los tokens de sombra", () => {
    expect(declaracion(theme, "--shadow-card")).toBe("var(--card-shadow)");
    expect(declaracion(theme, "--shadow-card-hover")).toBe("var(--card-shadow-hover)");
  });

  it("las familias tipográficas están mapeadas", () => {
    expect(declaracion(theme, "--font-sans")).toContain("var(--font-open-sans)");
    expect(declaracion(theme, "--font-heading")).toContain("var(--font-montserrat)");
  });

  it("existe la utilidad bg-hero-gradient que usa --hero-gradient", () => {
    const utilidad = bloque(/@utility\s+bg-hero-gradient\s*\{/);
    expect(declaracion(utilidad, "background-image")).toBe("var(--hero-gradient)");
  });
});

describe("los tokens se definen en un solo lugar (CA-16)", () => {
  it(":root define exactamente los tokens esperados", () => {
    const esperados = [...Object.keys(tokensColor), ...Object.keys(tokensNuevos), ...Object.keys(otrosTokens)];
    expect(tokensDeRoot().sort()).toEqual(esperados.sort());
  });

  it("ningún token de :root se define fuera de app/globals.css", () => {
    expect(escanearTokensFueraDeGlobals(raiz, tokensDeRoot())).toEqual([]);
  });

  it("detecta una redefinición fuera de globals.css (texto sintético)", () => {
    const sintetico = `export const estilo = { "--primary": "red" };\n.x { --primary: 1 2% 3%; }`;
    expect(definicionesEnTexto(sintetico, tokensDeRoot())).toEqual(["primary"]);
    expect(definicionesEnTexto("a { --whatsapp : 0 0% 0%; }", tokensDeRoot(), true)).toEqual(["whatsapp"]);
  });

  it("no cuenta un comentario como definición", () => {
    const conComentarios = `// --primary: 0 0% 0%;\n/* --ring: 1 1% 1%; */\nconst x = 1; /* --radius: 1rem */`;
    expect(definicionesEnTexto(conComentarios, tokensDeRoot())).toEqual([]);
    expect(definicionesEnTexto("/* --primary: 0 0% 0%; */", tokensDeRoot(), true)).toEqual([]);
  });

  it("no confunde un token con otro que lo contiene como sufijo", () => {
    expect(definicionesEnTexto("a { --color-primary: red; }", tokensDeRoot(), true)).toEqual([]);
  });
});

describe("cliente de navegador (CA-05)", () => {
  it("lib/supabase/client.ts no referencia SUPABASE_SERVICE_ROLE_KEY", () => {
    const contenido = readFileSync(resolve(raiz, "lib/supabase/client.ts"), "utf8");
    expect(contenido).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});
