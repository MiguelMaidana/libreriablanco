/** Valida SITE_URL para correos y SEO sin filtrar valores en errores. */
export function validarSiteUrl(valor: string | undefined): URL | null {
  if (!valor) return null;
  try {
    const url = new URL(valor);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return null;
    return url;
  } catch {
    return null;
  }
}
