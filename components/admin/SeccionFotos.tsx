"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import {
  confirmarFotoSubidaAction,
  descartarFotoSubidaAction,
  solicitarSubidaFotoAction,
} from "@/app/admin/(panel)/productos/actions";
import { CLASE_ACCION } from "@/components/admin/estilos-acciones";
import { CampoFormulario } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { BYTES_MAXIMOS_FOTO, LARGOS_CATALOGO, MAXIMO_FOTOS, TIPOS_FOTO_PERMITIDOS } from "@/lib/content/catalogo-admin";
import { createClient } from "@/lib/supabase/client";
import { validarMetadatosFoto } from "@/lib/validations/catalogo-admin";
import { BUCKET_IMAGENES_PRODUCTO, urlImagenProducto } from "@/utils/storage";

export type FotoFormulario = {
  path: string;
  alt: string;
  /** Subida en esta sesión y todavía sin guardar: si se quita o se cancela, se descarta en el servidor. */
  nueva: boolean;
};

type Props = {
  fotos: FotoFormulario[];
  onFotos: (fotos: FotoFormulario[]) => void;
  /** Identifica esta sesión de edición para el tope de reservas pendientes. */
  sesion: string;
  productoId?: string;
  error?: string;
  soloLectura?: boolean;
};

/** Mensaje de un resultado de Server Action que no es "ok" (cualquier variante con `mensaje` o con `errores`). */
function mensajeDe(resultado: { tipo: string; mensaje?: string; errores?: Record<string, string> }): string {
  if (resultado.mensaje) return resultado.mensaje;
  if (resultado.errores) return Object.values(resultado.errores)[0] ?? MENSAJE_ERROR_GENERICO;
  return MENSAJE_ERROR_GENERICO;
}

/**
 * Hasta 5 fotos por producto. Cada una se valida antes (tipo y peso), se sube directo al almacenamiento con una URL firmada
 * que emite el servidor (el archivo no pasa por el servidor de la aplicación) y el servidor confirma su contenido real antes
 * de que se pueda guardar. Se pueden ordenar, describir (texto alternativo) y quitar.
 */
