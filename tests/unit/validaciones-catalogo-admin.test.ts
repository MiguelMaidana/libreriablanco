import { describe, expect, it } from "vitest";
import {
  claveNormalizada,
  normalizarSku,
  validarAlicuota,
  validarCategoria,
  validarImporte,
  validarIsbn,
  validarMetadatosFoto,
  validarPrecios,
  validarProducto,
  validarRutaFoto,
} from "@/lib/validations/catalogo-admin";

const CATEGORIA = "11111111-1111-4111-8111-111111111111";
const UUID_FOTO = "aaaaaaaa-0000-4000-8000-000000000001";
const mb = (n: number) => n * 1024 * 1024;

const baseCrear = { nombre: "Cuaderno", categoriaId: CATEGORIA, precio: "1500" };

function errores(resultado: ReturnType<typeof validarProducto>): Record<string, string> {
  if (resultado.ok) throw new Error("se esperaba un error");
  return resultado.errores;
}
function datos(resultado: ReturnType<typeof validarProducto>) {
  if (!resultado.ok) throw new Error(`se esperaba ok: ${JSON.stringify(resultado.errores)}`);
  return resultado.datos;
}

describe("producto: alta", () => {
  it("con nombre, categoría y precio alcanza; el precio llega numérico y sin claves de más", () => {
    const { sql } = datos(validarProducto(baseCrear, { modo: "crear" }));
    expect(sql.data).toEqual({ name: "Cuaderno", category_id: CATEGORIA, price: 1500 });
    expect(sql.variantes).toBeNull();
    expect(sql.fotos).toBeNull();
  });

  it("nombre, categoría y precio son obligatorios", () => {
    const e = errores(validarProducto({}, { modo: "crear" }));
    expect(Object.keys(e).sort()).toEqual(["categoriaId", "nombre", "precio"]);
  });

  it("precio 0, negativo, con más de 2 decimales o no numérico es error", () => {
    for (const precio of ["0", "-5", "10,999", "abc", "", "12.5"]) {
      expect(errores(validarProducto({ ...baseCrear, precio }, { modo: "crear" })).precio, precio).toBeTruthy();
    }
  });

  it("acepta el precio como lo escribe Excel: 12.500,50 y 12500", () => {
    expect(datos(validarProducto({ ...baseCrear, precio: "12.500,50" }, { modo: "crear" })).sql.data.price).toBe(12500.5);
    expect(datos(validarProducto({ ...baseCrear, precio: "12500" }, { modo: "crear" })).sql.data.price).toBe(12500);
  });

  it("oferta mayor o igual al precio es error; vacía significa sin oferta", () => {
    expect(errores(validarProducto({ ...baseCrear, oferta: "1500" }, { modo: "crear" })).oferta).toBeTruthy();
    expect(errores(validarProducto({ ...baseCrear, oferta: "2000" }, { modo: "crear" })).oferta).toBeTruthy();
    expect(errores(validarProducto({ ...baseCrear, oferta: "0" }, { modo: "crear" })).oferta).toBeTruthy();
    expect(datos(validarProducto({ ...baseCrear, oferta: "1200" }, { modo: "crear" })).sql.data.promo_price).toBe(1200);
    expect(datos(validarProducto({ ...baseCrear, oferta: "" }, { modo: "crear" })).sql.data.promo_price).toBeNull();
  });

  it("costo mayor a 0; vacío significa sin costo", () => {
    expect(errores(validarProducto({ ...baseCrear, costo: "0" }, { modo: "crear" })).costo).toBeTruthy();
    expect(datos(validarProducto({ ...baseCrear, costo: "1000" }, { modo: "crear" })).sql.data.cost).toBe(1000);
    expect(datos(validarProducto({ ...baseCrear, costo: "" }, { modo: "crear" })).sql.data.cost).toBeNull();
  });

  it("un texto de nombre con solo espacios o controles no vale", () => {
    expect(errores(validarProducto({ ...baseCrear, nombre: "   \u0000 " }, { modo: "crear" })).nombre).toBeTruthy();
  });

  it("largos máximos: nombre 200, marca 80, autor 120", () => {
    expect(errores(validarProducto({ ...baseCrear, nombre: "a".repeat(201) }, { modo: "crear" })).nombre).toBeTruthy();
    expect(errores(validarProducto({ ...baseCrear, marca: "a".repeat(81) }, { modo: "crear" })).marca).toBeTruthy();
    expect(errores(validarProducto({ ...baseCrear, autor: "a".repeat(121) }, { modo: "crear" })).autor).toBeTruthy();
  });

  it("categoría que no es un uuid es error", () => {
    expect(errores(validarProducto({ ...baseCrear, categoriaId: "no-es-uuid" }, { modo: "crear" })).categoriaId).toBeTruthy();
  });
});

