/**
 * Lector y generador CSV propios (sin librerías). Lee comillas (con `""` como comilla literal y saltos de línea dentro de
 * un campo), separador `;` o `,` autodetectado, BOM al inicio y finales de línea CRLF, LF o CR.
 */

export type Separador = ";" | ",";

export type LecturaCsv =
  | { ok: true; separador: Separador; filas: string[][] }
  | { ok: false; motivo: "vacio" | "separador" | "comillas" };

const BOM = "﻿";

/** Separador de la primera línea: el que más aparece fuera de comillas; `null` si no aparece ninguno. */
function detectarSeparador(texto: string): Separador | null {
  let punto = 0;
  let coma = 0;
  let entreComillas = false;
  for (const caracter of texto) {
    if (caracter === '"') entreComillas = !entreComillas;
    else if (!entreComillas) {
      if (caracter === "\n" || caracter === "\r") break;
      if (caracter === ";") punto += 1;
      else if (caracter === ",") coma += 1;
    }
  }
  if (punto === 0 && coma === 0) return null;
  return punto >= coma ? ";" : ",";
}

/** Lee un CSV completo. Las filas totalmente vacías se descartan. Nunca lanza. */
export function leerCsv(entrada: string): LecturaCsv {
  const texto = entrada.startsWith(BOM) ? entrada.slice(1) : entrada;
  if (texto.trim().length === 0) return { ok: false, motivo: "vacio" };

  const separador = detectarSeparador(texto);
  if (separador === null) return { ok: false, motivo: "separador" };

  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let entreComillas = false;
  let campoConComillas = false;

  const cerrarCampo = () => {
    fila.push(campo);
    campo = "";
    campoConComillas = false;
  };
  const cerrarFila = () => {
    const conComillas = campoConComillas;
    cerrarCampo();
    if (fila.length > 1 || fila[0].trim().length > 0 || conComillas) filas.push(fila);
    fila = [];
  };

  for (let i = 0; i < texto.length; i += 1) {
    const caracter = texto[i];
    if (entreComillas) {
      if (caracter === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i += 1;
        } else {
          entreComillas = false;
        }
      } else {
        campo += caracter;
      }
      continue;
    }
    if (caracter === '"' && campo.length === 0) {
      entreComillas = true;
      campoConComillas = true;
    } else if (caracter === separador) {
      cerrarCampo();
    } else if (caracter === "\n" || caracter === "\r") {
      if (caracter === "\r" && texto[i + 1] === "\n") i += 1;
      cerrarFila();
    } else {
      campo += caracter;
    }
  }
  if (entreComillas) return { ok: false, motivo: "comillas" };
  if (campo.length > 0 || fila.length > 0) cerrarFila();

  if (filas.length === 0) return { ok: false, motivo: "vacio" };
  return { ok: true, separador, filas };
}

function escaparCampo(valor: string, separador: Separador): string {
  if (valor.includes('"') || valor.includes(separador) || valor.includes("\n") || valor.includes("\r")) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

/**
 * Genera un CSV. Con `conBom` lo antepone, para que Excel en español lo abra como UTF-8. Los finales de línea son CRLF
 * (el estándar de CSV).
 */
export function generarCsv(filas: readonly (readonly string[])[], opciones: { separador?: Separador; conBom?: boolean } = {}): string {
  const separador = opciones.separador ?? ";";
  const cuerpo = filas.map((fila) => fila.map((valor) => escaparCampo(valor, separador)).join(separador)).join("\r\n");
  return `${opciones.conBom ? BOM : ""}${cuerpo}\r\n`;
}
