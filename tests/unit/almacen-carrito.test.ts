import { describe, expect, it, vi } from "vitest";
import {
  CLAVE_ALMACEN_CARRITO,
  crearAlmacenCarrito,
  type AlmacenamientoCarrito,
  type AvisoCarrito,
  type VentanaCarrito,
} from "@/lib/carrito/almacen";
import type { LineaCarrito } from "@/types/pedidos";
import { claveLinea } from "@/utils/carrito";

const PRODUCTO = "11111111-1111-4111-8111-111111111111";
const VARIANTE = "22222222-2222-4222-8222-222222222222";

function linea(cantidad = 1, varianteId: string | null = VARIANTE): LineaCarrito {
  return {
    productoId: PRODUCTO,
    varianteId,
    slug: "cuaderno-rivadavia-a4",
    nombre: "Cuaderno Rivadavia A4",
    variante: varianteId ? "Tipo: Rayado" : null,
    precio: 8500,
    cantidad,
  };
}

function storageFalso(): AlmacenamientoCarrito & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (clave) => datos.get(clave) ?? null,
    setItem: (clave, valor) => {
      datos.set(clave, valor);
    },
  };
}

function ventanaFalsa(): VentanaCarrito & { emitir(clave: string | null): void; escuchas: number } {
  const escuchas = new Set<(evento: { key: string | null }) => void>();
  return {
    addEventListener: (_tipo, escucha) => {
      escuchas.add(escucha);
    },
    removeEventListener: (_tipo, escucha) => {
      escuchas.delete(escucha);
    },
    emitir: (clave) => {
      for (const escucha of [...escuchas]) escucha({ key: clave });
    },
    get escuchas() {
      return escuchas.size;
    },
  };
}

