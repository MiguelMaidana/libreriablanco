import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { urlImagenProducto } from "@/utils/storage";

const original = process.env.NEXT_PUBLIC_SUPABASE_URL;

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321/";
});

afterEach(() => {
  if (original === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = original;
});

describe("urlImagenProducto", () => {
  it("arma la URL pública del bucket product-images", () => {
    expect(urlImagenProducto("cuadernos/rivadavia.jpg")).toBe(
      "http://127.0.0.1:54321/storage/v1/object/public/product-images/cuadernos/rivadavia.jpg",
    );
  });

  it("codifica los segmentos de la ruta", () => {
    expect(urlImagenProducto("a b/ñ.png")).toBe(
      "http://127.0.0.1:54321/storage/v1/object/public/product-images/a%20b/%C3%B1.png",
    );
  });

  it("devuelve null sin imagen", () => {
    expect(urlImagenProducto(null)).toBeNull();
    expect(urlImagenProducto(undefined)).toBeNull();
    expect(urlImagenProducto("  ")).toBeNull();
  });
});