describe("producto: alícuota de IVA (D-18)", () => {
  it("acepta 21, 10.5 y 0 (como número o texto)", () => {
    for (const [entrada, esperado] of [[21, 21], [10.5, 10.5], [0, 0], ["21", 21], ["10,5", 10.5], ["10.5", 10.5], ["0", 0]] as const) {
      expect(datos(validarProducto({ ...baseCrear, alicuota: entrada }, { modo: "crear" })).sql.data.vat_rate, String(entrada)).toBe(esperado);
    }
  });

  it("rechaza 20, 5, texto, vacío y negativos", () => {
    for (const entrada of [20, 5, "abc", "", -21, "21%", 100, null]) {
      expect(errores(validarProducto({ ...baseCrear, alicuota: entrada }, { modo: "crear" })).alicuota, String(entrada)).toBeTruthy();
    }
  });

  it("sin la clave no se envía (en el alta la base usa 21; en la edición no cambia)", () => {
    expect("vat_rate" in datos(validarProducto(baseCrear, { modo: "crear" })).sql.data).toBe(false);
    expect("vat_rate" in datos(validarProducto({ nombre: "x" }, { modo: "editar" })).sql.data).toBe(false);
  });

  it("validarAlicuota directa", () => {
    expect(validarAlicuota(10.5)).toEqual({ ok: true, valor: 10.5 });
    expect(validarAlicuota(12).ok).toBe(false);
  });
});

describe("producto: edición por presencia de clave", () => {
  it("sin claves de precio no se envía ninguna (precio de solo lectura)", () => {
    const { sql } = datos(validarProducto({ nombre: "Nuevo nombre", disponible: true }, { modo: "editar" }));
    expect(sql.data).toEqual({ name: "Nuevo nombre", is_available: true });
  });

  it("textos vacíos quitan el dato (null) y los ausentes no se tocan", () => {
    const { sql } = datos(validarProducto({ marca: "", descripcion: "  " }, { modo: "editar" }));
    expect(sql.data).toEqual({ brand: null, description: null });
  });

  it("la oferta se compara con el precio solo si llegan los dos", () => {
    expect(datos(validarProducto({ oferta: "9999" }, { modo: "editar" })).sql.data.promo_price).toBe(9999);
    expect(errores(validarProducto({ precio: "1000", oferta: "1000" }, { modo: "editar" })).oferta).toBeTruthy();
  });

  it("la confirmación de pérdida se pasa aparte", () => {
    expect(datos(validarProducto({ nombre: "x", confirmarPerdida: true }, { modo: "editar" })).confirmarPerdida).toBe(true);
    expect(datos(validarProducto({ nombre: "x" }, { modo: "editar" })).confirmarPerdida).toBe(false);
  });

  it("prioridad: entero entre 1 y 9999 o vacío", () => {
    expect(datos(validarProducto({ prioridad: "2" }, { modo: "editar" })).sql.data.featured_order).toBe(2);
    expect(datos(validarProducto({ prioridad: "" }, { modo: "editar" })).sql.data.featured_order).toBeNull();
    for (const prioridad of ["0", "10000", "1,5", "x", -1]) {
      expect(errores(validarProducto({ prioridad }, { modo: "editar" })).prioridad, String(prioridad)).toBeTruthy();
    }
  });

  it("los booleanos tienen que serlo", () => {
    expect(errores(validarProducto({ publicado: "si" }, { modo: "editar" })).publicado).toBeTruthy();
  });

  it("una entrada que no es un objeto es error general", () => {
    for (const entrada of [null, undefined, "x", 5, []]) {
      expect(errores(validarProducto(entrada, { modo: "editar" })).general, String(entrada)).toBeTruthy();
    }
  });
});

