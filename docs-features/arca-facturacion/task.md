# Feature: Facturación electrónica con ARCA

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-05  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-05

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-07 (`97522ff`), con pantallas integradas el 2026-12-08 (`c04dc00`). Homologación B autorizada informada el 2026-12-12 (`9f91a68`); producción pendiente.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Facturación electrónica de los pedidos de Librería Blanco mediante WSAA y WSFEv1 en homologación. La pantalla de emisión y consulta se incorpora durante la integración con `admin-pedidos`.

## Problema

El checkout registra pedidos con datos fiscales opcionales. La spec prevé incorporar facturas como evolución del MVP y preservar los pedidos existentes.

## Objetivo

Permitir que el dueño decida si factura cada pedido con pago confirmado. Cuando el dueño confirma la emisión, autorizar el comprobante en ARCA y conservar el resultado asociado al pedido.

## Actores involucrados

- Dueño de la librería, que decide si factura cada pedido, revisa y puede ajustar las alícuotas por ítem antes de confirmar, y prepara las credenciales de homologación.
- Comprador, cuyos datos fiscales se toman del pedido cuando corresponda.
- ARCA, que autentica el acceso y autoriza o rechaza los comprobantes.
- Administración de pedidos, que integrará la pantalla de emisión y consulta.

## Estado actual verificado

- El worktree consultado está en la rama `feat/arca`.
- Las secciones 27 y 28 de la spec tratan ARCA como evolución del MVP. Exigen verificar la documentación oficial y la situación fiscal de la librería antes de implementar, preservar los pedidos existentes y mostrar facturación en el admin cuando esté implementada.
- `lib/validations/checkout.ts` valida los datos fiscales opcionales y `services/compra-datos.ts` los envía al registro del pedido. La migración `20261203120000_carrito_checkout.sql` define los campos fiscales y guarda instantáneas de nombre, SKU, variante y precio por ítem.
- El estudio de mercado describe la facturación automática al confirmar el pago como propuesta de fase 2. Para esta feature la emisión es siempre opcional y requiere una solicitud explícita del dueño sobre un pedido con pago confirmado.
- El estudio describe C para monotributo, A/B para responsables inscriptos, IVA del 21 % para útiles, libros exentos y autenticación por WSAA para emitir con WSFEv1. Las reglas concretas de emisión requieren verificación oficial, incluida la selección A/B por condición del receptor.

## Conocimiento aportado por el IA Maker

- Este carril se desarrolla en un worktree propio. `admin-catalogo` y `admin-pedidos` avanzan en el worktree principal.
- El responsable confirmó que la librería es responsable inscripto. Esa será la configuración por defecto. El módulo también admitirá un emisor monotributista para emitir C.
- Las pruebas unitarias cubrirán A y B como escenarios principales y C como configuración alternativa, con simuladores o respuestas grabadas de homologación.

## Flujo principal

1. El dueño solicita «Emitir factura» para un pedido existente con pago confirmado. Si el dueño no solicita la emisión, el pedido sigue normalmente sin factura.
2. El dueño revisa las alícuotas que quedaron guardadas en los ítems y puede ajustar cualquiera a 21 %, 10,5 % o exento antes de confirmar.
3. Al confirmar, el módulo toma las alícuotas finales elegidas por el dueño y los datos fiscales del pedido y del emisor. Determina el tipo de comprobante y arma los importes y la numeración conforme a las reglas verificadas.
4. El módulo se autentica mediante WSAA y solicita autorización mediante WSFEv1 en homologación.
5. Si ARCA autoriza, se conserva el tipo, punto de venta, número, CAE y vencimiento del CAE asociados al pedido, junto con la alícuota usada por cada ítem.
6. La operación de consulta recupera el comprobante asociado y su detalle fiscal para el uso posterior desde `admin-pedidos`.

## Requerimientos funcionales

