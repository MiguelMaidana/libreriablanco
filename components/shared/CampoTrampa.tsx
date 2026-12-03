import { CAMPO_TRAMPA } from "@/lib/validations/campos";

type Props = {
  valor: string;
  onCambiar: (valor: string) => void;
};

/**
 * Campo trampa (honeypot) contra envíos automáticos. Un comprador real nunca lo ve ni lo completa: contenedor
 * `aria-hidden` e `inert` (sin foco ni lectura por lectores de pantalla), fuera de pantalla con clases de Tailwind
 * (no `display: none`, que algunos bots ignoran), sin etiqueta visible, con un nombre que ningún navegador ni gestor
 * de contraseñas asocia a un dato personal y con el autocompletado desactivado.
 */
export function CampoTrampa({ valor, onCambiar }: Props) {
  return (
    <div aria-hidden="true" inert className="pointer-events-none absolute -left-[9999px] top-0 h-px w-px overflow-hidden">
      <input
        type="text"
        name={CAMPO_TRAMPA}
        tabIndex={-1}
        autoComplete="off"
        data-lpignore="true"
        data-1p-ignore="true"
        value={valor}
        onChange={(evento) => onCambiar(evento.target.value)}
      />
    </div>
  );
}
