"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { crearProductoAction, descartarFotoSubidaAction, editarProductoAction } from "@/app/admin/(panel)/productos/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CamposPrecio } from "@/components/admin/CamposPrecio";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { SeccionFotos, type FotoFormulario } from "@/components/admin/SeccionFotos";
import { SeccionVariantes } from "@/components/admin/SeccionVariantes";
import { useAdvertirSalida } from "@/components/admin/useAdvertirSalida";
import { CampoFormulario, CampoSelect } from "@/components/shared/CampoFormulario";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import {
  ALICUOTA_POR_DEFECTO,
  ALICUOTAS_IVA,
  LARGOS_CATALOGO,
  MENSAJE_SALIDA_SIN_GUARDAR,
} from "@/lib/content/catalogo-admin";
import { validarProducto } from "@/lib/validations/catalogo-admin";
import type { OpcionCategoria, ProductoAdmin, VarianteAdmin } from "@/types/catalogo-admin";

type Props = {
  modo: "crear" | "editar";
  producto?: ProductoAdmin;
  categorias: OpcionCategoria[];
  /** Qué puede hacer quien edita (la base lo vuelve a verificar). */
  permisos: {
    /** Puede guardar cambios (Productos -> Crear en el alta, Productos -> Editar en la edición). */
    guardar: boolean;
    /** Precio y oferta editables (Precios -> Crear en el alta, Precios -> Editar en la edición). */
    editarPrecios: boolean;
    /** Costo, ganancia y margen visibles (Precios -> Ver). */
    verCostos: boolean;
    subirFotos: boolean;
  };
};

type Estado = {
  nombre: string;
  categoriaId: string;
  descripcion: string;
  marca: string;
  sku: string;
  isbn: string;
  codigoBarras: string;
  autor: string;
  editorial: string;
  precio: string;
  oferta: string;
  costo: string;
  alicuota: string;
  publicado: boolean;
  disponible: boolean;
  destacado: boolean;
  prioridad: string;
  novedad: boolean;
  atributo: string;
  variantes: VarianteAdmin[];
  fotos: FotoFormulario[];
};

function comoTexto(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? "" : String(valor).replace(".", ",");
}

function estadoInicial(producto: ProductoAdmin | undefined, modo: Props["modo"]): Estado {
  return {
    nombre: producto?.nombre ?? "",
    categoriaId: producto?.categoriaId ?? "",
    descripcion: producto?.descripcion ?? "",
    marca: producto?.marca ?? "",
    sku: producto?.sku ?? "",
    isbn: producto?.isbn ?? "",
    codigoBarras: producto?.codigoBarras ?? "",
    autor: producto?.autor ?? "",
    editorial: producto?.editorial ?? "",
    precio: comoTexto(producto?.precio),
    oferta: comoTexto(producto?.oferta),
    costo: comoTexto(producto?.costo),
    alicuota: String(producto?.alicuota ?? ALICUOTA_POR_DEFECTO),
    publicado: producto?.publicado ?? modo === "crear",
    disponible: producto?.disponible ?? true,
    destacado: producto?.destacado ?? false,
    prioridad: producto?.prioridad === null || producto?.prioridad === undefined ? "" : String(producto.prioridad),
    novedad: producto?.novedad ?? false,
    atributo: producto?.atributo ?? "",
    variantes: producto?.variantes ?? [],
    fotos: (producto?.fotos ?? []).map((foto) => ({ path: foto.path, alt: foto.alt, nueva: false })),
  };
}

/** Orden en que se enfoca el primer campo con error. */
const ORDEN_CAMPOS = ["nombre", "categoriaId", "costo", "precio", "oferta", "alicuota", "sku", "isbn", "codigoBarras", "marca", "autor", "editorial", "descripcion", "prioridad", "atributo", "fotos-archivos"];

const ID_DE_ERROR: Record<string, string> = { fotos: "fotos-archivos", variantes: "atributo" };

function Casilla({ id, etiqueta, marcada, onCambiar, ayuda }: { id: string; etiqueta: string; marcada: boolean; onCambiar: (valor: boolean) => void; ayuda?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-base font-semibold">
        <input id={id} name={id} type="checkbox" checked={marcada} onChange={(evento) => onCambiar(evento.target.checked)} className="size-5" aria-describedby={ayuda ? `${id}-ayuda` : undefined} />
        {etiqueta}
      </label>
      {ayuda ? (
        <p id={`${id}-ayuda`} className="pl-8 text-sm text-muted-foreground">
          {ayuda}
        </p>
      ) : null}
    </div>
  );
}

