import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Ajuste admin-sin-configuracion: con el panel sin configuración (o con una falla transitoria al verificar el acceso) el
// armazón del panel debe RENDERIZAR el mensaje amigable. Si lanzara el error, Next respondería HTTP 500.
const estado = vi.hoisted(() => ({ valor: { tipo: "error" } as { tipo: string } }));

vi.mock("@/lib/auth/sesion", () => ({
  obtenerContextoAdmin: async () => estado.valor,
  exigirAdmin: async () => {
    if (estado.valor.tipo === "error") throw new Error("ErrorVerificacionAcceso");
    return { permisos: new Set<string>() };
  },
}));
vi.mock("@/components/admin/PanelAdmin", () => ({
  PanelAdmin: ({ children }: { children: unknown }) => createElement("div", { "data-panel": "ok" }, children as never),
}));

import LayoutPanel from "@/app/admin/(panel)/layout";

describe("armazón del panel sin configuración", () => {
  beforeEach(() => {
    estado.valor = { tipo: "error" };
  });

  it("con error de verificación muestra el mensaje amigable en vez de lanzar", async () => {
    const elemento = await LayoutPanel({ children: createElement("p", null, "contenido de la página") });
    const html = renderToStaticMarkup(elemento);
    expect(html).toContain("No pudimos cargar el panel");
    expect(html).toContain("No pudimos verificar tu acceso en este momento");
    expect(html).not.toContain("contenido de la página");
    expect(html).not.toContain("NEXT_PUBLIC_");
  });

  it("con acceso verificado sigue mostrando el panel con su contenido", async () => {
    estado.valor = { tipo: "ok" };
    const html = renderToStaticMarkup(await LayoutPanel({ children: createElement("p", null, "contenido de la página") }));
    expect(html).toContain('data-panel="ok"');
    expect(html).toContain("contenido de la página");
  });
});
