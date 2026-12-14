import { validarEmail } from "./campos";

export function esId(valor: unknown): valor is string {
  return typeof valor === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(valor);
}
export function fiscalValido(s: string) {
  return /^https:\/\/qr\.(?:afip|arca)\.gob\.ar\/\?[A-Za-z0-9_=+%&/-]{1,980}$/.test(s);
}
export function diaValido(s: string) {
  if (!/^20\d\d-\d\d-\d\d$/.test(s)) return false;
  const fecha = new Date(s + "T00:00:00Z");
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === s;
}
function campo(f: FormData, key: string) {
  const value = f.get(key);
  return typeof value === "string" ? value.trim() : "";
}
export function validarQueja(f: FormData) {
  const full_name = campo(f, "full_name"),
    document = campo(f, "document"),
    phone = campo(f, "phone");
  const message = f.get("message"),
    email = validarEmail(campo(f, "email"));
  if (
    f.get("website") ||
    !email.ok ||
    !/^.{2,150}$/u.test(full_name) ||
    !/^[\p{L}\d .-]{3,30}$/u.test(document) ||
    !/^[\d ()+-]{6,40}$/.test(phone) ||
    phone.replace(/\D/g, "").length < 6 ||
    typeof message !== "string" ||
    !message.trim() ||
    message.length > 5000 ||
    message.includes("\0")
  )
    return null;
  return { full_name, document, phone, message, email: email.valor };
}
export function cambioLegal(f: FormData) {
  const op = campo(f, "op"),
    source = campo(f, "source"),
    day = campo(f, "day");
  if (op === "identity") {
    const business_name = campo(f, "business_name"),
      tax_id = campo(f, "tax_id").replace(/-/g, "");
    const address = campo(f, "address"),
      area = campo(f, "area"),
      fiscal_url = campo(f, "fiscal_url");
    if (
      !business_name ||
      business_name.length > 160 ||
      !address ||
      address.length > 200 ||
      !area ||
      area.length > 120 ||
      !/^(?:\d{11}|\(ejemplo\))$/.test(tax_id) ||
      (fiscal_url && !fiscalValido(fiscal_url))
    )
      return null;
    return { op, business_name, tax_id, address, area, fiscal_url };
  }
  if (op === "remove" && diaValido(day)) return { op, day };
  if (!source || source.length > 300) return null;
  const year = campo(f, "year"),
    reason = campo(f, "reason");
  if (
    op === "review" &&
    /^20\d\d$/.test(year) &&
    /^https:\/\/(?:www\.)?(?:argentina|boletinoficial)\.gob\.ar\/\S+$/.test(source)
  )
    return { op, year, source };
  if (op === "save" && diaValido(day) && reason && reason.length <= 120)
    return { op, day, reason, source };
  return null;
}
