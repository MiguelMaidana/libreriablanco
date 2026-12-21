import { describe, expect, it } from "vitest";
import { crearRobots } from "@/app/robots";

describe("robots por ambiente y URL", () => {
  it("habilita rastreo solo en producción con URL válida", () => {
    const robots = crearRobots({ vercelEnv: "production", siteUrl: "https://tienda.example" });
    expect(robots.rules).toEqual({ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/carrito", "/checkout", "/compra-exitosa"] });
    expect(robots.sitemap).toBe("https://tienda.example/sitemap.xml");
  });

  it.each(["production", "preview", "development", undefined])("bloquea en %s con URL vacía o inválida", (vercelEnv) => {
    for (const siteUrl of [undefined, "https://tienda.example/ruta", "invalid"]) {
      const robots = crearRobots({ vercelEnv, siteUrl });
      expect(robots.rules).toEqual({ userAgent: "*", disallow: "/" });
      expect(robots.sitemap).toBeUndefined();
    }
  });

  it.each(["preview", "development", undefined])("bloquea todo en %s aunque la URL sea válida", (vercelEnv) => {
    expect(crearRobots({ vercelEnv, siteUrl: "https://tienda.example" })).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});
