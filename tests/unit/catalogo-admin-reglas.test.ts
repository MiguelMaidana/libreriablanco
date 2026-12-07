import { describe, expect, it } from "vitest";
import type { CodigoPermiso } from "@/types/admin";
import {
  accionesSobreCategoria,
  accionesSobreProducto,
  permisosDePrecio,
  puedeCrearProducto,
  puedeSubirFotos,
  puedeUsarPlanilla,
} from "@/utils/catalogo-admin-reglas";
import { armarHrefProductos, leerParametrosProductos } from "@/utils/productos-params";

const permisos = (...codigos: CodigoPermiso[]): ReadonlySet<CodigoPermiso> => new Set(codigos);
const producto = { activo: true, tieneVariantes: false, categoriaActiva: true };

describe("acciones rápidas por permiso y estado (RF-03, RF-23)", () => {
  it("con solo Productos: Ver no se ofrece ninguna acción", () => {
    const acciones = accionesSobreProducto(permisos("PRODUCTS:VIEW"), producto);
    expect(Object.values({ ...acciones, avisoCategoria: false }).some(Boolean)).toBe(false);
  });

  it("Productos: Editar ofrece editar, disponibilidad, publicar y destacar, pero no precio ni baja", () => {
    const acciones = accionesSobreProducto(permisos("PRODUCTS:VIEW", "PRODUCTS:EDIT"), producto);
    expect(acciones).toMatchObject({
      editar: true,
      alternarDisponible: true,
      alternarPublicado: true,
      alternarDestacado: true,
      cambiarPrecio: false,
      deshabilitar: false,
      eliminar: false,
    });
  });

  it("cambiar precio exige Precios: Editar", () => {
    expect(accionesSobreProducto(permisos("PRODUCTS:VIEW", "PRICES:VIEW", "PRICES:EDIT"), producto).cambiarPrecio).toBe(true);
    expect(accionesSobreProducto(permisos("PRODUCTS:VIEW", "PRICES:VIEW"), producto).cambiarPrecio).toBe(false);
  });

  it("con variantes la disponibilidad rápida no aplica y se ofrece elegir variantes", () => {
    const acciones = accionesSobreProducto(permisos("PRODUCTS:VIEW", "PRODUCTS:EDIT"), { ...producto, tieneVariantes: true });
    expect(acciones.alternarDisponible).toBe(false);
    expect(acciones.elegirVariantes).toBe(true);
    expect(accionesSobreProducto(permisos("PRODUCTS:VIEW", "PRODUCTS:EDIT"), producto).elegirVariantes).toBe(false);
  });

  it("deshabilitar solo si está activo y rehabilitar solo si está deshabilitado (Productos: Eliminar)", () => {
    const eliminar = permisos("PRODUCTS:VIEW", "PRODUCTS:DELETE");
    expect(accionesSobreProducto(eliminar, producto)).toMatchObject({ deshabilitar: true, rehabilitar: false, eliminar: true });
    expect(accionesSobreProducto(eliminar, { ...producto, activo: false })).toMatchObject({ deshabilitar: false, rehabilitar: true, eliminar: true });
  });

  it("avisa cuando la categoría está deshabilitada (D-17)", () => {
    expect(accionesSobreProducto(permisos("PRODUCTS:VIEW"), { ...producto, categoriaActiva: false }).avisoCategoria).toBe(true);
    expect(accionesSobreProducto(permisos("PRODUCTS:VIEW"), producto).avisoCategoria).toBe(false);
  });
});

describe("acciones de categoría", () => {
  it("editar y mover con Categorías: Editar; deshabilitar, rehabilitar y eliminar con Eliminar", () => {
    const editar = accionesSobreCategoria(permisos("CATEGORIES:VIEW", "CATEGORIES:EDIT"), { activa: true });
    expect(editar).toEqual({ editar: true, mover: true, deshabilitar: false, rehabilitar: false, eliminar: false });
    const eliminar = permisos("CATEGORIES:VIEW", "CATEGORIES:DELETE");
    expect(accionesSobreCategoria(eliminar, { activa: true })).toMatchObject({ deshabilitar: true, rehabilitar: false, eliminar: true });
    expect(accionesSobreCategoria(eliminar, { activa: false })).toMatchObject({ deshabilitar: false, rehabilitar: true });
  });
});

