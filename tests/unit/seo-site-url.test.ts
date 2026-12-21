import { describe, expect, it } from "vitest";
import { validarSiteUrl } from "@/lib/site-url";
import { siteUrlSeo, urlAbsolutaSeo } from "@/lib/seo/site-url";

describe("SITE_URL compartida y SEO", () => {
  it("valida protocolo, credenciales, query y fragmento conservando subrutas para correo", () => {
    expect(validarSiteUrl("https://tienda.example/subruta")?.pathname).toBe("/subruta");
    expect(validarSiteUrl("http://localhost:3000/")?.hostname).toBe("localhost");
    for (const valor of ["", "no-url", "http://tienda.example", "https://u:p@tienda.example", "https://tienda.example/?q=a", "https://tienda.example/#x"]) {
      expect(validarSiteUrl(valor || undefined)).toBeNull();
    }
  });

  it("SEO requiere origen y normaliza slash final", () => {
    expect(siteUrlSeo({ vercelEnv: "production", siteUrl: "https://tienda.example/" })?.origin).toBe("https://tienda.example");
    expect(siteUrlSeo({ vercelEnv: "production", siteUrl: "https://tienda.example/subruta" })).toBeNull();
    expect(urlAbsolutaSeo({ vercelEnv: "production", siteUrl: "https://uno.example" }, "/tienda")).toBe("https://uno.example/tienda");
    expect(urlAbsolutaSeo({ vercelEnv: "production", siteUrl: "https://dos.example" }, "/tienda")).toBe("https://dos.example/tienda");
  });
});
