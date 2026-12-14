# Feature: Correcciones de la revisión de código (correcciones-revision)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-14  
Última actualización: 2026-12-14

Estado de implementación (revisión 2026-12-14): Integrada en `rehacer` por `cbe38b9`, con corrección de consulta de contracargos y QA en `8e2a983`. Los hallazgos incluidos de la revisión se implementaron; C-04 era falso positivo, C-08 corresponde al pase productivo y C-11 se resolvió en Factura A. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

El alcance aprobado que sigue conserva el contexto de su relevamiento; las referencias a «hoy» describen ese momento.

## Resumen

Corregir los problemas encontrados por la revisión de código (`/code-review`, nivel high) y la revisión de seguridad
(`/security-review`) sobre la rama `rehacer` completa (`bd308ad`), antes de planificar el pase a producción. Detalle de
la revisión: `libreriablanco-docs/revisiones/2026-12-14-code-review-rehacer-bd308ad.md`.

## Problema

La revisión encontró fallas que afectan dinero, datos personales y operación diaria, que no aparecieron en los QA por
feature porque surgen de la combinación entre features (mails + Mercado Pago, cancelaciones + intentos abiertos, etc.).

## Objetivo

Que cada hallazgo confirmado quede reproducido con un test que falle antes de la corrección y pase después, sin
regresiones, con QA cruzado y registro en `docs/registro-cambios.md`.

## Hallazgos incluidos

Numeración de la revisión (C-xx). Verificación previa de Claude entre paréntesis.

- **C-01 Mail al cliente de pedido con Mercado Pago pide transferir** (confirmado). `lib/notificaciones-mail/plantillas.ts`
  incluye "Datos para transferir" y "Enviá el comprobante" para cualquier medio. Riesgo de doble pago. Con Mercado Pago el
  mail debe decir que el pago lo procesa Mercado Pago, sin datos bancarios.
- **C-02 Pedido de Mercado Pago abandonado no se puede cancelar** (probable). `conciliarPedidoParaCancelacion` no vence
  intentos sin pago y lanza `mp_conciliacion_pendiente`.
- **C-03 Email bloqueado para siempre tras cancelar un pedido pagado y devolver a mano** (confirmado).
  `mp_pagos_abiertos_por_email` sigue devolviendo el pedido cancelado con intento `approved` aunque la devolución esté
  hecha. Ver P-01.
- **C-05 Seguridad: con el email de otra persona se obtiene el enlace de su pedido** (probable). El checkout devuelve
  número de pedido y token público del pago en curso de ese email. Ver P-02.
- **C-06 Una falla puntual de Mercado Pago (/users/me) deja 5 minutos sin pagos** (probable). Se cachea el resultado
  fallido; los pagos aprobados se registran como `live_payment`.
- **C-07 Intento nuevo sin pago queda abierto tras aprobarse el anterior** (probable). Bloquea compras del email hasta 30
  minutos (resto del ajuste `mp-pago-tras-rechazo`).
- **C-09 Contracargos nunca registrados** (probable; contrastar con la documentación oficial de la API de Mercado Pago).
  El webhook responde 503 en bucle.
- **C-10 Pedido por transferencia cancelado o ya pagado sigue mostrando CBU y "Total a transferir"** (probable).
- **C-12 Métricas del panel sin paginar** (probable): con más de 1000 pedidos los números quedan mal y hace N consultas.
- **C-13 Índice de facturas sin paginar** (probable): falla con cientos de facturas.
- **C-14 Webhook sin control de antigüedad de la firma** (menor, seguridad).
- **C-15 Alta de usuario crea la cuenta antes de verificar el permiso** (menor, seguridad).
- **S-xx Hallazgos de `/security-review`**: se agregan cuando el IA Maker entregue el resultado, antes de firmar el plan.

## Fuera de alcance

- C-04 (factura sobre pedido cancelado): falso positivo, ya protegido en `20261211120000_admin_pedidos.sql`.
- C-08 (ARCA fijo en homologación) y `mercadoPagoDisponible()` solo con credenciales de prueba: plan de producción.
- C-11 (Factura A aceptada con DNI): lo resuelve la feature `factura-a-control-fiscal`.
- Cambios visuales del panel (ajuste `fix/devoluciones-ui`).

## Criterios de aceptación (borrador)

- Cada hallazgo incluido tiene un test (unitario, pgTAP o E2E) que falla en `bd308ad` y pasa con la corrección; los
  "probables" que no se reproduzcan se documentan como descartados con la evidencia.
- Sin regresiones: typecheck, Vitest, pgTAP, E2E completo y build en verde.
- Migraciones nuevas posteriores a `20261215150000`, aplicadas en staging solo con OK del IA Maker.
- QA cruzado con otra cuenta; fila en `docs/registro-cambios.md`.

## Preguntas pendientes

- **P-01 (C-03) Pedido cancelado con pago:** ¿bloquea nuevas compras del mismo email?
  - A (recomendada): no bloquear nunca por pedidos cancelados; el pago queda como incidencia en el panel para resolver.
  - B: bloquear solo mientras la devolución esté pendiente; al cerrarla (Mercado Pago o manual) se libera.
- **P-02 (C-05) Aviso de pago en curso en el checkout:**
  - A (recomendada): mensaje genérico sin número ni enlace ("Hay un pago en curso para este email; revisá el mail de
    confirmación o escribinos por WhatsApp").
  - B: además, reenviar el enlace del pedido al email (requiere mail de cliente activo).
- **P-03 Alcance de escalabilidad (C-12, C-13):**
  - A (recomendada): incluirlos ahora (paginación y cálculo en lote; sin cambio visible).
  - B: dejarlos para después de producción.

## Decisiones aprobadas

Aprobadas por el IA Maker el 2026-12-14:

- **P-01 A:** no se bloquean nuevas compras por pedidos cancelados; el pago queda como incidencia en el panel.
- **P-02 A:** aviso genérico en el checkout, sin número de pedido ni enlace.
- **P-03 A:** C-12 y C-13 se incluyen en esta feature.