describe("almacén del carrito", () => {
  it("empieza vacío y el snapshot es estable entre lecturas", () => {
    const almacen = crearAlmacenCarrito({ storage: storageFalso(), ventana: ventanaFalsa() });
    const primero = almacen.obtenerEstado();
    expect(primero).toEqual({ cargado: true, lineas: [], unidades: 0, total: 0 });
    expect(almacen.obtenerEstado()).toBe(primero);
  });

  it("agregar persiste, suma la misma línea y el snapshot cambia solo cuando cambia el texto", () => {
    const storage = storageFalso();
    const almacen = crearAlmacenCarrito({ storage, ventana: ventanaFalsa() });
    almacen.agregar(linea(2));
    const despuesDeDos = almacen.obtenerEstado();
    expect(despuesDeDos.unidades).toBe(2);
    expect(almacen.obtenerEstado()).toBe(despuesDeDos);
    almacen.agregar(linea(3));
    const despuesDeCinco = almacen.obtenerEstado();
    expect(despuesDeCinco).not.toBe(despuesDeDos);
    expect(despuesDeCinco.lineas).toHaveLength(1);
    expect(despuesDeCinco.lineas[0].cantidad).toBe(5);
    expect(despuesDeCinco.total).toBe(42500);
    expect(storage.datos.get(CLAVE_ALMACEN_CARRITO)).toContain('"cantidad":5');
  });

  it("recupera el carrito guardado al crearse de nuevo (persistencia entre recargas)", () => {
    const storage = storageFalso();
    crearAlmacenCarrito({ storage, ventana: ventanaFalsa() }).agregar(linea(4));
    const otro = crearAlmacenCarrito({ storage, ventana: ventanaFalsa() });
    expect(otro.obtenerEstado().unidades).toBe(4);
  });

  it("cambiar cantidad, quitar, reemplazar y vaciar", () => {
    const almacen = crearAlmacenCarrito({ storage: storageFalso(), ventana: ventanaFalsa() });
    const clave = claveLinea(PRODUCTO, VARIANTE);
    almacen.agregar(linea(1));
    almacen.agregar(linea(1, null));
    expect(almacen.obtenerEstado().lineas).toHaveLength(2);
    almacen.cambiarCantidad(clave, 7);
    expect(almacen.obtenerEstado().unidades).toBe(8);
    almacen.quitar(clave);
    expect(almacen.obtenerEstado().lineas).toHaveLength(1);
    almacen.reemplazar([linea(9)]);
    expect(almacen.obtenerEstado().unidades).toBe(9);
    almacen.vaciar();
    expect(almacen.obtenerEstado().lineas).toEqual([]);
  });

  it("notifica a los suscriptores locales y deja de hacerlo al darse de baja", () => {
    const almacen = crearAlmacenCarrito({ storage: storageFalso(), ventana: ventanaFalsa() });
    const escucha = vi.fn();
    const baja = almacen.suscribir(escucha);
    almacen.agregar(linea());
    expect(escucha).toHaveBeenCalledTimes(1);
    baja();
    almacen.agregar(linea());
    expect(escucha).toHaveBeenCalledTimes(1);
  });

  it("el evento storage de otra pestaña notifica y se lee lo nuevo; otras claves se ignoran", () => {
    const storage = storageFalso();
    const ventana = ventanaFalsa();
    const almacen = crearAlmacenCarrito({ storage, ventana });
    const escucha = vi.fn();
    almacen.suscribir(escucha);
    expect(ventana.escuchas).toBe(1);

    storage.datos.set(CLAVE_ALMACEN_CARRITO, JSON.stringify([linea(6)]));
    ventana.emitir(CLAVE_ALMACEN_CARRITO);
    expect(escucha).toHaveBeenCalledTimes(1);
    expect(almacen.obtenerEstado().unidades).toBe(6);

    ventana.emitir("otra-clave");
    expect(escucha).toHaveBeenCalledTimes(1);
    ventana.emitir(null);
    expect(escucha).toHaveBeenCalledTimes(2);
  });

  it("quita el escucha de storage cuando no quedan suscriptores", () => {
    const ventana = ventanaFalsa();
    const almacen = crearAlmacenCarrito({ storage: storageFalso(), ventana });
    const baja = almacen.suscribir(() => {});
    expect(ventana.escuchas).toBe(1);
    baja();
    expect(ventana.escuchas).toBe(0);
  });

  it("si setItem lanza (modo privado o cuota) el carrito sigue funcionando en memoria", () => {
    const storage: AlmacenamientoCarrito = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    const almacen = crearAlmacenCarrito({ storage, ventana: ventanaFalsa() });
    almacen.agregar(linea(2));
    expect(almacen.obtenerEstado().unidades).toBe(2);
    almacen.agregar(linea(1));
    expect(almacen.obtenerEstado().unidades).toBe(3);
  });

  it("si getItem lanza o no hay storage, funciona en memoria", () => {
    const roto: AlmacenamientoCarrito = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {},
    };
    const conRoto = crearAlmacenCarrito({ storage: roto });
    expect(conRoto.obtenerEstado().unidades).toBe(0);
    conRoto.agregar(linea(2));
    expect(conRoto.obtenerEstado().unidades).toBe(2);

    const sinStorage = crearAlmacenCarrito({ storage: null });
    sinStorage.agregar(linea(1));
    expect(sinStorage.obtenerEstado().unidades).toBe(1);
  });

  it("un carrito guardado con basura se lee sin romper", () => {
    const storage = storageFalso();
    storage.datos.set(CLAVE_ALMACEN_CARRITO, "{no es json");
    const almacen = crearAlmacenCarrito({ storage });
    expect(almacen.obtenerEstado().lineas).toEqual([]);
  });

  it("agregar emite el aviso (con id distinto cada vez); cambiar cantidad o quitar no", () => {
    const almacen = crearAlmacenCarrito({ storage: storageFalso() });
    const avisos: AvisoCarrito[] = [];
    const baja = almacen.suscribirAviso((aviso) => avisos.push(aviso));
    almacen.agregar(linea());
    almacen.agregar(linea());
    almacen.cambiarCantidad(claveLinea(PRODUCTO, VARIANTE), 3);
    almacen.quitar(claveLinea(PRODUCTO, VARIANTE));
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toEqual({ id: 1, nombre: "Cuaderno Rivadavia A4", variante: "Tipo: Rayado" });
    expect(avisos[1].id).toBe(2);
    baja();
    almacen.agregar(linea());
    expect(avisos).toHaveLength(2);
  });
});