describe("ISBN y SKU", () => {
  it("el ISBN se guarda sin guiones ni espacios: 10 caracteres (X final) o 13 dígitos", () => {
    expect(validarIsbn("978-950-07-0000-0")).toEqual({ ok: true, valor: "9789500700000" });
    expect(validarIsbn("0 306 40615 x")).toEqual({ ok: true, valor: "030640615X" });
    expect(validarIsbn("")).toEqual({ ok: true, valor: null });
    expect(validarIsbn(null)).toEqual({ ok: true, valor: null });
  });

  it("un ISBN con otra cantidad de dígitos o con letras es error", () => {
    for (const isbn of ["123", "12345678901", "97895007000000", "ABCDEFGHIJ", "X234567890"]) {
      expect(validarIsbn(isbn).ok, isbn).toBe(false);
    }
  });

  it("código de barras alfanumérico de hasta 32", () => {
    expect(datos(validarProducto({ codigoBarras: "ABC123" }, { modo: "editar" })).sql.data.barcode).toBe("ABC123");
    expect(errores(validarProducto({ codigoBarras: "abc def" }, { modo: "editar" })).codigoBarras).toBeTruthy();
    expect(errores(validarProducto({ codigoBarras: "1".repeat(33) }, { modo: "editar" })).codigoBarras).toBeTruthy();
  });

  it("el SKU se recorta y vacío da null; la comparación no distingue mayúsculas ni espacios de los extremos", () => {
    expect(normalizarSku("  AB-1 ")).toBe("AB-1");
    expect(normalizarSku("   ")).toBeNull();
    expect(claveNormalizada("  AB-1 ")).toBe(claveNormalizada("ab-1"));
    expect(datos(validarProducto({ sku: "  AB-1 " }, { modo: "editar" })).sql.data.sku).toBe("AB-1");
    expect(datos(validarProducto({ sku: "  " }, { modo: "editar" })).sql.data.sku).toBeNull();
  });
});

describe("variantes", () => {
  it("un atributo y valores con disponibilidad; los ids se conservan", () => {
    const id = "22222222-2222-4222-8222-222222222222";
    const { sql } = datos(
      validarProducto({ atributo: "Tipo", variantes: [{ id, valor: "Rayado", disponible: true }, { id: null, valor: "Liso", disponible: false }] }, { modo: "editar" }),
    );
    expect(sql.atributo).toBe("Tipo");
    expect(sql.variantes).toEqual([
      { id, value: "Rayado", is_available: true },
      { value: "Liso", is_available: false },
    ]);
  });

  it("valores repetidos, sin distinguir mayúsculas ni espacios, son error", () => {
    const e = errores(validarProducto({ atributo: "Tipo", variantes: [{ valor: "Rayado" }, { valor: " rayado " }] }, { modo: "editar" }));
    expect(e.variantes).toBeTruthy();
  });

  it("con variantes el atributo es obligatorio y cada valor también", () => {
    expect(errores(validarProducto({ variantes: [{ valor: "A" }] }, { modo: "editar" })).atributo).toBeTruthy();
    expect(errores(validarProducto({ atributo: "Tipo", variantes: [{ valor: "  " }] }, { modo: "editar" })).variantes).toBeTruthy();
  });

  it("una lista vacía quita todas las variantes y la ausencia no las toca", () => {
    expect(datos(validarProducto({ variantes: [] }, { modo: "editar" })).sql.variantes).toEqual([]);
    expect(datos(validarProducto({}, { modo: "editar" })).sql.variantes).toBeNull();
  });

  it("más de 50 variantes es error", () => {
    const muchas = Array.from({ length: 51 }, (_, i) => ({ valor: `V${i}` }));
    expect(errores(validarProducto({ atributo: "Tipo", variantes: muchas }, { modo: "editar" })).variantes).toBeTruthy();
  });
});

