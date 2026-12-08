import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verificarFirmaWebhookMercadoPago } from "@/lib/mercado-pago/firma";

const CLAVE_HMAC_PRUEBA = "clave-prueba";
const REQUEST_ID = "request-123";
const DATA_ID = "PAYMENT-ABC-123";
const TIMESTAMP = "1700000000000";

function firmar(dataId = DATA_ID, requestId = REQUEST_ID): string {
  const manifiesto = "id:" + dataId.toLowerCase() + ";request-id:" + requestId + ";ts:" + TIMESTAMP + ";";
  const digest = createHmac("sha256", CLAVE_HMAC_PRUEBA).update(manifiesto).digest("hex");
  return "ts=" + TIMESTAMP + ",v1=" + digest;
}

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