- **RF-01.** Configurar la condición fiscal del emisor y contemplar comprobantes C y A/B. Incorporar los datos fiscales del comprador cuando correspondan.
- **RF-02.** Preparar y numerar el comprobante a partir del pedido y de las alícuotas finales revisadas por el dueño. Solicitar autorización mediante WSAA y WSFEv1 cuando el dueño confirme «Emitir factura».
- **RF-03.** Registrar y consultar el comprobante autorizado asociado a su pedido, con su punto de venta, número, CAE y vencimiento.
- **RF-04.** Consultar en ARCA un comprobante de resultado incierto antes de habilitar un reintento y recuperar los datos autorizados si ya existe.
- **RF-05.** Ofrecer a la futura integración con el admin la revisión y el ajuste de la alícuota por ítem antes de confirmar. Guardar un registro consultable de la alícuota efectivamente usada por ítem, con el valor original y el aplicado si difieren.

## Reglas de negocio

- **RN-01.** El emisor por defecto es responsable inscripto. Corresponde A a otro responsable inscripto y B a consumidor final o exento. También corresponde clase A para receptor monotributista, con la leyenda fiscal aplicable según ARCA. El alcance cubre clase A estándar. Con emisor monotributista configurado corresponde C para las ventas de este alcance.
- **RN-02.** El dueño elige la alícuota del producto en catálogo y puede ajustar el valor de cada ítem al emitir. Las opciones son 21 %, 10,5 % y exento. El módulo calcula el IVA con las alícuotas confirmadas por el dueño. Discrimina el IVA en los importes que correspondan a A/B según el contrato de WSFEv1 y mantiene los importes exentos separados.
- **RN-03.** Una respuesta incierta de ARCA debe reconciliarse antes de reintentar para evitar duplicar la emisión.
- **RN-04.** Facturar es siempre opcional y el dueño decide pedido por pedido. Confirmar el pago habilita la solicitud de emisión. Ningún evento genera una factura automáticamente. Un pedido sin factura está en un estado normal, sin una emisión pendiente ni un error.

## Contratos y datos conocidos

- `orders` conserva `billing_document_type`, `billing_document_number`, `billing_tax_condition` y `billing_business_name`. El tipo de documento admite DNI o CUIT. Las condiciones fiscales admitidas son `CONSUMIDOR_FINAL`, `MONOTRIBUTISTA`, `RESPONSABLE_INSCRIPTO` y `EXENTO`.
- Los pedidos pueden existir con datos fiscales ausentes. Conservar el contrato del checkout y la compatibilidad con pedidos existentes.
- Contrato acordado con catálogo y checkout: `products.vat_rate` guarda el valor elegido por el dueño entre 21 %, 10,5 % y exento, con 21 % por defecto. `create_order` copia el valor a `order_items.vat_rate_snapshot`. Los nombres de columnas se confirman con el plan de catálogo. El snapshot es el valor inicial para revisar al emitir. Los ajustes de emisión quedan registrados con el comprobante y se preserva el snapshot original del pedido.
- Datos del comprobante autorizado a conservar: asociación al pedido, tipo, punto de venta, número, CAE y vencimiento.

## Casos borde y manejo de errores

- Si se interrumpe la comunicación tras solicitar autorización, consultar el comprobante antes de habilitar un reintento. Si figura autorizado, recuperar CAE, vencimiento y numeración y asociarlos al pedido.
- Si la consulta de reconciliación sigue siendo inconclusa, el resultado sigue pendiente y el reintento queda bloqueado.
- Si ARCA rechaza el comprobante, conservar el pedido y tratar el resultado como rechazo.
- Si corresponde tratar al receptor como consumidor final, emitir con los datos disponibles únicamente cuando ARCA lo permita. Si falta algún dato obligatorio para el comprobante aplicable, bloquear la emisión.
- Si un pedido histórico carece del snapshot fiscal de algún ítem, bloquear la emisión e informar el faltante. No inferir su tratamiento a partir del catálogo actual. La regularización de esos pedidos queda fuera de este alcance.

## Restricciones técnicas ya decididas

- Módulo aislado para WSAA/WSFEv1, armado, numeración y registro de CAE.
- Carril de homologación con tests unitarios mediante simuladores o respuestas grabadas sin credenciales ni datos reales.
- Supabase local, Docker y e2e quedan fuera de este carril. Si hacen falta migraciones, usar fecha 20261210 o posterior y dejarlas sin aplicar.
- Certificados y claves privadas quedan fuera del repositorio y del chat. Documentar únicamente los nombres de las variables de entorno y prever en `/build` un paso manual para que el responsable genere las credenciales en ARCA.