describe("fotos", () => {
  it("metadatos: hasta 5 MB, solo JPG, PNG o WebP y máximo 5 por producto", () => {
    expect(validarMetadatosFoto({ tipo: "image/png", tamano: mb(5) }, 0)).toEqual({ ok: true, valor: "png" });
    expect(validarMetadatosFoto({ tipo: "image/jpeg", tamano: 1000 }, 4)).toEqual({ ok: true, valor: "jpg" });
    expect(validarMetadatosFoto({ tipo: "image/webp", tamano: 1000 }, 0)).toEqual({ ok: true, valor: "webp" });
  });

  it("una foto de 6 MB, un PDF y la sexta foto son rechazados con su mensaje", () => {
    const pesada = validarMetadatosFoto({ tipo: "image/png", tamano: mb(6) }, 0);
    const pdf = validarMetadatosFoto({ tipo: "application/pdf", tamano: 1000 }, 0);
    const sexta = validarMetadatosFoto({ tipo: "image/png", tamano: 1000 }, 5);
    expect(pesada.ok).toBe(false);
    expect(pdf.ok).toBe(false);
    expect(sexta.ok).toBe(false);
    if (!pesada.ok && !pdf.ok && !sexta.ok) expect(new Set([pesada.mensaje, pdf.mensaje, sexta.mensaje]).size).toBe(3);
  });

  it("tamaño inválido (cero, negativo, texto) es error", () => {
    for (const tamano of [0, -1, "100", null, Number.NaN]) {
      expect(validarMetadatosFoto({ tipo: "image/png", tamano }, 0).ok, String(tamano)).toBe(false);
    }
  });

  it("forma del path: productos/<uuid>.<jpg|png|webp>", () => {
    for (const ext of ["jpg", "png", "webp"]) expect(validarRutaFoto(`productos/${UUID_FOTO}.${ext}`).ok, ext).toBe(true);
  });

  it("paths rechazados: ../, extensión no permitida, barras extra, uuid mal formado y extensión en mayúsculas", () => {
    for (const ruta of [
      "../x.png",
      "productos/../x.png",
      "productos/x.exe",
      "productos/sub/" + UUID_FOTO + ".png",
      "/productos/" + UUID_FOTO + ".png",
      "productos/" + UUID_FOTO.slice(1) + ".png",
      "productos/" + UUID_FOTO + ".PNG",
      "productos/" + UUID_FOTO + ".png ",
      "productos/" + UUID_FOTO.toUpperCase() + ".png",
      "productos/" + UUID_FOTO,
      "otra/" + UUID_FOTO + ".png",
      "",
      null,
      42,
    ]) {
      expect(validarRutaFoto(ruta).ok, String(ruta)).toBe(false);
    }
  });

  it("al guardar el producto: máximo 5, sin repetidas y sin rutas que se escapen del bucket", () => {
    const foto = (n: number) => ({ path: `productos/aaaaaaaa-0000-4000-8000-00000000000${n}.png`, alt: `Foto ${n}` });
    expect(datos(validarProducto({ fotos: [foto(1), foto(2)] }, { modo: "editar" })).sql.fotos).toEqual([
      { path: foto(1).path, alt: "Foto 1" },
      { path: foto(2).path, alt: "Foto 2" },
    ]);
    expect(errores(validarProducto({ fotos: [1, 2, 3, 4, 5, 6].map(foto) }, { modo: "editar" })).fotos).toBeTruthy();
    expect(errores(validarProducto({ fotos: [foto(1), foto(1)] }, { modo: "editar" })).fotos).toBeTruthy();
    expect(errores(validarProducto({ fotos: [{ path: "../x.png" }] }, { modo: "editar" })).fotos).toBeTruthy();
    expect(errores(validarProducto({ fotos: [{ path: "/abs.png" }] }, { modo: "editar" })).fotos).toBeTruthy();
    expect(datos(validarProducto({ fotos: [{ path: "productos/legado.jpg", alt: "" }] }, { modo: "editar" })).sql.fotos).toEqual([{ path: "productos/legado.jpg", alt: null }]);
  });
});

describe("precios del diálogo, importes y categoría", () => {
  it("precio y oferta: oferta menor al precio, vacía = sin oferta", () => {
    const ok = validarPrecios({ precio: "1500", oferta: "1200" });
    expect(ok).toEqual({ ok: true, datos: { precio: 1500, oferta: 1200, confirmarPerdida: false } });
    expect(validarPrecios({ precio: "1500", oferta: "" })).toEqual({ ok: true, datos: { precio: 1500, oferta: null, confirmarPerdida: false } });
    const mala = validarPrecios({ precio: "1500", oferta: "1500" });
    expect(!mala.ok && mala.errores.oferta).toBeTruthy();
    const sinPrecio = validarPrecios({ precio: "", oferta: "" });
    expect(!sinPrecio.ok && sinPrecio.errores.precio).toBeTruthy();
  });

  it("validarImporte", () => {
    expect(validarImporte("1500", "x")).toEqual({ ok: true, valor: 1500 });
    expect(validarImporte("0", "x").ok).toBe(false);
    expect(validarImporte("100000000", "x").ok).toBe(false);
  });

  it("categoría: nombre obligatorio (hasta 60) y emoji opcional", () => {
    expect(validarCategoria({ nombre: " Papelería ", icono: "📚" })).toEqual({ ok: true, datos: { nombre: "Papelería", icono: "📚" } });
    expect(validarCategoria({ nombre: "Arte", icono: "" })).toEqual({ ok: true, datos: { nombre: "Arte", icono: null } });
    const vacia = validarCategoria({ nombre: "  " });
    expect(!vacia.ok && vacia.errores.nombre).toBeTruthy();
    const larga = validarCategoria({ nombre: "a".repeat(61) });
    expect(!larga.ok && larga.errores.nombre).toBeTruthy();
  });
});
