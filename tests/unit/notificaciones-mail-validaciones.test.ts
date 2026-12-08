import { describe, expect, it } from "vitest";
import { validarConfiguracionNotificacionesMail, validarEmailPersistido } from "@/lib/validations/notificaciones-mail";

describe("validarConfiguracionNotificacionesMail", () => {
  it("normaliza casillas y conserva la casilla privada opcional", () => {
    expect(validarConfiguracionNotificacionesMail({ version: 2, notificationEmail: "  AVISOS@EXAMPLE.COM ", senderEmail: "TIENDA@EXAMPLE.COM", customerEmailEnabled: false }))
      .toEqual({ ok: true, datos: { version: 2, notificationEmail: "avisos@example.com", senderEmail: "tienda@example.com", customerEmailEnabled: false } });
    expect(validarConfiguracionNotificacionesMail({ version: 1, notificationEmail: "", senderEmail: "onboarding@resend.dev", customerEmailEnabled: false }))
      .toMatchObject({ ok: true, datos: { notificationEmail: null } });
  });

  it("rechaza versión, tipo, email y campos extra inválidos", () => {
    expect(validarConfiguracionNotificacionesMail({ version: 0, notificationEmail: "mal", senderEmail: "mal", customerEmailEnabled: "false", extra: true })).toMatchObject({ ok: false });
  });
});

describe("validarEmailPersistido", () => {
  it("omite valores persistidos ausentes, mal formados o no normalizados", () => {
    expect(validarEmailPersistido(null)).toBeNull();
    expect(validarEmailPersistido("contacto roto")).toBeNull();
    expect(validarEmailPersistido("CONTACTO@example.com")).toBeNull();
    expect(validarEmailPersistido("contacto@example.com")).toBe("contacto@example.com");
  });
});
