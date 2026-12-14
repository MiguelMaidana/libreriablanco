import { afterEach, describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fechaArgentina, vencimiento } from "@/utils/dias-habiles";
import { validarQueja, cambioLegal, fiscalValido, diaValido } from "@/lib/validations/legales";
import { normalizarPermisos, esCodigoPermiso } from "@/utils/permisos";
import { crearEmailPedido } from "@/lib/notificaciones-mail/plantillas";
import { ComprobanteImprimible } from "@/components/admin/ComprobanteImprimible";
import { transparencia, plazoRevocacion, leyendaAAIP } from "@/lib/content/legales";
import { PrecioNeto } from "@/components/store/PrecioNeto";
import { importeFiscal } from "@/lib/content/legales";
import { despachar } from "@/services/constancias";
import type { Calendario } from "@/types/legales";

const mock = vi.hoisted(() => ({ send: vi.fn(), admin: vi.fn() }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: mock.send };
  },
}));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: mock.admin }));
vi.mock("@/services/notificaciones-mail-datos", () => ({
  leerConfiguracionNotificacionesMail: async () => ({
    customerEmailEnabled: false,
    senderEmail: "tienda@example.com",
  }),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("R2 y R8: plazos, control y prórroga", () => {
  expect(leyendaAAIP).toContain("Órgano de Control de la Ley N° 25.326");
  expect(plazoRevocacion).toContain("10 días corridos");
  expect(plazoRevocacion).toContain("siguiente día hábil");
});
it("R4/R6: solo URL del QR fiscal por HTTPS, sin HTML ni otros destinos", () => {
  expect(fiscalValido("https://qr.afip.gob.ar/?ejemplo")).toBe(true);
  for (const url of [
    "https://qr.afip.gob.ar.ejemplo/?falso",
    "https://qr.afip.gob.ar@ejemplo.org/?a",
    "javascript:alert(1)",
    "<iframe>",
    "http://qr.afip.gob.ar/?a",
  ])
    expect(fiscalValido(url)).toBe(false);
});
it("R5: fecha civil, fin de semana, duplicados, cobertura y cambio de año", () => {
  const cal: Calendario = {
    version: 1,
    reviews: { "2026": { source: "prueba", at: "2026-01-01" } },
    days: [],
  };
  const inicio = "2026-03-03T01:00:00Z";
  expect(fechaArgentina(inicio)).toBe("2026-03-02");
  expect(vencimiento(inicio, cal)).toEqual({ fecha: "2026-03-23", provisional: false });
  cal.days = ["2026-03-07", "2026-03-09", "2026-03-09"].map((day) => ({
    day,
    reason: "prueba",
    source: "local",
  }));
  expect(vencimiento(inicio, cal).fecha).toBe("2026-03-24");
  expect(vencimiento("2026-12-30T12:00:00Z", cal).provisional).toBe(true);
  expect(diaValido("2026-02-29")).toBe(false);
  expect(diaValido("2028-02-29")).toBe(true);
  const f = new FormData();
  f.set("op", "save");
  f.set("day", "2026-02-30");
  f.set("source", "prueba");
  f.set("reason", "feriado");
  expect(cambioLegal(f)).toBeNull();
  f.set("day", "2026-03-02");
  expect(cambioLegal(f)).toMatchObject({ op: "save", day: "2026-03-02" });
});
it("R5: mínima autorización y presentación sin compra, con copia textual", () => {
  expect(normalizarPermisos(["COMPLAINTS:EDIT"])).toEqual(
    new Set(["COMPLAINTS:EDIT", "COMPLAINTS:VIEW"]),
  );
  expect(esCodigoPermiso("COMPLAINTS:DELETE")).toBe(false);
  const f = new FormData();
  const entrada = {
    full_name: "Persona Ficticia",
    phone: "1100000000",
    email: "persona@example.com",
    document: "00000000",
    message: "  primera\n<prueba>  ",
  };
  for (const [k, v] of Object.entries(entrada)) f.set(k, v);
  expect(validarQueja(f)).toEqual(entrada);
  for (const [k, v] of Object.entries(entrada)) {
    f.delete(k);
    expect(validarQueja(f)).toBeNull();
    f.set(k, v);
  }
  f.set("website", "spam");
  expect(validarQueja(f)).toBeNull();
});

describe("R5/R8: constancias con proveedor simulado", () => {
  function base(retiro = false) {
    const registro = {
      id: "ref",
      complaint_id: retiro ? null : "q",
      withdrawal_id: retiro ? "r" : null,
    };
    const update = vi.fn();
    const rpc = vi.fn().mockResolvedValue({ data: 1 });
    const db = {
      rpc,
      from: (tabla: string) => {
        const cadena = {
          select: () => cadena,
          eq: () => cadena,
          update: (v: unknown) => {
            update(v);
            return cadena;
          },
          single: async () => ({
            data:
              tabla === "legal_receipts"
                ? registro
                : retiro
                  ? { id: "r", confirmation_code: "ARR-ABCDEFGH", email: "a@example.com" }
                  : { email: "a@example.com", message: "Texto\n<prueba>" },
          }),
        };
        return cadena;
      },
    };
    mock.admin.mockReturnValue(db);
    vi.stubEnv("RESEND_API_KEY", "simulada");
    return { rpc, update };
  }
  it("copia literal y un envío al competir dos solicitudes con confirmación apagada", async () => {
    const { rpc, update } = base();
    rpc.mockResolvedValueOnce({ data: 1 }).mockResolvedValue({ data: null });
    mock.send.mockResolvedValue({ data: { id: "simulado" } });
    await Promise.all([despachar({ queja: "q" }), despachar({ queja: "q" })]);
    expect(mock.send).toHaveBeenCalledTimes(1);
    expect(mock.send.mock.calls[0][0].text).toContain("Texto\n<prueba>");
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ state: "accepted" }));
  });
  it("envía código y distingue incertidumbre de rechazo", async () => {
    const { update } = base(true);
    mock.send.mockRejectedValueOnce(new Error());
    expect(await despachar({ codigo: "ARR-ABCDEFGH" })).toBe(false);
    expect(mock.send.mock.calls[0][0].text).toContain("ARR-ABCDEFGH");
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ state: "uncertain" }));
    mock.send.mockResolvedValueOnce({ error: { statusCode: 422 } });
    await despachar({ id: "ref", actor: "actor", attempt: 1, checked: true });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ state: "failed" }));
  });
});

