import { beforeEach, expect, it, vi } from "vitest";
import { cambioFiscal, filtroFiscal } from "@/lib/validations/control-fiscal";
import { cambiarFiscalAction } from "@/app/admin/(panel)/facturas/[pedidoId]/actions";
import { detalleFiscal, resumenFiscal } from "@/services/control-fiscal";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), sesion: vi.fn(), permiso: vi.fn(), refrescar: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.refrescar }));
vi.mock("@/services/arca-facturacion", () => ({}));
vi.mock("@/lib/auth/sesion", () => ({ exigirAdminAccion: mocks.sesion, exigirPermiso: mocks.permiso }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc: mocks.rpc }) }));
const pedido = "11111111-1111-4111-8111-111111111111";
const cambio = { pedido, destino: "counter", version: 0, nota: "  001 " };
const contexto = { perfil: { id: "actor" }, permisos: new Set(["INVOICES:CREATE"]) };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.sesion.mockResolvedValue({ tipo: "contexto", contexto });
  mocks.permiso.mockResolvedValue(contexto);
});

it("CA-05 usa el mes de Buenos Aires incluso antes de medianoche local", () => {
  expect(filtroFiscal({}, new Date("2028-03-01T02:59:59Z"))).toEqual({
    desde: "2028-02-01", hasta: "2028-02-29", estadoFiscal: "", paginaFiscal: 1,
  });
  expect(filtroFiscal({}, new Date("2028-03-01T03:00:00Z"))?.desde).toBe("2028-03-01");
  for (const f of [{desde:"2026-02-30"}, {desde:"2026-03-02",hasta:"2026-03-01"}, {paginaFiscal:"0"},
    {estadoFiscal:"C"}, {estadoFiscal:"constructor"}, {hasta:["2026-03-01"]}]) expect(filtroFiscal(f)).toBeNull();
});

it("CA-04 valida versión, destino y campos opcionales", () => {
  expect(cambioFiscal(cambio)?.nota).toBe("001");
  expect(cambioFiscal({...cambio,nota:" "} )?.nota).toBeNull();
  for (const entrada of [{pedido:"x"}, {version:-1}, {version:0.1}, {destino:"A"}, {destino:"pending"},
    {nota:"x".repeat(65)}, {destino:"unbilled",nota:"x".repeat(251)}, {nota:"a\nb"}]) {
    expect(cambioFiscal({...cambio,...entrada})).toBeNull();
  }
  expect(cambioFiscal({...cambio,nota:"x".repeat(64)})).not.toBeNull();
  expect(cambioFiscal({...cambio,destino:"unbilled",nota:"x".repeat(250)})).not.toBeNull();
});

it("CA-06 bloquea sin sesión, con solo lectura o edición comercial", async () => {
  mocks.sesion.mockResolvedValueOnce({tipo:"resultado"});
  await cambiarFiscalAction(cambio);
  for (const permiso of ["INVOICES:VIEW","ORDERS:EDIT"]) {
    mocks.sesion.mockResolvedValueOnce({tipo:"contexto",contexto:{permisos:new Set([permiso])}});
    expect(await cambiarFiscalAction(cambio)).toContain("permiso");
  }
  mocks.permiso.mockResolvedValue(null);
  expect(await detalleFiscal(pedido)).toBeNull();
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("CA-04/06 usa actor de sesión y refresca aun ante conflicto", async () => {
  mocks.rpc.mockResolvedValueOnce({data:1}).mockResolvedValueOnce({error:{message:"fiscal_conflict"}});
  expect(await cambiarFiscalAction({...cambio,actor:"falso"})).toContain("actualizado");
  expect(mocks.rpc).toHaveBeenCalledWith("fiscal_change",{
    p_actor:"actor",p_order:pedido,p_state:"counter",p_version:0,p_note:"001",
  });
  expect(await cambiarFiscalAction(cambio)).toContain("cambió");
  expect(mocks.refrescar).toHaveBeenCalledTimes(6);
});

it("CA-05/07 no presenta datos parciales ni filtra mensajes técnicos", async () => {
  const filtro = filtroFiscal({})!;
  mocks.rpc.mockResolvedValueOnce({data:{items:[],totals:{},total:0,page:1}})
    .mockResolvedValueOnce({error:{message:"unsupported_voucher"}}).mockResolvedValueOnce({error:{message:"interno"}});
  expect(await resumenFiscal(filtro)).toBeNull();
  expect(await resumenFiscal(filtro)).toContain("A/B");
  expect(await detalleFiscal(pedido)).toBeNull();
});

it("H-01 conserva el CAE habilitando la revisión en la RPC de autorización", async () => {
  const { actualizarIntentoEnBase } = await import("@/services/arca-datos");
  mocks.rpc.mockResolvedValue({ error: null });
  const resultado = { cae: "12345678901234", cae_expires_on: "2031-03-10" };
  await actualizarIntentoEnBase("actor", "intento", "authorized", resultado);
  expect(mocks.rpc).toHaveBeenCalledWith("arca_actualizar_intento", {
    p_actor: "actor", p_attempt: "intento", p_status: "authorized", p_result: resultado, p_registrar_revision: true,
  });
});

it("H-01 exige nota y permiso para resolver, sin aceptar el tipo de factura desde el cliente", async () => {
  const resolver = { ...cambio, destino: "resolve", nota: " Revisado en caja " };
  for (const nota of ["", "  ", "x".repeat(251)]) expect(cambioFiscal({ ...resolver, nota })).toBeNull();
  expect(cambioFiscal({ ...resolver, destino: "review" })).toBeNull();
  mocks.sesion.mockResolvedValueOnce({ tipo: "contexto", contexto: { permisos: new Set(["INVOICES:VIEW"]) } });
  expect(await cambiarFiscalAction(resolver)).toContain("permiso");
  expect(mocks.rpc).not.toHaveBeenCalled();
  mocks.rpc.mockResolvedValueOnce({ data: 2 });
  await cambiarFiscalAction(resolver);
  expect(mocks.rpc).toHaveBeenCalledWith("fiscal_change", {
    p_actor: "actor", p_order: pedido, p_version: 0, p_state: "resolve", p_note: "Revisado en caja",
  });
});

it("H-01 expone el conflicto y el historial al lector sin habilitarle cambios", async () => {
  mocks.permiso.mockResolvedValueOnce({ ...contexto, permisos: new Set(["INVOICES:VIEW"]) });
  mocks.rpc.mockResolvedValueOnce({ data: { state: "review", editable: true, version: 2, events: [
    { previous: "unbilled", state: "review", actorId: pedido, actor: "Prueba", date: "2031-03-01", note: null },
  ] } });
  expect(await detalleFiscal(pedido)).toMatchObject({ estado: "review", editable: false, eventos: [{ anterior: "unbilled" }] });
  expect(filtroFiscal({ estadoFiscal: "review" })?.estadoFiscal).toBe("review");
});
