import { describe, expect, it } from "vitest";
import { BYTES_DE_FIRMA, detectarTipoImagen, extensionDeMime, normalizarEtag, normalizarTamano } from "@/utils/firmas-imagen";

const bytes = (...valores: number[]) => Uint8Array.from(valores);
const relleno = (inicio: number[], largo = BYTES_DE_FIRMA) => {
  const resultado = new Uint8Array(largo);
  resultado.set(inicio);
  return resultado;
};
const ascii = (texto: string) => Uint8Array.from(Array.from(texto).map((caracter) => caracter.charCodeAt(0)));

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];

describe("firma de bytes de la foto (CA-10)", () => {
  it("reconoce JPEG, PNG y WebP con solo los primeros 16 bytes", () => {
    expect(detectarTipoImagen(relleno(JPEG))).toBe("jpg");
    expect(detectarTipoImagen(relleno(PNG))).toBe("png");
    expect(detectarTipoImagen(relleno(WEBP))).toBe("webp");
  });

  it("un PDF, HTML, texto, un archivo vacío o truncado no son imágenes", () => {
    expect(detectarTipoImagen(ascii("%PDF-1.7\n%âãÏÓ\n"))).toBeNull();
    expect(detectarTipoImagen(ascii("<!DOCTYPE html><html>"))).toBeNull();
    expect(detectarTipoImagen(ascii("hola, esto es texto plano"))).toBeNull();
    expect(detectarTipoImagen(new Uint8Array(0))).toBeNull();
    expect(detectarTipoImagen(bytes(0xff, 0xd8))).toBeNull();
    expect(detectarTipoImagen(bytes(0x89, 0x50, 0x4e, 0x47))).toBeNull();
    expect(detectarTipoImagen(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45))).toBeNull();
  });

  it("RIFF sin WEBP en las posiciones 8-11 (por ejemplo WAV o AVI) no es WebP", () => {
    const wav = [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45];
    expect(detectarTipoImagen(relleno(wav))).toBeNull();
  });

  it("un PNG con firma de otro tipo se detecta como ese otro tipo (se compara con la extensión de la reserva)", () => {
    // Un archivo guardado como .png que en realidad es JPEG: el detector devuelve "jpg" y no coincide con "png".
    expect(detectarTipoImagen(relleno(JPEG))).not.toBe("png");
    expect(detectarTipoImagen(relleno(PNG))).not.toBe("jpg");
  });

  it("una firma PNG incompleta no cuenta", () => {
    expect(detectarTipoImagen(relleno([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x00]))).toBeNull();
  });
});

describe("tipo MIME declarado", () => {
  it("solo JPEG, PNG y WebP dan extensión", () => {
    expect(extensionDeMime("image/jpeg")).toBe("jpg");
    expect(extensionDeMime("image/png")).toBe("png");
    expect(extensionDeMime("image/webp")).toBe("webp");
    expect(extensionDeMime("image/gif")).toBeNull();
    expect(extensionDeMime("application/pdf")).toBeNull();
    expect(extensionDeMime(undefined)).toBeNull();
  });
});

describe("normalización del etag y del tamaño (formato real de Storage)", () => {
  it("quita comillas y el prefijo débil", () => {
    expect(normalizarEtag('"abc123"')).toBe("abc123");
    expect(normalizarEtag('W/"abc123"')).toBe("abc123");
    expect(normalizarEtag("abc123")).toBe("abc123");
    expect(normalizarEtag('  "abc123"  ')).toBe("abc123");
  });

  it("el etag de la respuesta y el de storage.objects.metadata se normalizan igual", () => {
    expect(normalizarEtag('"d41d8cd98f00b204e9800998ecf8427e-1"')).toBe(normalizarEtag("d41d8cd98f00b204e9800998ecf8427e-1"));
    expect(normalizarEtag('W/"x"')).toBe(normalizarEtag('"x"'));
  });

  it("sin valor da cadena vacía", () => {
    expect(normalizarEtag(null)).toBe("");
    expect(normalizarEtag(undefined)).toBe("");
    expect(normalizarEtag(12)).toBe("");
    expect(normalizarEtag('""')).toBe("");
  });

  it("el tamaño acepta números y números como texto", () => {
    expect(normalizarTamano(1234)).toBe(1234);
    expect(normalizarTamano("1234")).toBe(1234);
    expect(normalizarTamano(" 99 ")).toBe(99);
    expect(normalizarTamano(0)).toBe(0);
  });

  it("el tamaño rechaza negativos, decimales, texto y vacío", () => {
    expect(normalizarTamano(-1)).toBeNull();
    expect(normalizarTamano(1.5)).toBeNull();
    expect(normalizarTamano("12abc")).toBeNull();
    expect(normalizarTamano("")).toBeNull();
    expect(normalizarTamano(null)).toBeNull();
    expect(normalizarTamano(Number.NaN)).toBeNull();
  });
});
