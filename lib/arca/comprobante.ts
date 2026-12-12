import type {
  AlicuotaIvaArca,
  CondicionFiscalArca,
  ConsultaWsfeArca,
  DetalleFiscalArca,
  EmisorArca,
  ItemPedidoArca,
  PedidoFacturacionArca,
  TipoComprobanteArca,
} from "@/types/arca";

const ALICUOTAS_VALIDAS: readonly AlicuotaIvaArca[] = [21, 10.5, 0];

const CONDICION_IVA_RECEPTOR_ID: Record<CondicionFiscalArca, number> = {
  RESPONSABLE_INSCRIPTO: 1,
  EXENTO: 4,
  CONSUMIDOR_FINAL: 5,
  MONOTRIBUTISTA: 6,
};

// Mapeo ARCA, manual WSFEv1 RG 4291, págs. 200–202. Contrastable con el catálogo oficial de homologación.
export function condicionIvaReceptorId(condicion: CondicionFiscalArca | null | undefined): number {
  const id = CONDICION_IVA_RECEPTOR_ID[condicion ?? "CONSUMIDOR_FINAL"];
  if (!Number.isSafeInteger(id)) throw new Error("arca_condicion_iva_receptor_no_mapeada");
  return id;
}

export function redondearCentavos(valor: number): number {
  return Math.round(valor + Number.EPSILON);
}

export function seleccionarTipoComprobante(
  emisor: EmisorArca,
  condicionReceptor: CondicionFiscalArca,
): TipoComprobanteArca {
  if (emisor.condicion === "MONOTRIBUTISTA") return "C";
  return condicionReceptor === "RESPONSABLE_INSCRIPTO" || condicionReceptor === "MONOTRIBUTISTA" ? "A" : "B";
}

function alicuotaElegida(item: ItemPedidoArca, ajustes: ReadonlyMap<string, AlicuotaIvaArca>): AlicuotaIvaArca {
  const alicuota = ajustes.get(item.id) ?? item.alicuotaSnapshot;
  if (alicuota === null || alicuota === undefined) throw new Error(`Falta la alícuota fiscal del ítem ${item.id}`);
  if (!ALICUOTAS_VALIDAS.includes(alicuota)) throw new Error(`La alícuota fiscal del ítem ${item.id} no es válida`);
  return alicuota;
}

export function armarDetalleFiscal(
  items: readonly ItemPedidoArca[],
  ajustes: ReadonlyMap<string, AlicuotaIvaArca>,
): DetalleFiscalArca[] {
  return items.map((item) => {
    const alicuotaAplicada = alicuotaElegida(item, ajustes);
    const exento = alicuotaAplicada === 0;
    const netoCentavos = exento ? 0 : redondearCentavos(item.subtotalCentavos / (1 + alicuotaAplicada / 100));
    const ivaCentavos = exento ? 0 : item.subtotalCentavos - netoCentavos;
    return {
      orderItemId: item.id,
      descripcion: item.nombre,
      cantidad: item.cantidad,
      alicuotaOriginal: item.alicuotaSnapshot as AlicuotaIvaArca,
      alicuotaAplicada,
      subtotalCentavos: item.subtotalCentavos,
      netoCentavos,
      ivaCentavos,
      exentoCentavos: exento ? item.subtotalCentavos : 0,
    };
  });
}

export function validarPedidoFacturable(pedido: PedidoFacturacionArca): void {
  if (!pedido.pagoConfirmado) throw new Error("El pedido todavía no tiene el pago confirmado");
  if (!pedido.items.length) throw new Error("El pedido no tiene ítems para facturar");
  if (pedido.items.some((item) => item.alicuotaSnapshot === null)) {
    throw new Error("Hay ítems sin alícuota fiscal guardada y no se puede emitir la factura");
  }
  const totalItems = pedido.items.reduce((total, item) => total + item.subtotalCentavos, 0);
  if (totalItems !== pedido.totalCentavos) throw new Error("El total de los ítems no coincide con el total cobrado");
}

