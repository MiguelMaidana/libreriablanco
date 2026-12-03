import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** Carpetas que no son código de la aplicación (se excluyen en cualquier nivel o en la raíz, según el caso). */
const CARPETAS_EXCLUIDAS_EN_CUALQUIER_NIVEL = new Set(["node_modules", ".next", ".git"]);
const CARPETAS_EXCLUIDAS_EN_LA_RAIZ = new Set([
  "tests",
  ".claude",
  ".codex",
  ".agents",
  ".github",
  ".vscode",
  "docs",
  "docs-features",
  "build",
  "supabase",
  "test-results",
  "playwright-report",
]);
const EXTENSIONES = [".ts", ".tsx", ".mts", ".js", ".mjs", ".cjs", ".css"];
const ARCHIVO_DE_TOKENS = "app/globals.css";

export type DefinicionFueraDeGlobals = { archivo: string; token: string };

/** Quita comentarios de bloque y, salvo en CSS, comentarios de línea (sin tocar las `//` de una URL). */
export function quitarComentarios(contenido: string, esCss: boolean): string {
  const sinBloques = contenido.replace(/\/\*[\s\S]*?\*\//g, "");
  if (esCss) return sinBloques;
  return sinBloques.replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

/** Devuelve los tokens de la lista que el texto define (`--token:`), sin contar comentarios. */
export function definicionesEnTexto(contenido: string, tokens: readonly string[], esCss = false): string[] {
  const texto = quitarComentarios(contenido, esCss);
  return tokens.filter((token) => {
    const escapado = token.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
    return new RegExp(`(?<![\\w-])--${escapado}\\s*:`).test(texto);
  });
}

function archivosDeCodigo(raiz: string, carpeta: string, acumulado: string[]): string[] {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = join(carpeta, entrada.name);
    const relativa = relative(raiz, ruta).split(sep).join("/");
    if (entrada.isDirectory()) {
      if (CARPETAS_EXCLUIDAS_EN_CUALQUIER_NIVEL.has(entrada.name)) continue;
      if (!relativa.includes("/") && CARPETAS_EXCLUIDAS_EN_LA_RAIZ.has(entrada.name)) continue;
      if (!relativa.includes("/") && entrada.name.startsWith("tsoft-")) continue;
      archivosDeCodigo(raiz, ruta, acumulado);
    } else if (EXTENSIONES.some((extension) => entrada.name.endsWith(extension))) {
      acumulado.push(relativa);
    }
  }
  return acumulado;
}

/** Recorre el proyecto y devuelve las definiciones de los tokens que están fuera de `app/globals.css`. */
export function escanearTokensFueraDeGlobals(raiz: string, tokens: readonly string[]): DefinicionFueraDeGlobals[] {
  const encontradas: DefinicionFueraDeGlobals[] = [];
  for (const archivo of archivosDeCodigo(raiz, raiz, [])) {
    if (archivo === ARCHIVO_DE_TOKENS) continue;
    const contenido = readFileSync(join(raiz, archivo), "utf8");
    for (const token of definicionesEnTexto(contenido, tokens, archivo.endsWith(".css"))) {
      encontradas.push({ archivo, token });
    }
  }
  return encontradas;
}
