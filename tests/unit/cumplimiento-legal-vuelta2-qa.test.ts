import { createHash, randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { presentar } from "@/app/(store)/libro-de-quejas/actions";
import { registrarQueja, LimitePresentaciones } from "@/services/legales";
import { obtenerFacturaPrivada } from "@/services/admin-facturas-datos";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), permiso: vi.fn(), after: vi.fn(), headers: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: mocks.admin }));
vi.mock("@/lib/auth/sesion", () => ({ exigirPermiso: mocks.permiso }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("@/services/constancias", () => ({ despachar: vi.fn() }));

beforeEach(() => mocks.permiso.mockResolvedValue({ perfil: { id: "actor-qa" }, permisos: new Set(["INVOICES:VIEW"]) }));
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

function formulario() {
  const f = new FormData();
  for (const [key, value] of Object.entries({
    full_name: "Persona ficticia QA", document: "00000000", phone: "1100000000",
    email: "vuelta2@example.com", message: "Presentación QA", submission_id: randomUUID(),
  })) f.set(key, value);
  return f;
}

function ingreso(error: { message: string; code?: string } | null, duplicado = false) {
  const upsert = vi.fn(() => ({
    select: () => ({ maybeSingle: async () => ({ data: error || duplicado ? null : { id: randomUUID() }, error }) }),
  }));
  mocks.admin.mockReturnValue({ from: () => ({ upsert }) });
  return upsert;
}

it("H-01: el límite SQL se propaga sin programar una constancia", async () => {
  ingreso({ message: "legal_intake_limit", code: "P0001" });
  await expect(registrarQueja(formulario())).rejects.toBeInstanceOf(LimitePresentaciones);
  expect(mocks.after).not.toHaveBeenCalled();
  vi.stubEnv("VERCEL", "");
  expect(await presentar(formulario())).toBe("limite");
  expect(mocks.after).not.toHaveBeenCalled();
});

it("H-01: un error de base diferente no se presenta como un límite ni como éxito", async () => {
  ingreso({ message: "error-ficticio", code: "P0001" });
  expect(await registrarQueja(formulario())).toBe(false);
  expect(mocks.after).not.toHaveBeenCalled();
});

it("H-01: una deduplicación sin fila nueva es exitosa y no reenvía", async () => {
  ingreso(null, true);
  expect(await registrarQueja(formulario())).toBe(true);
  expect(mocks.after).not.toHaveBeenCalled();
});

it.each([
  ["", "192.0.2.1", null],
  ["1", "no-es-ip", null],
  ["1", "192.0.2.1", createHash("sha256").update("192.0.2.1").digest("hex")],
] as const)("H-01: origen servidor VERCEL=%s IP=%s", async (vercel, ip, esperado) => {
  vi.stubEnv("VERCEL", vercel);
  mocks.headers.mockResolvedValue(new Headers({ "x-real-ip": ip }));
  const upsert = ingreso(null);
  const f = formulario();
  f.set("origin_hash", "a".repeat(64));
  expect(await presentar(f)).toBe(true);
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ origin_hash: esperado }), expect.anything());
  expect(mocks.after).toHaveBeenCalledTimes(1);
});

const copia = {
  business_name: "Emisor al reservar QA", commercial_address: "Domicilio original QA",
  gross_income_registration: "IIBB-QA", activity_start: "1995-04-01",
  issuerCuit: "20123456789", issuerCondition: "RESPONSABLE_INSCRIPTO",
};
function baseFiscal(snapshot: unknown) {
  mocks.admin.mockReturnValue({
    rpc: async () => ({ data: {
      invoice: {
        id: "factura-qa", order_id: "pedido-qa", status: "authorized", voucher_type: 6,
        point_of_sale: 1, voucher_number: 1, total: 121, cae: "12345678901234", cae_expires_on: "2026-12-31",
        issuer_snapshot: snapshot,
        payload: { documentType: 80, documentNumber: "30712345678", condition: "EXENTO" },
      },
      items: [],
    } }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { order_number: "LB-QA", order_items: [] } }) }) }) }),
  });
}

it("H-04: el mapper real devuelve la copia fiscal persistida (sin mockear obtenerFacturaPrivada)", async () => {
  baseFiscal(copia);
  const ficha = await obtenerFacturaPrivada("pedido-qa");
  expect(ficha?.emisor).toEqual(copia);
  expect(ficha?.receptor.condicion).toBe("EXENTO");
});

it("H-04: un comprobante histórico sin copia devuelve null para el fallback aprobado", async () => {
  baseFiscal(null);
  expect((await obtenerFacturaPrivada("pedido-qa"))?.emisor).toBeNull();
});

it("H-04: una copia incompleta no se sustituye silenciosamente por la configuración actual", async () => {
  baseFiscal({ business_name: "Copia incompleta QA" });
  await expect(obtenerFacturaPrivada("pedido-qa")).rejects.toThrow("Copia fiscal incompleta");
});

it("el mapper fiscal sigue exigiendo permiso antes de acceder a la base", async () => {
  mocks.permiso.mockResolvedValue(null);
  expect(await obtenerFacturaPrivada("pedido-qa")).toBeNull();
  expect(mocks.admin).not.toHaveBeenCalled();
});
