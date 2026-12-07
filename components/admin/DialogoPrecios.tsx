"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { cambiarPreciosAction } from "@/app/admin/(panel)/productos/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { validarPrecios } from "@/lib/validations/catalogo-admin";

type Props = {
  productoId: string;
  nombre: string;
  precio: number;
  oferta: number | null;
  abierto: boolean;
  onCerrar: () => void;
  /** Se llama con el mensaje de éxito cuando se guardaron los precios. */
  onGuardado: (mensaje: string) => void;
};

function comoTexto(valor: number | null): string {
  return valor === null ? "" : String(valor).replace(".", ",");
}

/** Precio y oferta de un producto desde la lista (`<dialog>` nativo). Si el precio vigente queda bajo el costo, pide confirmar. */
export function DialogoPrecios({ productoId, nombre, precio, oferta, abierto, onCerrar, onGuardado }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  // La lista dibuja cada fila dos veces (tarjeta y tabla): los ids no pueden depender solo del producto.
  const instancia = useId();
  const [enviando, iniciarEnvio] = useTransition();
  const [textoPrecio, setTextoPrecio] = useState(comoTexto(precio));
  const [textoOferta, setTextoOferta] = useState(comoTexto(oferta));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [perdida, setPerdida] = useState<string | null>(null);

  useEffect(() => {
    const elemento = dialogo.current;
    if (!elemento) return;
    if (abierto && !elemento.open) {
      setTextoPrecio(comoTexto(precio));
      setTextoOferta(comoTexto(oferta));
      setErrores({});
      setError(null);
      setPerdida(null);
      elemento.showModal();
    }
    if (!abierto && elemento.open) elemento.close();
  }, [abierto, precio, oferta]);

  function guardar(confirmarPerdida: boolean) {
    if (enviando) return;
    setError(null);
    const entrada = { precio: textoPrecio, oferta: textoOferta, confirmarPerdida };
    const previa = validarPrecios(entrada);
    if (!previa.ok) {
      setErrores(previa.errores);
      setPerdida(null);
      document.getElementById(`dialogo-precio-${instancia}`)?.focus();
      return;
    }
    setErrores({});
    iniciarEnvio(async () => {
      try {
        const resultado = await cambiarPreciosAction(productoId, entrada);
        if (resultado.tipo === "ok") {
          setPerdida(null);
          onGuardado(resultado.mensaje ?? "Precios guardados.");
          onCerrar();
        } else if (resultado.tipo === "confirmar") {
          setPerdida(resultado.mensaje);
        } else if (resultado.tipo === "campos") {
          setPerdida(null);
          setErrores(resultado.errores);
        } else if (resultado.tipo === "redirigir") {
          window.location.assign(resultado.destino);
        } else {
          setPerdida(null);
          setError(resultado.mensaje);
        }
      } catch {
        setError(MENSAJE_ERROR_GENERICO);
      }
    });
  }

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={`dialogo-titulo-${instancia}`}
      onClose={onCerrar}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-border bg-card p-5 text-foreground backdrop:bg-foreground/40"
    >
      <form
        method="dialog"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          guardar(false);
        }}
        className="flex flex-col gap-4"
      >
        <h2 id={`dialogo-titulo-${instancia}`} className="font-heading text-xl font-bold">
          Cambiar precio de {nombre}
        </h2>
        {error ? <AvisoAdmin tipo="error">{error}</AvisoAdmin> : null}
        <CampoFormulario
          id={`dialogo-precio-${instancia}`}
          etiqueta="Precio de venta"
          valor={textoPrecio}
          onCambiar={setTextoPrecio}
          error={errores.precio}
          autoComplete="off"
        />
        <CampoFormulario
          id={`dialogo-oferta-${instancia}`}
          etiqueta="Precio de oferta"
          ayuda="Dejalo vacío si no tiene oferta. Tiene que ser menor al precio."
          opcional
          valor={textoOferta}
          onCambiar={setTextoOferta}
          error={errores.oferta}
          autoComplete="off"
        />
        {perdida ? (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-accent-foreground bg-accent p-4 font-semibold text-accent-foreground" data-testid="aviso-perdida">
            <p>{perdida}</p>
            <button type="button" disabled={enviando} onClick={() => guardar(true)} className={`${CLASE_ACCION_PRIMARIA} self-start`}>
              Guardar igualmente
            </button>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={enviando} className={CLASE_ACCION_PRIMARIA}>
            {enviando ? "Guardando…" : "Guardar precios"}
          </button>
          <button type="button" onClick={onCerrar} className={CLASE_ACCION}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}