## Criterios de aceptación

- [ ] CA-01. Las pruebas unitarias con simuladores o respuestas grabadas de homologación verifican A estándar para receptores RI y monotributistas, B para consumidor final y exento, y C con emisor monotributista configurado.
- [ ] CA-02. Al procesar una autorización, se registra el CAE, su vencimiento, tipo, punto de venta y número, y se recuperan por pedido.
- [ ] CA-03. Ante una respuesta incierta, se consulta antes del reintento. Si ARCA ya autorizó, se recuperan los datos del comprobante sin emitir otro.
- [ ] CA-04. Un rechazo conserva el pedido y el comprobante queda sin autorización.
- [ ] CA-05. Los pedidos existentes mantienen su contrato fiscal. Si hay migraciones, llevan fecha 20261210 o posterior y quedan sin aplicar en este carril.
- [ ] CA-06. El paso manual de `/build` describe la preparación de credenciales de homologación y sus variables sin incluir valores secretos.
- [ ] CA-07. Solo la confirmación explícita del dueño sobre un pedido con pago confirmado puede emitir. Confirmar el pago o recibir cualquier otro evento sin esa acción conserva el pedido normalmente sin factura y sin una emisión pendiente. Un pedido sin pago confirmado no es elegible.
- [ ] CA-08. El armado A/B propone la alícuota de cada snapshot, aunque el catálogo actual difiera. Si el dueño ajusta un ítem antes de confirmar, el cálculo usa el valor elegido y el registro del comprobante permite consultar el original y el aplicado. Las pruebas cubren 21 %, 10,5 % y exento, sus bases y el IVA correspondiente.
- [ ] CA-09. Un receptor consumidor final con datos opcionales ausentes puede facturarse si ARCA lo permite. Si falta un dato obligatorio, la emisión queda bloqueada.
- [ ] CA-10. Un pedido histórico con un ítem sin snapshot fiscal queda bloqueado y se informa el faltante.

## Fuera de alcance

- Pantalla administrativa de emisión y consulta, diferida a la integración con `admin-pedidos`.
- Emisión en producción.
- Variantes de comprobante clase A condicionadas por la habilitación del emisor, como A con leyenda «Pago en CBU informada» u «Operación sujeta a retención».
- Regularización fiscal de pedidos históricos sin snapshot.
- Uso de Supabase local, Docker y e2e en este carril.

## Dependencias y recursos

- [Spec maestra, secciones 27 y 28](../../docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md).
- [Estudio de mercado, sección fiscal](../../docs/referencia/estudio-de-mercado.md).
- Verificación oficial de WSAA, WSFEv1 y reglas fiscales aplicables antes de implementar. Confirmar la habilitación de comprobantes clase A de la librería antes de configurar su emisión real.
- [Clases de comprobantes del régimen general](https://arca.gob.ar/facturacion/regimen-general/).
- Datos del checkout y coordinación con `admin-catalogo` y `admin-pedidos`.
- `resources/` sin adjuntos.

## Preguntas pendientes

Ninguna.

## Decisiones aprobadas

- 2026-12-05. Pantalla de emisión y consulta diferida a la integración con `admin-pedidos`.
- 2026-12-05. Emisor configurable con responsable inscripto por defecto. Pruebas principales para A y B, con C como alternativa.
- 2026-12-05. Reconciliar el resultado incierto por consulta antes de habilitar un reintento.

- 2026-12-05. Emitir solo por confirmación explícita del dueño sobre un pedido con pago confirmado. Un pedido sin factura sigue normalmente. Permitir consumidor final con datos opcionales ausentes dentro de las reglas de ARCA.
- 2026-12-05. Usar el snapshot fiscal generado por `create_order` como valor inicial. Permitir que el dueño revise y ajuste cada alícuota al emitir y auditar el valor usado en el comprobante.
- 2026-12-05. Emitir A estándar a receptores RI y monotributistas según ARCA. Diferir las variantes de clase A ligadas a una habilitación especial.
- 2026-12-05. Bloquear la emisión de pedidos históricos sin snapshot fiscal y diferir su regularización.
