import { describe, expect, it, vi } from "vitest";
import { registrarArrepentimiento, type DependenciasArrepentimiento } from "@/services/arrepentimiento";
import { confirmarPedido, type DependenciasPedidos, type NuevoPedido, type PedidoCreado } from "@/services/pedidos";
import type { ProductoCatalogo, VarianteCatalogo } from "@/types/pedidos";
import { CAMPO_TRAMPA } from "@/lib/validations/campos";

const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const V1 = "11111111-1111-4111-8111-111111111111";
const CLAVE = "99999999-9999-4999-8999-999999999999";
const TOKEN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const PRODUCTOS: ProductoCatalogo[] = [
  { id: P1, slug: "lapicera", name: "Lapicera", sku: "LAP-1", effective_price: 1500, is_available: true, has_variants: false },
  { id: P2, slug: "cuaderno", name: "Cuaderno", sku: "CUA-1", effective_price: 8500, is_available: false, has_variants: true },
];
const VARIANTES: VarianteCatalogo[] = [
  { id: V1, product_id: P2, attribute_name: "Tipo", value: "Rayado", is_available: true },
];

function entradaValida(cambios: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nombre: "Ana",
    apellido: "Pérez",
    email: "Ana@Correo.com",
    telefono: "11 5555-0123",
    claveSolicitud: CLAVE,
    facturaAbierta: false,
    lineas: [{ productoId: P1, varianteId: null, cantidad: 2, precioVisto: 1500 }],
    ...cambios,
  };
}

function crearDeps(cambios: Partial<DependenciasPedidos> = {}) {
  const crearPedido = vi.fn(async (pedido: NuevoPedido): Promise<PedidoCreado> => {
    void pedido;
    return { numeroPedido: "LB-1001", total: 3000, token: TOKEN, yaExistia: false };
  });
  const deps: DependenciasPedidos = {
    compraHabilitada: async () => true,
    leerCatalogo: async () => ({ ok: true, data: { productos: PRODUCTOS, variantes: VARIANTES } }),
    crearPedido,
    registrarError: vi.fn(),
    ...cambios,
  };
  return { deps, crearPedido, registrarError: deps.registrarError as ReturnType<typeof vi.fn> };
}

