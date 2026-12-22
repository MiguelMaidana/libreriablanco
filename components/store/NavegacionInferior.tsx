"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconoCarrito, IconoTienda, IconoWhatsApp } from "@/components/shared/Iconos";
import { useCarrito } from "@/lib/carrito/useCarrito";
import type { ConfiguracionTienda } from "@/types/catalogo";
import { armarUrlWhatsApp, mensajeConsultaGeneral } from "@/utils/whatsapp";
import { ContenidoMas } from "./ContenidoMas";

type Item = "inicio" | "tienda" | "carrito" | "mas";

function itemActivo(pathname: string): Item {
  if (pathname === "/") return "inicio";
  if (pathname === "/tienda" || pathname.startsWith("/producto/")) return "tienda";
  if (["/carrito", "/checkout", "/compra-exitosa"].includes(pathname)) return "carrito";
  return "mas";
}

function IconoInicio() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[26px]" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></svg>;
}

function IconoMenu() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[26px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
}

const TIPOS_SIN_TECLADO = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

function esCampoDeTexto(elemento: Element | null): elemento is HTMLElement {
  if (!(elemento instanceof HTMLElement) || elemento.inputMode === "none") return false;
  if (elemento instanceof HTMLTextAreaElement) return !elemento.readOnly;
  if (elemento instanceof HTMLInputElement) return !elemento.readOnly && !TIPOS_SIN_TECLADO.has(elemento.type);
  return elemento.isContentEditable;
}

/** Si el campo en edición quedó debajo de la barra de acción (iOS lo ubica justo sobre el teclado), lo sube. */
function mantenerCampoVisible(fondoVisible: number) {
  const campo = document.activeElement;
  if (!esCampoDeTexto(campo)) return;
  const barra = document.querySelector<HTMLElement>("[data-mobile-action]");
  // La barra es `position: fixed`: `offsetParent` siempre es null; se mide por sus cajas (vacías si está oculta).
  const limite = barra && barra.getClientRects().length > 0 ? barra.getBoundingClientRect().top : fondoVisible;
  const exceso = campo.getBoundingClientRect().bottom + 12 - limite;
  if (exceso > 0) window.scrollBy({ top: exceso });
}