function Seccion({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-card md:p-5">
      <h2 id={`${id}-titulo`} className="font-heading text-lg font-bold">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/**
 * Alta y edición de un producto, por secciones: datos, precio (con costo, ganancia y alícuota de IVA), fotos, variantes y
 * publicación. Avisa al salir con cambios sin guardar (RF-10) y pide confirmar si el precio vigente queda bajo el costo.
 */
export function FormularioProducto({ modo, producto, categorias, permisos }: Props) {
  const router = useRouter();
  const [enviando, iniciarEnvio] = useTransition();
  const inicial = useMemo(() => estadoInicial(producto, modo), [modo, producto]);
  const [estado, setEstado] = useState<Estado>(inicial);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [terminado, setTerminado] = useState(false);
  const sesion = useRef(crypto.randomUUID());

  const soloLectura = !permisos.guardar;
  const hayCambios = !terminado && !soloLectura && JSON.stringify(estado) !== JSON.stringify(inicial);
  useAdvertirSalida(hayCambios);

  function poner<K extends keyof Estado>(clave: K, valor: Estado[K]) {
    setEstado((actual) => ({ ...actual, [clave]: valor }));
  }

  function armarEntrada(confirmarPerdida: boolean): Record<string, unknown> {
    const entrada: Record<string, unknown> = {
      nombre: estado.nombre,
      categoriaId: estado.categoriaId,
      descripcion: estado.descripcion,
      marca: estado.marca,
      sku: estado.sku,
      isbn: estado.isbn,
      codigoBarras: estado.codigoBarras,
      autor: estado.autor,
      editorial: estado.editorial,
      alicuota: estado.alicuota,
      publicado: estado.publicado,
      destacado: estado.destacado,
      prioridad: estado.destacado ? estado.prioridad : "",
      novedad: estado.novedad,
      variantes: estado.variantes.map((variante) => ({ id: variante.id ?? undefined, valor: variante.valor, disponible: variante.disponible })),
      fotos: estado.fotos.map((foto) => ({ path: foto.path, alt: foto.alt })),
      confirmarPerdida,
    };
    if (estado.variantes.length > 0) entrada.atributo = estado.atributo;
    // Con variantes, la disponibilidad es la de cada variante.
    if (estado.variantes.length === 0) entrada.disponible = estado.disponible;

    // Precio, oferta y costo: en la edición solo viajan si cambiaron (la base exige Precios -> Editar para un cambio).
    const crear = modo === "crear";
    if (permisos.editarPrecios) {
      if (crear || estado.precio !== inicial.precio) entrada.precio = estado.precio;
      if (crear || estado.oferta !== inicial.oferta) entrada.oferta = estado.oferta;
      if (permisos.verCostos && (crear ? estado.costo.trim() !== "" : estado.costo !== inicial.costo)) entrada.costo = estado.costo;
    }
    return entrada;
  }

  function enfocarPrimerError(lista: Record<string, string>) {
    const claves = Object.keys(lista).map((clave) => ID_DE_ERROR[clave] ?? clave);
    const primero = ORDEN_CAMPOS.find((id) => claves.includes(id)) ?? claves[0];
    if (primero) document.getElementById(primero)?.focus();
  }

  function enviar(confirmarPerdida: boolean) {
    if (enviando || soloLectura) return;
    setMensaje(null);
    setConfirmacion(null);

    const entrada = armarEntrada(confirmarPerdida);
    const previa = validarProducto(entrada, { modo });
    if (!previa.ok) {
      setErrores(previa.errores);
      enfocarPrimerError(previa.errores);
      return;
    }
    setErrores({});

    iniciarEnvio(async () => {
      try {
        const resultado = modo === "crear" ? await crearProductoAction(entrada) : await editarProductoAction(producto?.id, entrada);
        if (resultado.tipo === "ok") {
          setTerminado(true);
          if (modo === "crear") router.push("/admin/productos?aviso=producto-guardado");
          else {
            router.replace(`/admin/productos/${producto?.id}?aviso=producto-guardado`);
            router.refresh();
          }
        } else if (resultado.tipo === "campos") {
          setErrores(resultado.errores);
          enfocarPrimerError(resultado.errores);
        } else if (resultado.tipo === "confirmar") {
          setConfirmacion(resultado.mensaje);
        } else if (resultado.tipo === "redirigir") {
          window.location.assign(resultado.destino);
        } else {
          setMensaje(resultado.mensaje);
        }
      } catch {
        setMensaje(MENSAJE_ERROR_GENERICO);
      }
    });
  }

  async function cancelar() {
    if (hayCambios && !window.confirm(MENSAJE_SALIDA_SIN_GUARDAR)) return;
    // Las fotos subidas en esta sesión y no guardadas se descartan (archivo y reserva).
    await Promise.allSettled(estado.fotos.filter((foto) => foto.nueva).map((foto) => descartarFotoSubidaAction(foto.path)));
    setTerminado(true);
    router.push("/admin/productos");
  }

  const opcionesCategoria = [
    { valor: "", texto: "Elegí una categoría" },
    ...categorias
      .filter((categoria) => categoria.activa || categoria.id === producto?.categoriaId)
      .map((categoria) => ({ valor: categoria.id, texto: categoria.activa ? categoria.nombre : `${categoria.nombre} (deshabilitada)` })),
  ];
  const hayErrores = Object.keys(errores).length > 0;

  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault();
        enviar(false);
      }}
      noValidate
      className="flex max-w-3xl flex-col gap-5"
      aria-label={modo === "crear" ? "Agregar producto" : "Editar producto"}
    >
      {mensaje ? <AvisoAdmin tipo="error">{mensaje}</AvisoAdmin> : null}
      {hayErrores ? (
        <AvisoAdmin tipo="error">
          {errores.general ?? "Revisá los campos marcados e intentá nuevamente."}
        </AvisoAdmin>
      ) : null}

      <fieldset disabled={soloLectura} className="contents">
        <Seccion id="datos" titulo="Información principal">
          <CampoFormulario id="nombre" etiqueta="Nombre del producto" valor={estado.nombre} onCambiar={(valor) => poner("nombre", valor)} error={errores.nombre} maxLength={LARGOS_CATALOGO.nombre + 40} autoComplete="off" />
          <CampoSelect id="categoriaId" etiqueta="Categoría" valor={estado.categoriaId} onCambiar={(valor) => poner("categoriaId", valor)} error={errores.categoriaId} opciones={opcionesCategoria} />
          <CampoFormulario id="descripcion" etiqueta="Descripción" opcional multilinea valor={estado.descripcion} onCambiar={(valor) => poner("descripcion", valor)} error={errores.descripcion} maxLength={LARGOS_CATALOGO.descripcion + 200} />
        </Seccion>

        <Seccion id="fotos" titulo="Fotos">
          <SeccionFotos
            fotos={estado.fotos}
            onFotos={(fotos) => poner("fotos", fotos)}
            sesion={sesion.current}
            productoId={producto?.id}
            error={errores.fotos}
            soloLectura={soloLectura || !permisos.subirFotos}
          />
        </Seccion>

        <Seccion id="seccion-precio" titulo="Precio">
          <CamposPrecio
            precio={estado.precio}
            oferta={estado.oferta}
            costo={estado.costo}
            onPrecio={(valor) => poner("precio", valor)}
            onOferta={(valor) => poner("oferta", valor)}
            onCosto={(valor) => poner("costo", valor)}
            errores={{ precio: errores.precio, oferta: errores.oferta, costo: errores.costo }}
            editarPrecios={permisos.editarPrecios}
            verCosto={permisos.verCostos}
          />
          <CampoSelect
            id="alicuota"
            etiqueta="Alícuota de IVA"
            ayuda="Solo se guarda el dato: todavía no se factura."
            valor={estado.alicuota}
            onCambiar={(valor) => poner("alicuota", valor)}
            error={errores.alicuota}
            opciones={ALICUOTAS_IVA.map((alicuota) => ({ valor: String(alicuota.valor), texto: alicuota.etiqueta }))}
          />
        </Seccion>

        <Seccion id="variantes" titulo="Variantes">
          <SeccionVariantes
            atributo={estado.atributo}
            variantes={estado.variantes}
            onAtributo={(valor) => poner("atributo", valor)}
            onVariantes={(variantes) => poner("variantes", variantes)}
            errores={{ atributo: errores.atributo, variantes: errores.variantes }}
            soloLectura={soloLectura}
          />
        </Seccion>

        <Seccion id="publicacion" titulo="Tienda online">
          {estado.variantes.length === 0 ? (
            <Casilla id="disponible" etiqueta="Disponible en la tienda" marcada={estado.disponible} onCambiar={(valor) => poner("disponible", valor)} ayuda="Si no está disponible, se muestra pero no se puede comprar." />
          ) : (
            <p className="text-sm text-muted-foreground">Con variantes, la disponibilidad se elige en cada valor.</p>
          )}
          <Casilla id="publicado" etiqueta="Mostrar en la tienda" marcada={estado.publicado} onCambiar={(valor) => poner("publicado", valor)} />
          <Casilla id="destacado" etiqueta="Destacar en la página principal" marcada={estado.destacado} onCambiar={(valor) => poner("destacado", valor)} />
          <Casilla id="novedad" etiqueta="Mostrar como novedad" marcada={estado.novedad} onCambiar={(valor) => poner("novedad", valor)} />
          {estado.destacado ? (
            <CampoFormulario
              id="prioridad"
              etiqueta="Prioridad en destacados"
              ayuda="Número entero: los más bajos aparecen primero."
              opcional
              valor={estado.prioridad}
              onCambiar={(valor) => poner("prioridad", valor)}
              error={errores.prioridad}
              inputMode="numeric"
              autoComplete="off"
            />
          ) : null}
        </Seccion>

      <details
        id="mas-datos"
        className="rounded-lg border border-border bg-card p-4 shadow-card md:p-5"
        open={Boolean(errores.sku || errores.marca || errores.isbn || errores.codigoBarras || errores.autor || errores.editorial) || undefined}
      >
        <summary className="min-h-11 cursor-pointer font-heading text-lg font-bold">Más datos</summary>
        <div className="mt-4 flex flex-col gap-4">
          <CampoFormulario id="sku" etiqueta="SKU" opcional ayuda="Código interno. No puede repetirse." valor={estado.sku} onCambiar={(valor) => poner("sku", valor)} error={errores.sku} maxLength={LARGOS_CATALOGO.sku + 40} autoComplete="off" />
          <CampoFormulario id="marca" etiqueta="Marca" opcional valor={estado.marca} onCambiar={(valor) => poner("marca", valor)} error={errores.marca} maxLength={LARGOS_CATALOGO.marca + 40} autoComplete="off" />
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario id="isbn" etiqueta="ISBN" opcional valor={estado.isbn} onCambiar={(valor) => poner("isbn", valor)} error={errores.isbn} maxLength={40} autoComplete="off" />
            <CampoFormulario id="codigoBarras" etiqueta="Código de barras" opcional valor={estado.codigoBarras} onCambiar={(valor) => poner("codigoBarras", valor)} error={errores.codigoBarras} maxLength={LARGOS_CATALOGO.codigoBarras + 20} autoComplete="off" />
            <CampoFormulario id="autor" etiqueta="Autor" opcional valor={estado.autor} onCambiar={(valor) => poner("autor", valor)} error={errores.autor} maxLength={LARGOS_CATALOGO.autor + 40} autoComplete="off" />
            <CampoFormulario id="editorial" etiqueta="Editorial" opcional valor={estado.editorial} onCambiar={(valor) => poner("editorial", valor)} error={errores.editorial} maxLength={LARGOS_CATALOGO.editorial + 40} autoComplete="off" />
          </div>
        </div>
      </details>
      </fieldset>

      {confirmacion ? (
        <div role="alert" className="flex flex-col gap-3 rounded-lg border border-accent-foreground bg-accent p-4 font-semibold text-accent-foreground" data-testid="aviso-perdida">
          <p>{confirmacion}</p>
          <button type="button" disabled={enviando} onClick={() => enviar(true)} className={`${CLASE_ACCION_PRIMARIA} self-start`}>
            Guardar igualmente
          </button>
        </div>
      ) : null}

      {soloLectura ? (
        <p className="text-muted-foreground">Podés ver este producto, pero no modificarlo.</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={enviando} className={CLASE_ACCION_PRIMARIA}>
            {enviando ? "Guardando…" : "Guardar producto"}
          </button>
          <button type="button" disabled={enviando} onClick={() => void cancelar()} className={CLASE_ACCION}>
            Cancelar
          </button>
        </div>
      )}
    </form>
  );
}
