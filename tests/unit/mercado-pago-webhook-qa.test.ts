import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dobles = vi.hoisted(() => ({ procesar: vi.fn(), clave: "hmac-ficticio-qa" }));
vi.mock("@/services/mercado-pago", async () => {
  const { verificarFirmaWebhookMercadoPago } = await import("@/lib/mercado-pago/firma");
  return {
    procesarWebhookMercadoPago: dobles.procesar,
    verificarWebhookMercadoPago: (entrada: { dataId: string; requestId: string; signature: string | null }) =>
      verificarFirmaWebhookMercadoPago({ ...entrada, claveHmac: dobles.clave }),
  };
});
import { POST } from "@/app/api/mercado-pago/webhook/route";

function solicitud(opciones: { tema?: string; id?: string; firma?: string | null; requestId?: string | null; cuerpo?: string } = {}) {
  const id = opciones.id ?? "234";
  const requestId = opciones.requestId === undefined ? "solicitud-qa" : opciones.requestId;
  const digest = createHmac("sha256", dobles.clave)
    .update(`id:${id.toLowerCase()};request-id:solicitud-qa;ts:1700000000000;`).digest("hex");
  const firma = opciones.firma === undefined ? `ts=1700000000000,v1=${digest}` : opciones.firma;
  const headers = new Headers({ "Content-Type": "application/json" });
  if (requestId !== null) headers.set("x-request-id", requestId);
  if (firma !== null) headers.set("x-signature", firma);
  return new Request(`https://tienda.example/api/mercado-pago/webhook?type=${opciones.tema ?? "payment"}&data.id=${id}`, {
    method: "POST", headers, body: opciones.cuerpo ?? JSON.stringify({ data: { id } }),
  });
}

beforeEach(() => { vi.spyOn(Date, "now").mockReturnValue(1700000000000); });
afterEach(() => { vi.restoreAllMocks(); });

describe("QA HTTP del webhook con HMAC real y persistencia simulada", () => {
  beforeEach(() => { dobles.procesar.mockReset(); dobles.procesar.mockResolvedValue(undefined); });

  it.each(["payment", "topic_claims_integration_wh", "topic_chargebacks_wh"])(
    "acepta %s únicamente después de comprobar la firma", async (tema) => {
      expect((await POST(solicitud({ tema }))).status).toBe(200);
      expect(dobles.procesar).toHaveBeenCalledExactlyOnceWith(tema, "234");
    },
  );

  it.each([null, "ts=1,v1=bad", `ts=1700000000000,v1=${"0".repeat(64)}`])(
    "no procesa la firma ausente o inválida %s", async (firma) => {
      expect((await POST(solicitud({ firma }))).status).toBe(401);
      expect(dobles.procesar).not.toHaveBeenCalled();
    },
  );

  it.each([null, "solicitud-alterada"])("rechaza x-request-id ausente o alterado %s", async (requestId) => {
    expect((await POST(solicitud({ requestId }))).status).toBe(401);
    expect(dobles.procesar).not.toHaveBeenCalled();
  });

  it("rechaza la sustitución del identificador después de firmar", async () => {
    const original = solicitud();
    const alterada = new Request(original.url.replace("data.id=234", "data.id=235"), {
      method: "POST", headers: original.headers, body: "{}",
    });
    expect((await POST(alterada)).status).toBe(401);
    expect(dobles.procesar).not.toHaveBeenCalled();
  });

  it("procesa el recurso firmado de la URL aunque el cuerpo indique otro pago", async () => {
    expect((await POST(solicitud({ cuerpo: JSON.stringify({ data: { id: "ajeno" } }) }))).status).toBe(200);
    expect(dobles.procesar).toHaveBeenCalledExactlyOnceWith("payment", "234");
  });

  it("permite reenvío tras un fallo transitorio sin exponer el detalle técnico", async () => {
    dobles.procesar.mockRejectedValueOnce(new Error("detalle interno ficticio"));
    const respuesta = await POST(solicitud());
    expect(respuesta.status).toBe(503);
    expect(await respuesta.json()).toEqual({ error: "No se pudo procesar la notificación" });
    expect((await POST(solicitud())).status).toBe(200);
    expect(dobles.procesar).toHaveBeenCalledTimes(2);
  });

  it("rechaza una firma vencida antes de consultar al proveedor", async () => {
    vi.mocked(Date.now).mockReturnValue(1700000300001);
    expect((await POST(solicitud())).status).toBe(401);
    expect(dobles.procesar).not.toHaveBeenCalled();
  });

  it("no procesa temas fuera del contrato", async () => {
    expect((await POST(solicitud({ tema: "desconocido" }))).status).toBe(200);
    expect(dobles.procesar).not.toHaveBeenCalled();
  });
});
