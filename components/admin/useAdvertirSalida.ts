"use client";

import { useEffect } from "react";
import { MENSAJE_SALIDA_SIN_GUARDAR } from "@/lib/content/catalogo-admin";

/**
 * RF-10: con cambios sin guardar, advierte al cerrar o recargar la pestaña (`beforeunload`) y al seguir un enlace interno
 * (el navegador no avisa en la navegación del lado del cliente, así que se intercepta el clic y se pregunta).
 */
export function useAdvertirSalida(hayCambios: boolean, mensaje: string = MENSAJE_SALIDA_SIN_GUARDAR): void {
  useEffect(() => {
    if (!hayCambios) return undefined;

    const alCerrar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = "";
    };

    const alHacerClic = (evento: MouseEvent) => {
      if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
      if (!(evento.target instanceof Element)) return;
      const enlace = evento.target.closest("a[href]");
      if (!(enlace instanceof HTMLAnchorElement)) return;
      if (enlace.target && enlace.target !== "_self") return;
      if (enlace.hasAttribute("download")) return;
      const destino = new URL(enlace.href, window.location.href);
      if (destino.origin !== window.location.origin) return;
      if (destino.pathname === window.location.pathname && destino.search === window.location.search) return;
      if (!window.confirm(mensaje)) {
        evento.preventDefault();
        evento.stopPropagation();
      }
    };

    window.addEventListener("beforeunload", alCerrar);
    document.addEventListener("click", alHacerClic, true);
    return () => {
      window.removeEventListener("beforeunload", alCerrar);
      document.removeEventListener("click", alHacerClic, true);
    };
  }, [hayCambios, mensaje]);
}
