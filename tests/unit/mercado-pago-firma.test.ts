import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verificarFirmaWebhookMercadoPago } from "@/lib/mercado-pago/firma";

const CLAVE_HMAC_PRUEBA = "clave-prueba";
const REQUEST_ID = "request-123";
const DATA_ID = "PAYMENT-ABC-123";
const TIMESTAMP = "1700000000000";

function firmar(dataId = DATA_ID, requestId = REQUEST_ID, ts = TIMESTAMP): string {
  const manifiesto = "id:" + dataId.toLowerCase() + ";request-id:" + requestId + ";ts:" + ts + ";";
  const digest = createHmac("sha256", CLAVE_HMAC_PRUEBA).update(manifiesto).digest("hex");
  return "ts=" + ts + ",v1=" + digest;
}

beforeEach(() => { vi.spyOn(Date, "now").mockReturnValue(1700000000000); });
afterEach(() => { vi.restoreAllMocks(); });

describe("firma de notificaciones de Mercado Pago", () => {
  it("acepta una firma válida con identificador normalizado a minúsculas", () => {
    expect(
      verificarFirmaWebhookMercadoPago({
        claveHmac: CLAVE_HMAC_PRUEBA,
        dataId: DATA_ID,
        requestId: REQUEST_ID,
        signature: firmar(),
      }),
    ).toBe(true);
  });

  it("rechaza firma ausente, truncada o asociada a otro recurso", () => {
    const entrada = { claveHmac: CLAVE_HMAC_PRUEBA, dataId: DATA_ID, requestId: REQUEST_ID };
    expect(verificarFirmaWebhookMercadoPago({ ...entrada, signature: null })).toBe(false);
    expect(verificarFirmaWebhookMercadoPago({ ...entrada, signature: "ts=1,v1=bad" })).toBe(false);
    expect(verificarFirmaWebhookMercadoPago({ ...entrada, signature: firmar("otro-id") })).toBe(false);
  });
});

it.each([
  ["1699999700", true], ["1700000300", true], ["1699999700000", true], ["1700000300000", true],
  ["1699999699999", false], ["1700000300001", false], ["1700000301", false], ["17000000000", false],
])("comprueba la antigüedad de ts=%s", (ts, valido) => {
  expect(verificarFirmaWebhookMercadoPago({
    claveHmac: CLAVE_HMAC_PRUEBA, dataId: DATA_ID, requestId: REQUEST_ID, signature: firmar(DATA_ID, REQUEST_ID, ts),
  })).toBe(valido);
});