describe("confirmarPedido", () => {
  it("rechaza el CUIT del emisor en Factura A incluso con separadores", async () => {
    const { deps, crearPedido } = crearDeps();
    vi.stubEnv("ARCA_CUIT", "20123456786");
    try {
      const entrada = entradaValida({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20-12345678-6",
        condicionFiscal: "RESPONSABLE_INSCRIPTO", razonSocial: "Cliente de prueba" });
      for (const medio of ["BANK_TRANSFER", "MERCADO_PAGO"] as const) {
        expect(await confirmarPedido(entrada, deps, medio)).toEqual({
          tipo: "campos", errores: { numeroDocumento: "El CUIT del comprador no puede ser el de la librería." },
        });
      }
      expect(crearPedido).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("éxito: crea el pedido con los datos limpios y devuelve el token", async () => {
    const { deps, crearPedido } = crearDeps();
    const resultado = await confirmarPedido(entradaValida(), deps);
    expect(resultado).toEqual({ tipo: "ok", token: TOKEN });
    expect(crearPedido).toHaveBeenCalledTimes(1);
    const enviado = crearPedido.mock.calls[0][0];
    expect(enviado.datos.email).toBe("ana@correo.com");
    expect(enviado.datos.factura).toBeNull();
    expect(enviado.items).toHaveLength(1);
    expect(enviado.items[0]).toMatchObject({ nombre: "Lapicera", sku: "LAP-1", precioUnitario: 1500, cantidad: 2 });
    expect(enviado.subtotal).toBe(3000);
    expect(enviado.total).toBe(3000);
    expect(enviado.paymentMethod).toBe("BANK_TRANSFER");
  });

  it("fija Mercado Pago como medio antes de crear el pedido", async () => {
    const { deps, crearPedido } = crearDeps();
    const resultado = await confirmarPedido(entradaValida(), deps, "MERCADO_PAGO");
    expect(resultado).toEqual({ tipo: "ok", token: TOKEN });
    expect(crearPedido.mock.calls[0][0].paymentMethod).toBe("MERCADO_PAGO");
  });

  it("con factura abierta reenvía los datos fiscales normalizados", async () => {
    const { deps, crearPedido } = crearDeps();
    await confirmarPedido(
      entradaValida({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20-12345678-6", condicionFiscal: "MONOTRIBUTISTA", razonSocial: " Prueba SRL " }),
      deps,
    );
    expect(crearPedido.mock.calls[0][0].datos.factura).toEqual({
      tipoDocumento: "CUIT",
      numeroDocumento: "20123456786",
      condicionFiscal: "MONOTRIBUTISTA",
      razonSocial: "Prueba SRL",
    });
  });

  it("no crea una compra si se fuerza exento en la solicitud de A", async () => {
    const { deps, crearPedido } = crearDeps();
    await confirmarPedido(entradaValida({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20123456786",
      condicionFiscal: "EXENTO", razonSocial: "Ejemplo" }), deps);
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("campo trampa lleno: no llama a nada y responde el error genérico", async () => {
    const { deps, crearPedido } = crearDeps({ leerCatalogo: vi.fn() });
    const resultado = await confirmarPedido(entradaValida({ [CAMPO_TRAMPA]: "http://spam" }), deps);
    expect(resultado).toEqual({ tipo: "error" });
    expect(crearPedido).not.toHaveBeenCalled();
    expect(deps.leerCatalogo).not.toHaveBeenCalled();
  });

  it("datos inválidos y largos excedidos: errores por campo y no crea nada", async () => {
    const { deps, crearPedido } = crearDeps();
    const resultado = await confirmarPedido(
      entradaValida({ nombre: "", apellido: "x".repeat(61), email: "no-es-email", telefono: "abc" }),
      deps,
    );
    expect(resultado.tipo).toBe("campos");
    if (resultado.tipo === "campos") {
      expect(Object.keys(resultado.errores).sort()).toEqual(["apellido", "email", "nombre", "telefono"]);
    }
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("clave de solicitud ausente, vacía o mal formada: error de campo y no se llama a crearPedido", async () => {
    for (const claveSolicitud of [undefined, "", "no-es-uuid", 123, ` ${CLAVE}`]) {
      const { deps, crearPedido } = crearDeps();
      const resultado = await confirmarPedido(entradaValida({ claveSolicitud }), deps);
      expect(resultado.tipo).toBe("campos");
      if (resultado.tipo === "campos") expect(resultado.errores.claveSolicitud).toBeTruthy();
      expect(crearPedido).not.toHaveBeenCalled();
    }
  });

  it("una clave válida se reenvía tal cual a crearPedido", async () => {
    const { deps, crearPedido } = crearDeps();
    await confirmarPedido(entradaValida(), deps);
    expect(crearPedido.mock.calls[0][0].datos.claveSolicitud).toBe(CLAVE);
  });

  it("dos llamadas con la misma clave devuelven el mismo pedido y la base falsa registra una sola creación", async () => {
    const creados = new Map<string, PedidoCreado>();
    let creaciones = 0;
    let respuestaRepetida: PedidoCreado | undefined;
    const crearPedido = async (pedido: NuevoPedido): Promise<PedidoCreado> => {
      const existente = creados.get(pedido.datos.claveSolicitud);
      if (existente) {
        respuestaRepetida = { ...existente, yaExistia: true };
        return respuestaRepetida;
      }
      creaciones += 1;
      const nuevo: PedidoCreado = { numeroPedido: `LB-${1000 + creaciones}`, total: pedido.total, token: TOKEN, yaExistia: false };
      creados.set(pedido.datos.claveSolicitud, nuevo);
      return nuevo;
    };
    const { deps } = crearDeps({ crearPedido });
    const primero = await confirmarPedido(entradaValida(), deps);
    const segundo = await confirmarPedido(entradaValida(), deps);
    expect(primero).toEqual(segundo);
    expect(creaciones).toBe(1);
    expect(creados.get(CLAVE)?.yaExistia).toBe(false);
    expect(respuestaRepetida?.yaExistia).toBe(true);
  });

  it("líneas inválidas (cantidad 0, 100, 'abc', vacío): se rechazan sin ajustar", async () => {
    for (const lineas of [
      [{ productoId: P1, varianteId: null, cantidad: 0, precioVisto: 1500 }],
      [{ productoId: P1, varianteId: null, cantidad: 100, precioVisto: 1500 }],
      [{ productoId: P1, varianteId: null, cantidad: "abc", precioVisto: 1500 }],
      [],
      "no-es-lista",
    ]) {
      const { deps, crearPedido } = crearDeps();
      const resultado = await confirmarPedido(entradaValida({ lineas }), deps);
      expect(resultado.tipo).toBe("campos");
      if (resultado.tipo === "campos") expect(resultado.errores.carrito).toBeTruthy();
      expect(crearPedido).not.toHaveBeenCalled();
    }
  });

  it("entrada que no es un objeto: no lanza", async () => {
    const { deps, crearPedido } = crearDeps();
    for (const entrada of [null, undefined, "texto", 42, []]) {
      const resultado = await confirmarPedido(entrada, deps);
      expect(resultado.tipo).toBe("campos");
    }
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("WhatsApp sin configurar: no crea el pedido", async () => {
    const { deps, crearPedido } = crearDeps({ compraHabilitada: async () => false });
    expect(await confirmarPedido(entradaValida(), deps)).toEqual({ tipo: "sin-whatsapp" });
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("un precio adulterado en el navegador no cambia el total: se rechaza y la base manda", async () => {
    const { deps, crearPedido } = crearDeps();
    const resultado = await confirmarPedido(
      entradaValida({
        lineas: [{ productoId: P1, varianteId: null, cantidad: 2, precioVisto: 1, precio: 1, total: 1 }],
        total: 1,
      }),
      deps,
    );
    expect(resultado.tipo).toBe("cambios");
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("campos extra (precio, nombre, total) se ignoran: el total enviado sale de la base", async () => {
    const { deps, crearPedido } = crearDeps();
    await confirmarPedido(
      entradaValida({
        lineas: [{ productoId: P1, varianteId: null, cantidad: 2, precioVisto: 1500, nombre: "Hackeado", precio: 1, total: 1 }],
        total: 1,
        subtotal: 1,
      }),
      deps,
    );
    const enviado = crearPedido.mock.calls[0][0];
    expect(enviado.total).toBe(3000);
    expect(enviado.items[0].nombre).toBe("Lapicera");
  });

  it("cambios (precio): no crea y devuelve el carrito actualizado", async () => {
    const { deps, crearPedido } = crearDeps();
    const resultado = await confirmarPedido(
      entradaValida({ lineas: [{ productoId: P1, varianteId: null, cantidad: 2, precioVisto: 1200 }] }),
      deps,
    );
    expect(crearPedido).not.toHaveBeenCalled();
    expect(resultado.tipo).toBe("cambios");
    if (resultado.tipo === "cambios") {
      expect(resultado.cambios).toHaveLength(1);
      expect(resultado.cambios[0]).toMatchObject({ tipo: "precio", anterior: 1200, actual: 1500 });
      expect(resultado.lineas).toHaveLength(1);
      expect(resultado.lineas[0]).toMatchObject({ precio: 1500, cantidad: 2 });
    }
  });

  it("todos los ítems no disponibles: cambios con carrito vacío", async () => {
    const { deps, crearPedido } = crearDeps();
    const resultado = await confirmarPedido(
      entradaValida({ lineas: [{ productoId: P2, varianteId: null, cantidad: 1, precioVisto: 8500 }] }),
      deps,
    );
    expect(crearPedido).not.toHaveBeenCalled();
    expect(resultado).toMatchObject({ tipo: "cambios", lineas: [] });
  });

  it("variante disponible en un producto con variantes cuyo is_available es falso: se acepta", async () => {
    const { deps, crearPedido } = crearDeps();
    const resultado = await confirmarPedido(
      entradaValida({ lineas: [{ productoId: P2, varianteId: V1, cantidad: 1, precioVisto: 8500 }] }),
      deps,
    );
    expect(resultado.tipo).toBe("ok");
    expect(crearPedido.mock.calls[0][0].items[0]).toMatchObject({ varianteId: V1, atributo: "Tipo", valorVariante: "Rayado" });
  });

  it("error de lectura del catálogo: mensaje genérico y no crea nada", async () => {
    const { deps, crearPedido } = crearDeps({ leerCatalogo: async () => ({ ok: false }) });
    expect(await confirmarPedido(entradaValida(), deps)).toEqual({ tipo: "error" });
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("error de la base: devuelve error amigable y registra el detalle sin datos personales", async () => {
    const crearPedido = async (): Promise<PedidoCreado> => {
      throw new Error("falló la transacción");
    };
    const { deps, registrarError } = crearDeps({ crearPedido });
    const resultado = await confirmarPedido(entradaValida(), deps);
    expect(resultado).toEqual({ tipo: "error" });
    expect(registrarError).toHaveBeenCalledTimes(1);
    const [contexto, error] = registrarError.mock.calls[0];
    expect(contexto).toBe("pedidos.confirmar");
    expect(JSON.stringify(String(error))).not.toMatch(/ana@correo\.com|Pérez|5555/i);
  });

  it("falta la clave de servicio (el cliente admin lanza): error amigable y no rompe", async () => {
    const crearPedido = async (): Promise<PedidoCreado> => {
      throw new Error("Falta la variable de entorno de la clave de servicio.");
    };
    const { deps, registrarError } = crearDeps({ crearPedido });
    expect(await confirmarPedido(entradaValida(), deps)).toEqual({ tipo: "error" });
    expect(registrarError).toHaveBeenCalledTimes(1);
  });
});

function depsArrepentimiento(cambios: Partial<DependenciasArrepentimiento> = {}) {
  const guardar = vi.fn(async (): Promise<"ok" | "colision"> => "ok");
  const deps: DependenciasArrepentimiento = {
    guardar,
    aleatorio: () => 0,
    numeroWhatsApp: async () => "541155550123",
    registrarError: vi.fn(),
    ...cambios,
  };
  return { deps, guardar };
}

const ENTRADA_ARREPENTIMIENTO = { numeroPedido: "LB-1001", email: "Ana@Correo.com", motivo: "" };

describe("registrarArrepentimiento", () => {
  it("guarda y devuelve el código de constancia con el enlace de WhatsApp", async () => {
    const { deps, guardar } = depsArrepentimiento();
    const resultado = await registrarArrepentimiento(ENTRADA_ARREPENTIMIENTO, deps);
    expect(resultado.tipo).toBe("ok");
    if (resultado.tipo === "ok") {
      expect(resultado.codigo).toBe("ARR-AAAAAAAA");
      expect(resultado.urlWhatsApp).toContain("https://wa.me/541155550123?text=");
      expect(decodeURIComponent(resultado.urlWhatsApp ?? "")).toContain("ARR-AAAAAAAA");
    }
    expect(guardar).toHaveBeenCalledWith("ARR-AAAAAAAA", { numeroPedido: "LB-1001", email: "ana@correo.com", motivo: null });
  });

  it("sin número de WhatsApp: se registra y no hay enlace", async () => {
    const { deps } = depsArrepentimiento({ numeroWhatsApp: async () => null });
    const resultado = await registrarArrepentimiento(ENTRADA_ARREPENTIMIENTO, deps);
    expect(resultado).toMatchObject({ tipo: "ok", urlWhatsApp: null });
  });

  it("reintenta con otro código ante una colisión", async () => {
    let llamada = 0;
    const guardar = vi.fn(async (): Promise<"ok" | "colision"> => (++llamada === 1 ? "colision" : "ok"));
    let contador = 0;
    const { deps } = depsArrepentimiento({ guardar, aleatorio: () => ((contador++ % 31) + 0.5) / 31 });
    const resultado = await registrarArrepentimiento(ENTRADA_ARREPENTIMIENTO, deps);
    expect(resultado.tipo).toBe("ok");
    expect(guardar).toHaveBeenCalledTimes(2);
    const [primero, segundo] = guardar.mock.calls.map((llamadaGuardar) => (llamadaGuardar as unknown as [string])[0]);
    expect(primero).not.toBe(segundo);
  });

  it("si todas las colisiones fallan, error amigable (3 reintentos)", async () => {
    const guardar = vi.fn(async (): Promise<"ok" | "colision"> => "colision");
    const { deps } = depsArrepentimiento({ guardar });
    expect(await registrarArrepentimiento(ENTRADA_ARREPENTIMIENTO, deps)).toEqual({ tipo: "error" });
    expect(guardar).toHaveBeenCalledTimes(4);
  });

  it("misma forma de respuesta con un pedido inexistente (no consulta pedidos)", async () => {
    const { deps } = depsArrepentimiento();
    const existente = await registrarArrepentimiento({ ...ENTRADA_ARREPENTIMIENTO, numeroPedido: "LB-1001" }, deps);
    const inexistente = await registrarArrepentimiento({ ...ENTRADA_ARREPENTIMIENTO, numeroPedido: "LB-99999" }, deps);
    expect(Object.keys(existente).sort()).toEqual(Object.keys(inexistente).sort());
    expect(inexistente.tipo).toBe("ok");
  });

  it("campos inválidos: errores por campo y no guarda", async () => {
    const { deps, guardar } = depsArrepentimiento();
    const resultado = await registrarArrepentimiento({ numeroPedido: "", email: "x", motivo: "m".repeat(1001) }, deps);
    expect(resultado.tipo).toBe("campos");
    if (resultado.tipo === "campos") {
      expect(Object.keys(resultado.errores).sort()).toEqual(["email", "motivo", "numeroPedido"]);
    }
    expect(guardar).not.toHaveBeenCalled();
  });

  it("campo trampa lleno: no guarda y responde el error genérico", async () => {
    const { deps, guardar } = depsArrepentimiento();
    const resultado = await registrarArrepentimiento({ ...ENTRADA_ARREPENTIMIENTO, [CAMPO_TRAMPA]: "spam" }, deps);
    expect(resultado).toEqual({ tipo: "error" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("error al guardar: error amigable y se registra", async () => {
    const guardar = async (): Promise<"ok" | "colision"> => {
      throw new Error("sin clave de servicio");
    };
    const { deps } = depsArrepentimiento({ guardar });
    expect(await registrarArrepentimiento(ENTRADA_ARREPENTIMIENTO, deps)).toEqual({ tipo: "error" });
    expect(deps.registrarError).toHaveBeenCalledTimes(1);
  });
});