it.each(["BANK_TRANSFER", "MERCADO_PAGO"])(
  "R1/R10: enlaces al cliente en HTML y texto %s",
  (medioPago) => {
    const pedido = {
      id: "id",
      numero: "1",
      token: "",
      total: 10,
      medioPago,
      nombre: "Prueba",
      apellido: "Ejemplo",
      email: "prueba@example.com",
      telefono: "",
      factura: {
        tipoDocumento: null,
        numeroDocumento: null,
        condicionFiscal: null,
        razonSocial: null,
      },
      items: [],
    };
    const config = {
      storeName: "Prueba",
      branchName: null,
      address: null,
      openingHours: null,
      phone: null,
      whatsappNumber: null,
      pickupText: null,
      proofTemplate: null,
      shippingTemplate: null,
      transferAlias: null,
      transferCbu: null,
      transferHolder: null,
      transferBank: null,
      transferInstructions: null,
      publicEmail: null,
    };
    vi.stubEnv("SITE_URL", "https://tienda.example");
    const mail = crearEmailPedido(pedido, config, "cliente");
    for (const url of ["/terminos-y-condiciones", "/arrepentimiento"]) {
      expect(mail.text).toContain("https://tienda.example" + url);
      expect(mail.html).toContain("https://tienda.example" + url);
    }
    vi.stubEnv("SITE_URL", "http://inseguro.example");
    expect(crearEmailPedido(pedido, config, "cliente").html).not.toContain("inseguro.example");
  },
);
it("R7: conserva centavos en el precio fiscal", () => {
  const neto = renderToStaticMarkup(createElement(PrecioNeto, { neto: 8.26 }));
  expect(neto).toContain("8,26");
  expect(neto).toContain("PRECIO SIN IMPUESTOS NACIONALES");
});

it("R11: solo B incluye IVA del comprobante mixto, sin suponer otros impuestos", () => {
  const detalle = {
    orderItemId: "a",
    descripcion: "Ejemplo",
    cantidad: 1,
    alicuotaOriginal: 21 as const,
    alicuotaAplicada: 21 as const,
    subtotalCentavos: 12100,
    netoCentavos: 10000,
    ivaCentavos: 2100,
    exentoCentavos: 0,
  };
  function imprimir(tipo: "A" | "B") {
    return renderToStaticMarkup(
      createElement(ComprobanteImprimible, {
        emisor: { business_name: "Prueba", commercial_address: "(ejemplo)", gross_income_registration: "(ejemplo)", activity_start: null },
        orderNumber: "1",
        cuitEmisor: "",
        condicionEmisor: "",
        fechaEmision: "20261214",
        receptor: { nombre: null, tipoDocumento: 99, condicion: null, numeroDocumento: "0" },
        factura: {
          tipo,
          puntoVenta: 1,
          numero: 1,
          cae: null,
          caeVencimiento: null,
          totalCentavos: 22100,
          detalles: [
            detalle,
            {
              ...detalle,
              orderItemId: "b",
              alicuotaAplicada: 0,
              alicuotaOriginal: 0,
              ivaCentavos: 0,
              subtotalCentavos: 10000,
              netoCentavos: 0,
              exentoCentavos: 10000,
            },
          ],
        },
        qr: {
          url: "https://example.com",
          dataUrl: "data:image/png;base64,AAAA",
          payload: {
            ver: 1,
            fecha: "2026-12-14",
            cuit: 0,
            ptoVta: 1,
            tipoCmp: 6,
            nroCmp: 1,
            importe: 221,
            moneda: "PES",
            ctz: 1,
            tipoCodAut: "E",
            codAut: 0,
          },
        },
      }),
    );
  }
  expect(imprimir("A")).not.toContain(transparencia.titulo);
  const b = imprimir("B");
  expect(b).toContain(transparencia.titulo);
  // Formato de la factura B real de ARCA: "IVA Contenido: $ x" y "Importe Otros Tributos" en totales, sin línea de
  // otros impuestos nacionales indirectos (decisión 8 ajustada el 2026-12-14).
  expect(b.replace(/\s/g, " ")).toContain("IVA Contenido: $ 21,00");
  expect(b).toContain("Importe Otros Tributos:");
  expect(b).not.toContain("otros impuestos nacionales indirectos");
  expect(b).toContain("Código QR");
});
