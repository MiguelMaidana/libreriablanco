const HOSTS_MAPS = new Set([
  "google.com",
  "www.google.com",
  "maps.google.com",
  "google.com.ar",
  "www.google.com.ar",
]);

function direccionValida(direccion: string | null | undefined): string | null {
  if (typeof direccion !== "string") return null;
  const limpia = direccion.trim();
  return limpia ? limpia : null;
}

/** Comprueba la lista cerrada de destinos de Maps sin normalizar la entrada. */
export function esUrlMapsValida(valor: string | null | undefined): valor is string {
  if (typeof valor !== "string" || !valor || valor.length > 500 || /[\u0000-\u0020\u007f]/.test(valor)) return false;
  // Un segmento de punto cambia la ruta validada al resolver la URL; la RPC y el CHECK también lo rechazan.
  if (/\/(\.|%2e){1,2}([/?#]|$)/i.test(valor)) return false;
  if (!/^https:\/\//.test(valor)) return false;

  const autoridad = valor.slice("https://".length).split(/[/?#]/, 1)[0];
  if (!autoridad || autoridad.includes("@") || autoridad.includes(":")) return false;

  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hostname !== autoridad) return false;
  if (url.hostname === "maps.app.goo.gl") return /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
  return HOSTS_MAPS.has(url.hostname) && /^\/maps\//.test(url.pathname);
}

/** Normaliza solo los espacios externos, el esquema y el host del enlace manual. */
export function normalizarUrlMaps(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const limpia = valor.trim();
  const partes = /^(https):\/\/([^/?#]+)(.*)$/i.exec(limpia);
  if (!partes) return limpia || null;
  return `${partes[1].toLowerCase()}://${partes[2].toLowerCase()}${partes[3]}`;
}

export function urlIndicacionesMaps(direccion: string | null | undefined): string | null {
  const destino = direccionValida(direccion);
  return destino ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}` : null;
}

export function urlMapaEmbebido(direccion: string | null | undefined): string | null {
  const destino = direccionValida(direccion);
  return destino ? `https://www.google.com/maps?q=${encodeURIComponent(destino)}&output=embed` : null;
}

/** Revalida el enlace persistido al renderizar y cae a indicaciones por dirección. */
export function urlComoLlegarMaps(direccion: string | null | undefined, urlManual: string | null | undefined): string | null {
  const derivada = urlIndicacionesMaps(direccion);
  if (!derivada) return null;
  return esUrlMapsValida(urlManual) ? urlManual : derivada;
}
