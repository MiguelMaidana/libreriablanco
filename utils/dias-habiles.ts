import type { Calendario } from "@/types/legales";

export function fechaArgentina(iso: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(
    new Date(iso),
  );
}

// Usamos medianoche UTC únicamente para avanzar sobre el calendario civil argentino.
export function vencimiento(iso: string, calendario: Calendario) {
  const dias = new Set(calendario.days.map((d) => d.day));
  const cursor = new Date(fechaArgentina(iso) + "T00:00:00Z");
  let restantes = 15;
  let provisional = !calendario.reviews[cursor.getUTCFullYear()];
  while (restantes > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    provisional ||= !calendario.reviews[cursor.getUTCFullYear()];
    if (
      cursor.getUTCDay() !== 0 &&
      cursor.getUTCDay() !== 6 &&
      !dias.has(cursor.toISOString().slice(0, 10))
    )
      restantes--;
  }
  return { fecha: cursor.toISOString().slice(0, 10), provisional };
}
