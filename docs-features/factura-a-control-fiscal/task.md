# Feature: Factura A y control fiscal (factura-a-control-fiscal)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-12  
Última actualización: 2026-12-14

Estado de implementación (revisión 2026-12-14): Integrada en `rehacer` (`ecba11f`), incluida revisión por doble comprobante (`12ed895`); hotfix de numeración (`cf8ea83`) y ajustes legales de comprobantes integrados hasta `eeaeb4e`. Homologación y producción requieren validación por ambiente. Esta cabecera no registra firmas ni nuevas aprobaciones.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

La tienda solo pregunta si el cliente necesita **factura A** (empresa o monotributista con CUIT). El consumidor final no
elige nada: si se le emite factura B o ticket fiscal en caja lo decide quien cobra. Cada pedido tiene un **estado fiscal**
y el panel muestra un resumen por período de lo facturado (A, B, caja) y lo no facturado.

## Problema

- El checkout muestra "¿Necesitás factura?" con DNI/CUIT, condición fiscal opcional (incluye Consumidor final y Exento) y
  razón social (`components/store/SeccionFactura.tsx`). El cliente consumidor final no necesita completar nada: confunde
  y genera datos que no se usan.
- El panel (Facturas) lista facturas ARCA y "pedidos pendientes de facturación", pero no distingue un pedido que todavía no
  se facturó de uno resuelto fuera del sistema (ticket fiscal o factura hecha en la caja) o que no se factura.
- No hay un resumen de cuánto se facturó de cada tipo y cuánto quedó sin facturar.

## Objetivo

Checkout más simple para el consumidor final, datos fiscales completos cuando se pide factura A, y control de la
situación fiscal de cada pedido.

## Estado actual verificado

- `customers`: `document_type` (DNI/CUIT), `document_number`, `tax_condition` (CONSUMIDOR_FINAL, MONOTRIBUTISTA,
  RESPONSABLE_INSCRIPTO, EXENTO), razón social; los pedidos guardan una copia de los datos fiscales.
- Tipo estimado: A para RESPONSABLE_INSCRIPTO y MONOTRIBUTISTA; B para el resto (`lib/arca/pedidos-pendientes.ts`,
  `lib/arca/comprobante.ts`). Emisión ARCA verificada en homologación (feature `arca-ticket-acceso`).
- WSFE exige `CondicionIVAReceptorId` desde el 1/12/2026 (ya implementado).

## Requerimientos funcionales (propuestos)

- RF-01: En el checkout, la sección pasa a ser "¿Necesitás factura A?". Si se marca: CUIT (11 dígitos, dígito verificador),
  razón social y condición (Responsable inscripto o Monotributista), obligatorios.
- RF-02: Si no se marca, el pedido no pide datos fiscales y se trata como consumidor final.
- RF-03: Cada pedido tiene un estado fiscal: Pendiente · Factura A emitida · Factura B emitida · Comprobante en caja
  (con número opcional) · No se factura (con motivo opcional). Las facturas ARCA actualizan el estado solas.
- RF-04: Desde el pedido y desde Facturas, quien tenga permiso registra "Comprobante en caja" o "No se factura".
- RF-05: Resumen por período (mes por defecto): cantidad e importe por estado fiscal; lista filtrable de pedidos por
  estado fiscal.
- RF-06: Pedidos anteriores conservan sus datos; su estado fiscal se calcula (factura ARCA autorizada → A/B; el resto
  Pendiente).

## Criterios de aceptación (borrador)

- [ ] CA-01: Un consumidor final confirma la compra sin ver ni completar datos fiscales.
- [ ] CA-02: Pedir factura A exige CUIT válido, razón social y condición; un CUIT inválido muestra el error en el campo.
- [ ] CA-03: Emitir una factura ARCA cambia el estado fiscal del pedido a A o B.
- [ ] CA-04: Registrar "Comprobante en caja" o "No se factura" queda en el historial con usuario y fecha.
- [ ] CA-05: El resumen del mes muestra cantidades e importes por estado fiscal y coincide con la lista filtrada.
- [ ] CA-06: Solo usuarios con el permiso definido en P-03 registran estados manuales.
- [ ] CA-07: Pedidos y facturas existentes siguen viéndose y emitiéndose como hoy.

## Fuera de alcance

- Integración con el controlador o la impresora fiscal de la caja.
- Notas de crédito.
- Reportes contables o exportación a sistemas del contador (salvo P-05).

## Preguntas pendientes

- P-01: **Exento.** ¿Se ofrece en "factura A"? (A un exento se le emite factura B, con sus datos.) A) no se ofrece; el
  exento que necesite comprobante lo pide por WhatsApp (recomendado); B) opción "Exento (factura B con mis datos)".
- P-02: **Consumidor final que pide factura B con sus datos** (DNI y nombre, p. ej. para reintegros): A) no se ofrece en la
  tienda; quien cobra la hace si la piden (recomendado); B) opción adicional en el checkout.
- P-03: **Permiso para registrar estados manuales:** A) Facturación (`INVOICES:CREATE`) (recomendado); B) Pedidos
  (`ORDERS:EDIT`).
- P-04: **Estado "No se factura":** ¿lo dejamos disponible? A) sí, con motivo opcional (recomendado, para que el control
  sea completo); B) no: todo pedido queda Pendiente hasta tener comprobante.
- P-05: **Exportar el resumen** (Excel/CSV para el contador): A) más adelante; B) en esta feature.

## Decisiones aprobadas

- (2026-12-12) Respuestas del IA Maker (todas las recomendadas): P-01 A exento no se ofrece en la tienda (WhatsApp);
  P-02 A factura B con DNI no se ofrece en la tienda; P-03 A estados manuales con `INVOICES:CREATE`; P-04 A existe
  "No se factura" con motivo opcional; P-05 A exportación más adelante.

- (2026-12-12) El checkout pregunta solo por factura A; la factura o ticket del consumidor final lo decide quien cobra.
  Se lleva la cuenta de lo facturado por tipo y de lo no facturado (pedido del responsable).
- (2026-12-12) No se agrega "pagar al retirar": el pago es anticipado (transferencia o Mercado Pago).
- (2026-12-12) Envíos con Mercado Envíos quedan para una feature posterior; hoy se consultan por WhatsApp.
