import { createHmac, timingSafeEqual } from "node:crypto";

type EntradaFirmaWebhook = {
  claveHmac: string;
  dataId: string;
  requestId: string;
  signature: string | null;
};

function extraerPartesFirma(signature: string): { timestamp: string; digest: string } | null {
  const partes = new Map(
    signature
      .split(",")
      .map((parte) => parte.trim().split("=", 2))
      .filter((parte): parte is [string, string] => parte.length === 2),
  );
  const timestamp = partes.get("ts");
  const digest = partes.get("v1");
  if (!timestamp || !/^\d+$/.test(timestamp) || !digest || !/^[a-f0-9]{64}$/i.test(digest)) return null;
  return { timestamp, digest };
}

/** Valida la firma HMAC-SHA256 de Mercado Pago sobre el manifiesto canónico del webhook. */
export function verificarFirmaWebhookMercadoPago(entrada: EntradaFirmaWebhook): boolean {
  if (!entrada.claveHmac || !entrada.dataId || !entrada.requestId || !entrada.signature) return false;
  const partes = extraerPartesFirma(entrada.signature);
  if (!partes || !/^(?:\d{10}|\d{13})$/.test(partes.timestamp)) return false;
  const instante = Number(partes.timestamp) * (partes.timestamp.length === 10 ? 1000 : 1);
  if (Math.abs(Date.now() - instante) > 300_000) return false;

  const manifiesto = "id:" + entrada.dataId.toLowerCase() + ";request-id:" + entrada.requestId + ";ts:" + partes.timestamp + ";";
  const esperado = createHmac("sha256", entrada.claveHmac).update(manifiesto).digest();
  const recibido = Buffer.from(partes.digest, "hex");
  return esperado.length === recibido.length && timingSafeEqual(esperado, recibido);
}
