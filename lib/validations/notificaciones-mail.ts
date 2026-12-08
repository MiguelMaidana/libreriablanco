import { esObjeto } from "@/lib/validations/campos";
import type { DatosConfiguracionNotificacionesMail } from "@/types/notificaciones-mail";

export type ResultadoValidacionNotificacionesMail =
  | { ok: true; datos: DatosConfiguracionNotificacionesMail & { version: number } }
  | { ok: false; errores: Record<string, string> };

const EMAIL_VALIDO = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(\.[A-Za-z]{2,}|\.xn--[A-Za-z0-9-]+)$/;

function emailNormalizado(valor: unknown, opcional: boolean): string | null | undefined {
  if (opcional && (valor === null || valor === "")) return null;
  if (typeof valor !== "string") return undefined;
  const normalizado = valor.trim().toLowerCase();
  if (normalizado.length < 3 || normalizado.length > 254 || !EMAIL_VALIDO.test(normalizado)) return undefined;
  return normalizado;
}

export function validarConfiguracionNotificacionesMail(entrada: unknown): ResultadoValidacionNotificacionesMail {
  if (!esObjeto(entrada) || Object.keys(entrada).some((key) => !["version", "notificationEmail", "customerEmailEnabled", "senderEmail"].includes(key))) {
    return { ok: false, errores: { general: "La configuración no es válida." } };
  }
  const errores: Record<string, string> = {};
  const version = typeof entrada.version === "number" ? entrada.version : NaN;
  if (!Number.isSafeInteger(version) || version < 1) errores.version = "Actualizá la página antes de guardar.";
  const notificationEmail = emailNormalizado(entrada.notificationEmail, true);
  if (notificationEmail === undefined) errores.notificationEmail = "Ingresá un email válido o dejá el campo vacío.";
  const senderEmail = emailNormalizado(entrada.senderEmail, false);
  if (!senderEmail) errores.senderEmail = "Ingresá un email remitente válido.";
  if (typeof entrada.customerEmailEnabled !== "boolean") errores.customerEmailEnabled = "Elegí si se envía email al cliente.";
  if (Object.keys(errores).length) return { ok: false, errores };
  return {
    ok: true,
    datos: {
      version,
      notificationEmail: notificationEmail ?? null,
      senderEmail: senderEmail!,
      customerEmailEnabled: entrada.customerEmailEnabled as boolean,
    },
  };
}

export function validarEmailPersistido(valor: string | null): string | null {
  if (!valor || valor !== valor.trim().toLowerCase()) return null;
  return emailNormalizado(valor, false) ?? null;
}
