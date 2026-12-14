"use client";
import { useActionState } from "react";
import { guardarLegal } from "@/app/admin/(panel)/configuracion/actions";
import type { Calendario, Identidad, EmisorComercial } from "@/types/legales";
import { fechaArgentina } from "@/utils/dias-habiles";

export function ConfiguracionLegal({
  datos,
  cal,
  editar,
}: {
  datos: Identidad & EmisorComercial;
  cal: Calendario;
  editar: boolean;
}) {
  const [msg, action, pending] = useActionState(guardarLegal, "");
  const year = Number(fechaArgentina(new Date().toISOString()).slice(0, 4));
  const version = <input type="hidden" name="version" value={cal.version} />;
  const campos = {
    business_name: "Razón social",
    tax_id: "CUIT",
    address: "Domicilio legal",
    commercial_address: "Domicilio comercial",
    gross_income_registration: "Ingresos brutos",
    activity_start: "Inicio de actividades (DD/MM/AAAA)",
    area: "Área responsable",
    fiscal_url: "Enlace Data Fiscal 960/D (opcional)",
  };
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 [&_input]:max-w-full [&_input]:rounded [&_input]:border [&_input]:p-2 [&_button]:min-h-11 [&_button]:font-semibold [&_button]:underline">
      <h2 className="text-xl font-bold">Identificación y cumplimiento legal</h2>
      <p>
        Términos y privacidad son borradores para revisión jurídica. Reemplazá los ejemplos antes de
        publicar. Los datos del emisor quedan guardados al emitir. Las facturas anteriores sin copia usan los datos comerciales vigentes. El contacto y los horarios se toman de la configuración comercial.
      </p>
      <fieldset disabled={!editar || pending} className="min-w-0 space-y-4">
        <form action={action} className="grid gap-3 md:grid-cols-2">
          {version}
          {Object.entries(campos).map(([name, label]) => (
            <label className="grid gap-1" key={name}>
              {label}
              <input
                required={name !== "fiscal_url"}
                name={name}
                maxLength={
                  name === "commercial_address"
                    ? 200
                    : name === "gross_income_registration"
                      ? 80
                      : name === "activity_start"
                        ? 10
                        : undefined
                }
                pattern={
                  name === "activity_start"
                    ? String.raw`(?:\(ejemplo\)|[0-9]{2}/[0-9]{2}/[0-9]{4})`
                    : undefined
                }
                defaultValue={
                  name === "activity_start"
                    ? (datos.activity_start?.split("-").reverse().join("/") ?? "(ejemplo)")
                    : (datos[name as keyof typeof datos] ?? "")
                }
              />
            </label>
          ))}
          <button name="op" value="identity">
            Guardar identificación
          </button>
        </form>
        <h3 className="font-bold">Feriados y días no hábiles</h3>
        <p>
          Para corregir una fecha, guardala de nuevo. Si cambia el día, eliminá el anterior y cargá
          el nuevo. Cada edición requiere volver a cotejar el año.
        </p>
        <form action={action} className="flex flex-wrap items-end gap-3">
          {version}
          <label>
            Fecha <input type="date" required name="day" />
          </label>
          <label>
            Motivo <input required name="reason" maxLength={120} />
          </label>
          <label>
            Fuente <input required name="source" maxLength={300} />
          </label>
          <button name="op" value="save">
            Guardar día
          </button>
        </form>
        {Array.from(new Set([year, year + 1, ...cal.days.map((d) => Number(d.day.slice(0, 4)))]))
          .sort()
          .map((y) => (
            <details key={y}>
              <summary className="cursor-pointer font-semibold">
                {y} · {cal.reviews[y] ? "Cotejado" : "Cobertura sin verificar"}
              </summary>
              {cal.days
                .filter((d) => d.day.startsWith(String(y)))
                .map((d) => (
                  <form
                    action={action}
                    key={d.day}
                    className="flex flex-wrap items-center justify-between gap-2 border-b py-2"
                  >
                    {version}
                    <input type="hidden" name="day" value={d.day} />
                    <span className="break-all">
                      {d.day} · {d.reason} · {d.source}
                    </span>
                    <button name="op" value="remove">
                      Eliminar {d.day}
                    </button>
                  </form>
                ))}
              {cal.reviews[y] && (
                <p className="break-all">
                  {cal.reviews[y].source} · {fechaArgentina(cal.reviews[y].at)}
                </p>
              )}
              <form action={action} className="flex flex-wrap gap-3 py-3">
                {version}
                <input type="hidden" name="year" value={y} />
                <label>
                  URL oficial del calendario{" "}
                  <input
                    required
                    type="url"
                    name="source"
                    placeholder="https://www.argentina.gob.ar/feriados"
                  />
                </label>
                <button name="op" value="review">
                  Confirmar cotejo anual de {y}
                </button>
              </form>
            </details>
          ))}
      </fieldset>
      <p role="status">{msg}</p>
    </section>
  );
}