export function SeccionFotos({ fotos, onFotos, sesion, productoId, error, soloLectura = false }: Props) {
  const [subiendo, setSubiendo] = useState(0);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  const entrada = useRef<HTMLInputElement>(null);

  async function subir(archivo: File): Promise<void> {
    const previa = validarMetadatosFoto({ tipo: archivo.type, tamano: archivo.size }, fotosRef.current.length);
    if (!previa.ok) {
      setMensaje(`${archivo.name}: ${previa.mensaje}`);
      return;
    }
    const reserva = await solicitarSubidaFotoAction({
      tipo: archivo.type,
      tamano: archivo.size,
      cantidadActual: fotosRef.current.length,
      sesion,
      productoId: productoId ?? null,
    });
    if (reserva.tipo !== "ok" || !("path" in reserva)) {
      setMensaje(`${archivo.name}: ${mensajeDe(reserva)}`);
      return;
    }

    const supabase = createClient();
    const { error: errorSubida } = await supabase.storage
      .from(BUCKET_IMAGENES_PRODUCTO)
      .uploadToSignedUrl(reserva.path, reserva.token, archivo, { contentType: archivo.type });
    if (errorSubida) {
      await descartarFotoSubidaAction(reserva.path);
      setMensaje(`${archivo.name}: No pudimos subir la foto. Intentá nuevamente.`);
      return;
    }

    const confirmacion = await confirmarFotoSubidaAction(reserva.path);
    if (confirmacion.tipo !== "ok") {
      setMensaje(`${archivo.name}: ${mensajeDe(confirmacion)}`);
      return;
    }
    onFotos([...fotosRef.current, { path: reserva.path, alt: "", nueva: true }]);
    fotosRef.current = [...fotosRef.current, { path: reserva.path, alt: "", nueva: true }];
  }

  async function alElegir(evento: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    if (archivos.length === 0) return;
    setMensaje(null);
    setSubiendo((cantidad) => cantidad + archivos.length);
    for (const archivo of archivos) {
      try {
        await subir(archivo);
      } catch {
        setMensaje(`${archivo.name}: ${MENSAJE_ERROR_GENERICO}`);
      } finally {
        setSubiendo((cantidad) => cantidad - 1);
      }
    }
  }

  function cambiarAlt(indice: number, alt: string) {
    onFotos(fotos.map((foto, posicion) => (posicion === indice ? { ...foto, alt } : foto)));
  }

  function mover(indice: number, desplazamiento: -1 | 1) {
    const destino = indice + desplazamiento;
    if (destino < 0 || destino >= fotos.length) return;
    const copia = [...fotos];
    const [movida] = copia.splice(indice, 1);
    copia.splice(destino, 0, movida);
    onFotos(copia);
  }

  async function quitar(indice: number) {
    const foto = fotos[indice];
    onFotos(fotos.filter((_, posicion) => posicion !== indice));
    if (foto.nueva) {
      try {
        await descartarFotoSubidaAction(foto.path);
      } catch {
        // La limpieza del servidor la retira más tarde: no se le muestra un error a quien ya quitó la foto.
      }
    }
  }

  const llena = fotos.length + subiendo >= MAXIMO_FOTOS;

  return (
    <div className="flex flex-col gap-4">
      {fotos.length === 0 ? <p className="text-muted-foreground">Todavía no hay fotos. Sin foto, la tienda muestra una imagen genérica.</p> : null}

      {fotos.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Fotos del producto">
          {fotos.map((foto, indice) => {
            const url = urlImagenProducto(foto.path);
            return (
              <li key={foto.path} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3" data-testid="foto-producto">
                {url ? (
                  <div className="relative aspect-square w-full overflow-hidden rounded-md bg-secondary">
                    <Image src={url} alt={foto.alt || `Foto ${indice + 1}`} fill sizes="(min-width: 640px) 50vw, 100vw" unoptimized className="object-cover" />
                  </div>
                ) : null}
                <p className="text-sm font-semibold">
                  Foto {indice + 1}
                  {indice === 0 ? " (principal)" : ""}
                </p>
                {soloLectura ? (
                  foto.alt ? <p className="text-sm text-muted-foreground">{foto.alt}</p> : null
                ) : (
                  <>
                    <CampoFormulario
                      id={`foto-alt-${indice}`}
                      etiqueta={`Texto alternativo de la foto ${indice + 1}`}
                      ayuda="Describe la foto para quien no la puede ver."
                      opcional
                      valor={foto.alt}
                      onCambiar={(alt) => cambiarAlt(indice, alt)}
                      maxLength={LARGOS_CATALOGO.textoAlternativo + 40}
                      autoComplete="off"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={indice === 0} onClick={() => mover(indice, -1)} aria-label={`Subir la foto ${indice + 1}`} className={CLASE_ACCION}>
                        Subir
                      </button>
                      <button
                        type="button"
                        disabled={indice === fotos.length - 1}
                        onClick={() => mover(indice, 1)}
                        aria-label={`Bajar la foto ${indice + 1}`}
                        className={CLASE_ACCION}
                      >
                        Bajar
                      </button>
                      <button type="button" onClick={() => void quitar(indice)} aria-label={`Quitar la foto ${indice + 1}`} className={CLASE_ACCION}>
                        Quitar
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {soloLectura ? null : (
        <div className="flex flex-col gap-2">
          <input
            ref={entrada}
            id="fotos-archivos"
            type="file"
            multiple
            accept={TIPOS_FOTO_PERMITIDOS.join(",")}
            onChange={(evento) => void alElegir(evento)}
            disabled={llena}
            className="sr-only"
            aria-label="Elegir fotos del producto"
            data-testid="entrada-fotos"
          />
          <button type="button" disabled={llena} onClick={() => entrada.current?.click()} className={`${CLASE_ACCION} self-start`}>
            {subiendo > 0 ? "Subiendo…" : "Agregar fotos"}
          </button>
          <p className="text-sm text-muted-foreground">
            Hasta {MAXIMO_FOTOS} fotos JPG, PNG o WebP de {Math.round(BYTES_MAXIMOS_FOTO / (1024 * 1024))} MB como máximo.
          </p>
        </div>
      )}

      {mensaje ? (
        <p role="alert" className="text-sm font-semibold text-accent-foreground" data-testid="mensaje-fotos">
          {mensaje}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-accent-foreground">
          {error}
        </p>
      ) : null}
      <p className="sr-only" role="status">
        {subiendo > 0 ? "Subiendo fotos" : ""}
      </p>
    </div>
  );
}
