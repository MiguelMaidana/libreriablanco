import type { LineaCarrito } from "@/types/pedidos";
import {
  agregarLinea,
  cambiarCantidad as cambiarCantidadLinea,
  leerCarritoGuardado,
  quitarLinea,
  serializarCarrito,
  totalCarrito,
  unidadesCarrito,
} from "@/utils/carrito";

/** Clave de `localStorage` donde vive el carrito (la versión permite cambiar el formato sin romper carritos viejos). */
export const CLAVE_ALMACEN_CARRITO = "lb-carrito-v1";

export type EstadoCarrito = {
  cargado: true;
  lineas: LineaCarrito[];
  unidades: number;
  total: number;
};

/** Aviso "agregado al carrito" que muestra el toast. El `id` cambia en cada aviso (aunque sea el mismo producto). */
export type AvisoCarrito = { id: number; nombre: string; variante: string | null };

/** Lo mínimo que se usa de `Storage` (se inyecta para poder probarlo en Node con un almacenamiento falso). */
export type AlmacenamientoCarrito = Pick<Storage, "getItem" | "setItem">;

type EventoAlmacenamiento = { key: string | null };

/** Lo mínimo que se usa de `window` para enterarse de los cambios de otras pestañas (evento `storage`). */
export type VentanaCarrito = {
  addEventListener(tipo: "storage", escucha: (evento: EventoAlmacenamiento) => void): void;
  removeEventListener(tipo: "storage", escucha: (evento: EventoAlmacenamiento) => void): void;
};

export type AlmacenCarrito = {
  /** Snapshot estable entre lecturas mientras el texto guardado no cambie (requisito de `useSyncExternalStore`). */
  obtenerEstado(): EstadoCarrito;
  suscribir(escucha: () => void): () => void;
  suscribirAviso(escucha: (aviso: AvisoCarrito) => void): () => void;
  agregar(linea: LineaCarrito): void;
  cambiarCantidad(clave: string, cantidad: number): void;
  quitar(clave: string): void;
  reemplazar(lineas: readonly LineaCarrito[]): void;
  vaciar(): void;
};

function armarEstado(lineas: LineaCarrito[]): EstadoCarrito {
  return { cargado: true, lineas, unidades: unidadesCarrito(lineas), total: totalCarrito(lineas) };
}

/**
 * Fábrica del almacén del carrito. Guarda en `storage` (localStorage en el navegador) y, si falla (modo privado,
 * cuota llena), sigue funcionando en memoria. Notifica a los suscriptores locales y, con el evento `storage`,
 * a los cambios hechos desde otras pestañas.
 */
export function crearAlmacenCarrito(dependencias: {
  storage: AlmacenamientoCarrito | null;
  ventana?: VentanaCarrito | null;
}): AlmacenCarrito {
  const { storage, ventana } = dependencias;
  const suscriptores = new Set<() => void>();
  const suscriptoresAviso = new Set<(aviso: AvisoCarrito) => void>();
  let enMemoria: string | null = null;
  let modoMemoria = storage === null;
  let ultimoCrudo: string | null | undefined;
  let ultimoEstado: EstadoCarrito = armarEstado([]);
  let contadorAvisos = 0;

  function leerCrudo(): string | null {
    if (modoMemoria || storage === null) return enMemoria;
    try {
      return storage.getItem(CLAVE_ALMACEN_CARRITO);
    } catch {
      modoMemoria = true;
      return enMemoria;
    }
  }

  function escribir(texto: string): void {
    enMemoria = texto;
    if (!modoMemoria && storage !== null) {
      try {
        storage.setItem(CLAVE_ALMACEN_CARRITO, texto);
      } catch {
        // localStorage no disponible o sin cuota: el carrito sigue funcionando en memoria.
        modoMemoria = true;
      }
    }
    for (const escucha of [...suscriptores]) escucha();
  }

  function obtenerEstado(): EstadoCarrito {
    const crudo = leerCrudo();
    if (crudo === ultimoCrudo) return ultimoEstado;
    ultimoCrudo = crudo;
    ultimoEstado = armarEstado(leerCarritoGuardado(crudo));
    return ultimoEstado;
  }

  const alCambiarAlmacenamiento = (evento: EventoAlmacenamiento): void => {
    if (evento.key !== null && evento.key !== CLAVE_ALMACEN_CARRITO) return;
    for (const escucha of [...suscriptores]) escucha();
  };

  function suscribir(escucha: () => void): () => void {
    suscriptores.add(escucha);
    if (suscriptores.size === 1) ventana?.addEventListener("storage", alCambiarAlmacenamiento);
    return () => {
      suscriptores.delete(escucha);
      if (suscriptores.size === 0) ventana?.removeEventListener("storage", alCambiarAlmacenamiento);
    };
  }

  function suscribirAviso(escucha: (aviso: AvisoCarrito) => void): () => void {
    suscriptoresAviso.add(escucha);
    return () => {
      suscriptoresAviso.delete(escucha);
    };
  }

  return {
    obtenerEstado,
    suscribir,
    suscribirAviso,
    agregar(linea) {
      escribir(serializarCarrito(agregarLinea(obtenerEstado().lineas, linea)));
      contadorAvisos += 1;
      const aviso: AvisoCarrito = { id: contadorAvisos, nombre: linea.nombre, variante: linea.variante };
      for (const escucha of [...suscriptoresAviso]) escucha(aviso);
    },
    cambiarCantidad(clave, cantidad) {
      escribir(serializarCarrito(cambiarCantidadLinea(obtenerEstado().lineas, clave, cantidad)));
    },
    quitar(clave) {
      escribir(serializarCarrito(quitarLinea(obtenerEstado().lineas, clave)));
    },
    reemplazar(lineas) {
      escribir(serializarCarrito(lineas));
    },
    vaciar() {
      escribir(serializarCarrito([]));
    },
  };
}

let almacenCompartido: AlmacenCarrito | null = null;

/** Almacén único del navegador sobre `window.localStorage` (se crea la primera vez que se necesita). */
export function almacenCarrito(): AlmacenCarrito {
  if (almacenCompartido) return almacenCompartido;
  let storage: AlmacenamientoCarrito | null = null;
  let ventana: VentanaCarrito | null = null;
  if (typeof window !== "undefined") {
    ventana = window;
    try {
      storage = window.localStorage;
    } catch {
      storage = null;
    }
  }
  almacenCompartido = crearAlmacenCarrito({ storage, ventana });
  return almacenCompartido;
}
