"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { validarQueja } from "@/lib/validations/legales";
import { presentar } from "@/app/(store)/libro-de-quejas/actions";

export function FormularioQueja() {
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = useRef("");
  const lock = useRef(false);
  if (ok)
    return (
      <p role="status">
        Registramos tu presentación. Revisá tu correo para obtener la copia. Te responderemos por
        ese medio dentro de los 15 días hábiles desde el envío.
      </p>
    );
  return (
    <form
      method="post"
      className="grid gap-4 [&_input]:rounded [&_input]:border [&_input]:p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (lock.current) return;
        const f = new FormData(e.currentTarget);
        if (!validarQueja(f)) {
          setError("Revisá nombre y apellido, documento, teléfono, correo y mensaje.");
          return;
        }
        lock.current = true;
        setBusy(true);
        setError("");
        try {
          id.current ||= crypto.randomUUID();
          f.set("submission_id", id.current);
          const resultado = await presentar(f);
          if (resultado === "limite") setError("Recibimos varias presentaciones en la última hora. Conservá tu texto y volvé a intentar más tarde o contactanos por los canales de la tienda.");
          else if (resultado) setOk(true);
          else setError("No pudimos registrar la presentación. Volvé a intentar.");
        } catch {
          setError("No pudimos confirmar la recepción. Volvé a intentar.");
        } finally {
          lock.current = false;
          setBusy(false);
        }
      }}
    >
      <p>
        Usamos estos datos obligatorios para registrar y responder tu presentación. Leé la{" "}
        <Link className="underline" href="/privacidad">
          Política de privacidad
        </Link>
        .
      </p>
      <label className="grid">
        Nombre y apellido
        <input name="full_name" required autoComplete="name" maxLength={150} />
      </label>
      <label className="grid">
        Número de documento
        <input name="document" required minLength={3} maxLength={30} />
      </label>
      <label className="grid">
        Teléfono
        <input name="phone" required type="tel" autoComplete="tel" maxLength={40} />
      </label>
      <label className="grid">
        Correo electrónico
        <input name="email" required type="email" autoComplete="email" maxLength={254} />
      </label>
      <label className="grid">
        Texto de la presentación
        <textarea
          className="rounded border p-3"
          rows={6}
          name="message"
          required
          maxLength={5000}
        />
      </label>
      <input hidden name="website" autoComplete="off" tabIndex={-1} />
      {error && <p role="alert">{error}</p>}
      <button
        className="rounded bg-primary p-3 font-semibold text-primary-foreground"
        disabled={busy}
      >
        {busy ? "Enviando…" : "Enviar presentación"}
      </button>
    </form>
  );
}