export function NavegacionInferior({ config }: { config: ConfiguracionTienda | null }) {
  const pathname = usePathname();
  const carrito = useCarrito();
  const [abierto, setAbierto] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);
  const whatsapp = armarUrlWhatsApp(config?.whatsapp_number ?? null, mensajeConsultaGeneral(config?.whatsapp_general_template));
  const activo = itemActivo(pathname);

  useEffect(() => {
    if (!abierto) return;
    panel.current?.focus();
    function cerrarConEscape(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        setAbierto(false);
        disparador.current?.focus();
      } else if (evento.key === "Tab") {
        const elementos = panel.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), [tabindex="0"]');
        if (!elementos?.length) return;
        const primero = elementos[0];
        const ultimo = elementos[elementos.length - 1];
        if (evento.shiftKey && (document.activeElement === primero || document.activeElement === panel.current)) {
          evento.preventDefault();
          ultimo.focus();
        } else if (!evento.shiftKey && document.activeElement === ultimo) {
          evento.preventDefault();
          primero.focus();
        }
      }
    }
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, [abierto]);

  // Teclado virtual (CA-06): mientras está abierto se oculta esta barra de accesos y la barra de acción
  // (total + botón) queda pegada al borde inferior de lo visible. Se posiciona con `top` medido desde
  // `visualViewport` (offsetTop + height) porque en iOS `innerHeight` no refleja el teclado ni la barra de Safari,
  // y desplazar con `bottom` dejaba las barras flotando por encima del campo en edición.
  useEffect(() => {
    const viewport = window.visualViewport;
    const tactil = window.matchMedia("(pointer: coarse)");
    const cuadros = new Set<number>();
    const enCuadroSiguiente = (tarea: () => void) => {
      const id = requestAnimationFrame(() => {
        cuadros.delete(id);
        tarea();
      });
      cuadros.add(id);
    };
    const cancelarCuadros = () => {
      cuadros.forEach((id) => cancelAnimationFrame(id));
      cuadros.clear();
    };
    const actualizar = () => {
      const cuerpo = document.body;
      const fondoVisible = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const tecladoMedido = viewport ? window.innerHeight - viewport.height > 100 : false;
      const editando = esCampoDeTexto(document.activeElement) && tactil.matches;
      if (window.innerWidth < 768 && (tecladoMedido || editando)) {
        cuerpo.dataset.teclado = "abierto";
        cuerpo.style.setProperty("--fondo-visible", `${fondoVisible}px`);
        cancelarCuadros();
        enCuadroSiguiente(() => mantenerCampoVisible(fondoVisible));
      } else {
        cancelarCuadros();
        delete cuerpo.dataset.teclado;
        cuerpo.style.removeProperty("--fondo-visible");
      }
    };
    // Al pasar de un campo a otro, el foco queda un instante en <body>: se mide en el cuadro siguiente.
    const alCambiarFoco = () => enCuadroSiguiente(actualizar);
    actualizar();
    viewport?.addEventListener("resize", actualizar);
    viewport?.addEventListener("scroll", actualizar);
    window.addEventListener("resize", actualizar);
    document.addEventListener("focusin", alCambiarFoco);
    document.addEventListener("focusout", alCambiarFoco);
    return () => {
      cancelarCuadros();
      viewport?.removeEventListener("resize", actualizar);
      viewport?.removeEventListener("scroll", actualizar);
      window.removeEventListener("resize", actualizar);
      document.removeEventListener("focusin", alCambiarFoco);
      document.removeEventListener("focusout", alCambiarFoco);
      delete document.body.dataset.teclado;
      document.body.style.removeProperty("--fondo-visible");
    };
  }, []);

  function cerrar() {
    setAbierto(false);
  }

  const accesos = [
    { id: "inicio" as const, texto: "Inicio", href: "/", icono: <IconoInicio /> },
    { id: "tienda" as const, texto: "Tienda", href: "/tienda", icono: <IconoTienda className="size-[26px]" /> },
    { id: "carrito" as const, texto: "Carrito", href: "/carrito", icono: <IconoCarrito className="size-[26px]" /> },
  ];

  return (
    <>
      {abierto ? (
        <div className="fixed inset-0 z-[70] flex items-end bg-foreground/30 md:hidden" onMouseDown={(evento) => { if (evento.target === evento.currentTarget) cerrar(); }}>
          <div id="panel-mas" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="titulo-panel-mas" className="w-full rounded-t-2xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-card-hover">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="titulo-panel-mas" className="font-heading text-lg font-bold">Más</h2>
              <button type="button" onClick={() => { cerrar(); disparador.current?.focus(); }} aria-label="Cerrar" className="flex size-11 items-center justify-center rounded-md border border-border">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <ContenidoMas config={config} onNavigate={cerrar} />
          </div>
        </div>
      ) : null}
      <nav aria-label="Navegación principal mobile" data-testid="navegacion-inferior" className="navegacion-inferior fixed inset-x-0 bottom-0 z-[60] flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-card-hover md:hidden">
        <ul className="mx-auto flex min-h-16 w-full max-w-xl items-stretch">
          {accesos.map(({ id, texto, href, icono }) => (
            <li key={id} className="min-w-0 flex-1">
              <Link href={href} aria-label={texto} aria-current={activo === id ? "page" : undefined} onClick={cerrar} className={`relative flex min-h-16 min-w-0 w-full items-center justify-center ${activo === id ? "text-primary" : "text-muted-foreground"}`}>
                {icono}
                {id === "carrito" && carrito.cargado && carrito.unidades > 0 ? <span data-testid="contador-nav" className="absolute right-1/4 top-1 min-w-5 rounded-full bg-primary px-1 text-center text-[11px] leading-5 text-primary-foreground" aria-label={`${carrito.unidades} unidades en el carrito`}>{carrito.unidades}</span> : null}
                {activo === id ? <span data-testid="indicador-nav-activo" aria-hidden="true" className="absolute bottom-1 h-1 w-6 rounded-full bg-primary" /> : null}
              </Link>
            </li>
          ))}
          {whatsapp ? <li className="min-w-0 flex-1"><a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="flex min-h-16 min-w-0 w-full items-center justify-center text-muted-foreground"><IconoWhatsApp className="size-[26px]" /></a></li> : null}
          <li className="min-w-0 flex-1"><button ref={disparador} type="button" aria-label="Más" aria-expanded={abierto} aria-controls="panel-mas" aria-current={activo === "mas" ? "page" : undefined} onClick={() => setAbierto((valor) => !valor)} className={`relative flex min-h-16 min-w-0 w-full items-center justify-center ${activo === "mas" ? "text-primary" : "text-muted-foreground"}`}><IconoMenu />{activo === "mas" ? <span data-testid="indicador-nav-activo" aria-hidden="true" className="absolute bottom-1 h-1 w-6 rounded-full bg-primary" /> : null}</button></li>
        </ul>
      </nav>
    </>
  );
}