describe("permisos de pantalla", () => {
  it("el alta exige Productos y Precios: Crear", () => {
    expect(puedeCrearProducto(permisos("PRODUCTS:CREATE", "PRICES:CREATE"))).toBe(true);
    expect(puedeCrearProducto(permisos("PRODUCTS:CREATE"))).toBe(false);
    expect(puedeCrearProducto(permisos("PRICES:CREATE"))).toBe(false);
  });

  it("la planilla y las fotos se ofrecen con Productos: Crear o Editar", () => {
    expect(puedeUsarPlanilla(permisos("PRODUCTS:EDIT"))).toBe(true);
    expect(puedeUsarPlanilla(permisos("PRODUCTS:CREATE"))).toBe(true);
    expect(puedeUsarPlanilla(permisos("PRODUCTS:VIEW"))).toBe(false);
    expect(puedeSubirFotos(permisos("PRODUCTS:EDIT"))).toBe(true);
    expect(puedeSubirFotos(permisos("PRODUCTS:VIEW"))).toBe(false);
  });

  it("costos con Precios: Ver y edición de precios con Precios: Editar", () => {
    expect(permisosDePrecio(permisos("PRICES:VIEW"))).toEqual({ verCostos: true, editarPrecios: false });
    expect(permisosDePrecio(permisos("PRICES:VIEW", "PRICES:EDIT"))).toEqual({ verCostos: true, editarPrecios: true });
    expect(permisosDePrecio(permisos("PRODUCTS:EDIT"))).toEqual({ verCostos: false, editarPrecios: false });
  });
});

describe("parámetros de URL de la lista (RF-02)", () => {
  const categorias = ["cuadernos", "arte"];

  it("valores por defecto cuando no hay nada", () => {
    expect(leerParametrosProductos({}, categorias)).toEqual({ q: "", categoria: null, estado: "todos", pagina: 1 });
  });

  it("lee q, categoría, estado y página", () => {
    expect(leerParametrosProductos({ q: " lápiz ", categoria: "arte", estado: "publicados", pagina: "3" }, categorias)).toEqual({
      q: "lápiz",
      categoria: "arte",
      estado: "publicados",
      pagina: 3,
    });
  });

  it("valores inválidos vuelven al valor por defecto y el primer valor de un parámetro repetido gana", () => {
    expect(leerParametrosProductos({ categoria: "inexistente", estado: "raro", pagina: "-2" }, categorias)).toEqual({ q: "", categoria: null, estado: "todos", pagina: 1 });
    expect(leerParametrosProductos({ estado: ["destacados", "publicados"] }, categorias).estado).toBe("destacados");
    expect(leerParametrosProductos({ pagina: "1e3" }, categorias).pagina).toBe(1);
  });

  it("quita caracteres de control de la búsqueda y la recorta a 100", () => {
    expect(leerParametrosProductos({ q: "a\u0000b" }, categorias).q).toBe("ab");
    expect(leerParametrosProductos({ q: "x".repeat(300) }, categorias).q).toHaveLength(100);
  });

  it("los enlaces omiten los valores por defecto y conservan los filtros", () => {
    expect(armarHrefProductos()).toBe("/admin/productos");
    expect(armarHrefProductos({ q: "lápiz", categoria: "arte", estado: "destacados", pagina: 2 })).toBe(
      "/admin/productos?q=l%C3%A1piz&categoria=arte&estado=destacados&pagina=2",
    );
    expect(armarHrefProductos({ estado: "todos", pagina: 1 })).toBe("/admin/productos");
  });
});
