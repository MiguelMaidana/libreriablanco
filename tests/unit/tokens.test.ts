import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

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

const otrosTokens: Record<string, string> = {
  radius: ".5rem",
  "hero-gradient": "linear-gradient(135deg, hsl(0 72% 51%) 0%, hsl(0 80% 40%) 100%)",
  "card-shadow": "0 2px 12px -2px hsl(0 0% 0% / .08)",
  "card-shadow-hover": "0 8px 24px -4px hsl(0 0% 0% / .12)",
};

describe("tokens de diseño (CA-03)", () => {
  it("son 15 tokens de color", () => {
    expect(Object.keys(tokensColor)).toHaveLength(15);
  });

  for (const [token, valor] of Object.entries({ ...tokensColor, ...otrosTokens })) {
    it(`--${token} tiene el valor exacto en :root`, () => {
      expect(declaracion(root, `--${token}`)).toBe(valor);
    });
  }

  for (const token of Object.keys(tokensColor)) {
    it(`--${token} está mapeado como utilidad de color en @theme inline`, () => {
      expect(declaracion(theme, `--color-${token}`)).toBe(`hsl(var(--${token}))`);
    });
  }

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

  it("los tokens se definen solo en app/globals.css (un solo lugar)", () => {
    const fuentes = ["app/layout.tsx", "app/page.tsx", "postcss.config.mjs"];
    for (const archivo of fuentes) {
      const contenido = readFileSync(resolve(raiz, archivo), "utf8");
      expect(contenido).not.toMatch(/--primary\s*:/);
    }
  });
});

describe("cliente de navegador (CA-05)", () => {
  it("lib/supabase/client.ts no referencia SUPABASE_SERVICE_ROLE_KEY", () => {
    const contenido = readFileSync(resolve(raiz, "lib/supabase/client.ts"), "utf8");
    expect(contenido).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});