export function construirTotalesWsfe(detalles: readonly DetalleFiscalArca[], tipo: TipoComprobanteArca) {
  const porAlicuota = new Map<AlicuotaIvaArca, { base: number; iva: number }>();
  if (tipo !== "C") {
    for (const detalle of detalles) {
      if (detalle.alicuotaAplicada === 0) continue;
      const actual = porAlicuota.get(detalle.alicuotaAplicada) ?? { base: 0, iva: 0 };
      actual.base += detalle.netoCentavos;
      actual.iva += detalle.ivaCentavos;
      porAlicuota.set(detalle.alicuotaAplicada, actual);
    }
  }
  return {
    netoCentavos: detalles.reduce((suma, item) => suma + item.netoCentavos, 0),
    ivaCentavos: detalles.reduce((suma, item) => suma + item.ivaCentavos, 0),
    exentoCentavos: detalles.reduce((suma, item) => suma + item.exentoCentavos, 0),
    totalCentavos: detalles.reduce((suma, item) => suma + item.subtotalCentavos, 0),
    iva: [...porAlicuota.entries()].map(([alicuota, valores]) => ({
      id: alicuota === 21 ? 5 : 4,
      baseCentavos: valores.base,
      importeCentavos: valores.iva,
    })),
  };
}

export function adaptarDetalleSegunTipo(
  detalles: readonly DetalleFiscalArca[],
  tipo: TipoComprobanteArca,
): DetalleFiscalArca[] {
  if (tipo !== "C") return [...detalles];
  return detalles.map((detalle) => ({
    ...detalle,
    netoCentavos: detalle.subtotalCentavos,
    ivaCentavos: 0,
    exentoCentavos: 0,
  }));
}

export function coincideComprobanteConsultado(
  payload: Record<string, unknown>,
  consulta: NonNullable<ConsultaWsfeArca["comprobante"]>,
): boolean {
  const tipo = payload.voucherType === "A" ? 1 : payload.voucherType === "B" ? 6 : payload.voucherType === "C" ? 11 : null;
  const items = Array.isArray(payload.items) ? payload.items : [];
  const ivaEsperado = new Map<number, { baseCentavos: number; importeCentavos: number }>();
  if (tipo !== 11) {
    for (const item of items) {
      if (!item || typeof item !== "object") return false;
      const fila = item as Record<string, unknown>;
      const alicuota = Number(fila.applied_vat_rate);
      if (alicuota === 0) continue;
      const id = alicuota === 21 ? 5 : alicuota === 10.5 ? 4 : null;
      if (id === null) return false;
      const actual = ivaEsperado.get(id) ?? { baseCentavos: 0, importeCentavos: 0 };
      actual.baseCentavos += Math.round(Number(fila.taxable_base) * 100);
      actual.importeCentavos += Math.round(Number(fila.vat_amount) * 100);
      ivaEsperado.set(id, actual);
    }
  }
  const ivaConsultado = [...consulta.ivaPorAlicuota].sort((a, b) => a.id - b.id);
  const ivaCalculado = [...ivaEsperado.entries()].sort(([a], [b]) => a - b).map(([id, valores]) => ({ id, ...valores }));
  return tipo === consulta.tipo
    && payload.voucherNumber === consulta.numero
    && payload.pointOfSale === consulta.puntoVenta
    && payload.documentType === consulta.documentoTipo
    && payload.documentNumber === consulta.documentoNumero
    && payload.date === consulta.fecha
    && payload.totalCentavos === consulta.totalCentavos
    && payload.netoCentavos === consulta.netoCentavos
    && payload.exentoCentavos === consulta.exentoCentavos
    && payload.ivaCentavos === consulta.ivaCentavos
    && JSON.stringify(ivaConsultado) === JSON.stringify(ivaCalculado);
}
