import { procesarWebhookMercadoPago, verificarWebhookMercadoPago } from "@/services/mercado-pago";
import type { TemaNotificacionMercadoPago } from "@/types/mercado-pago";

export const runtime = "nodejs";

const TEMAS_VALIDOS = new Set<TemaNotificacionMercadoPago>([
  "payment",
  "topic_claims_integration_wh",
  "topic_chargebacks_wh",
]);

function temaValido(valor: string | null): valor is TemaNotificacionMercadoPago {
  return valor !== null && TEMAS_VALIDOS.has(valor as TemaNotificacionMercadoPago);
}

function idDesdeCuerpo(cuerpo: unknown): string | null {
  if (typeof cuerpo !== "object" || cuerpo === null || !("data" in cuerpo)) return null;
  const dato = (cuerpo as { data?: unknown }).data;
  if (typeof dato !== "object" || dato === null || !("id" in dato)) return null;
  const id = (dato as { id?: unknown }).id;
  return typeof id === "string" || typeof id === "number" ? String(id) : null;
}

export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let cuerpo: unknown = null;
  try {
    cuerpo = await request.json();
  } catch {
    // Mercado Pago también comunica el recurso en los parámetros de la URL.
  }
  const dataId = url.searchParams.get("data.id") ?? idDesdeCuerpo(cuerpo);
  const tipo = url.searchParams.get("type") ?? url.searchParams.get("topic");
  const tipoCuerpo =
    typeof cuerpo === "object" && cuerpo !== null && "type" in cuerpo && typeof cuerpo.type === "string"
      ? cuerpo.type
      : null;
  const temaCrudo = tipo ?? tipoCuerpo;

  if (!dataId || !temaValido(temaCrudo)) return Response.json({ received: true }, { status: 200 });
  const requestId = request.headers.get("x-request-id");
  const signature = request.headers.get("x-signature");
  if (!requestId || !verificarWebhookMercadoPago({ dataId, requestId, signature })) {
    return Response.json({ error: "Notificación inválida" }, { status: 401 });
  }

  try {
    await procesarWebhookMercadoPago(temaCrudo, dataId);
    return Response.json({ received: true }, { status: 200 });
  } catch {
    return Response.json({ error: "No se pudo procesar la notificación" }, { status: 503 });
  }
}
