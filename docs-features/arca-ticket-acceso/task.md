# Feature: Ticket de acceso de ARCA persistente (arca-ticket-acceso)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-09  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-09

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-12 (`42264d7`). El historial registra ticket reutilizado entre despliegues en homologación (`9f91a68`).

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Guardar en la base el ticket de acceso de ARCA (WSAA) y reutilizarlo en todas las emisiones mientras esté vigente, en
lugar de mantenerlo solo en la memoria del servidor. Así la facturación no se traba cuando Vercel reinicia o reparte las
solicitudes entre instancias.

## Problema

- Para emitir, el sistema pide a WSAA un ticket de acceso (token + firma) que dura unas 12 horas y sirve para **todas** las
  emisiones de ese período.
- WSAA **no entrega un ticket nuevo mientras el anterior siga vigente**: responde HTTP 500 con
  `coe.alreadyAuthenticated` ("El CEE ya posee un TA valido para el acceso al WSN solicitado"). Verificado contra
  homologación el 2026-12-09.
- Hoy el ticket vive en una variable de módulo (`ticketCache` en `lib/arca/wsaa.ts`). En Vercel cada instancia arranca
  vacía: después de un reinicio o en otra instancia, el sistema pide un ticket nuevo, WSAA lo rechaza y **no se puede
  facturar hasta que venza el anterior** (hasta ~12 h). Ocurrió en el preview el 2026-12-09.

## Objetivo

Que el comercio pueda emitir cualquier cantidad de comprobantes, desde cualquier instancia, sin bloqueos por el ticket, y
que si ARCA igual rechaza la renovación el panel lo explique con un mensaje claro.

## Actores involucrados

- Usuario del panel con permiso de facturación (`INVOICES:CREATE`): emite y reconcilia comprobantes.
- Servidor de la aplicación: obtiene, guarda, reutiliza y renueva el ticket.
- ARCA (WSAA/WSFE homologación; producción más adelante).

## Estado actual verificado

- `lib/arca/wsaa.ts`: `obtenerTicketAcceso()` firma el TRA (node-forge, servicio `wsfe`, duración pedida 10 h), llama a
  WSAA homologación y guarda el ticket en `ticketCache` (memoria). Desde `61043c6` lee el ticket escapado dentro de
  `<loginCmsReturn>` e incluye el `faultstring` en el error.
- `services/arca-facturacion.ts`: `emitirFacturaConActor()` y `reconciliarFactura()` llaman a `obtenerTicketAcceso()`
  con `ARCA_CUIT`, `ARCA_CERTIFICATE_PEM` y `ARCA_PRIVATE_KEY_PEM`. Las fallas se registran como `[arca.emitir]` /
  `[arca.reconciliar]`.
- Datos de ARCA: migración `20261210120000_arca_facturacion.sql` (`arca_invoices`, `arca_invoice_items`,
  `arca_invoice_attempts`, RLS activo, RPC `security invoker`). El servidor usa `crearClienteAdmin()`
  (`lib/supabase/admin.ts`) para operaciones de servidor.
- Staging tiene aplicadas las migraciones hasta `20261215122000`; las nuevas van con fecha posterior.

## Conocimiento aportado por el IA Maker

- El ticket depende del certificado (el "CEE"): si se cambia el certificado, ARCA lo trata como otro solicitante y entrega
  un ticket nuevo. Por eso el ticket guardado debe asociarse al certificado con el que se obtuvo.
- El token y la firma permiten operar con WSFE en nombre del CUIT durante su vigencia: son datos sensibles.

## Flujo principal

1. Al emitir o reconciliar, el servidor busca un ticket guardado para el CUIT, el servicio `wsfe` y el certificado actual.
2. Si existe y vence en más de un margen de seguridad (p. ej. 10 minutos), lo usa.
3. Si no existe o está por vencer, toma un bloqueo para que una sola instancia renueve, pide un ticket nuevo a WSAA, lo
   guarda y libera el bloqueo. Las demás esperan o releen el ticket guardado.
4. Continúa la emisión como hoy.

## Requerimientos funcionales

- RF-01: Persistir el ticket (token, firma, vencimiento, CUIT, servicio, huella del certificado, fecha de obtención) en
  una tabla nueva, accesible solo desde el servidor.
- RF-02: Reutilizar el ticket guardado en todas las emisiones y reconciliaciones mientras esté vigente, desde cualquier
  instancia.
- RF-03: Renovar el ticket antes de su vencimiento con un margen configurable en código.
- RF-04: Evitar renovaciones simultáneas (dos instancias no deben pedir ticket a la vez).
- RF-05: Si WSAA responde `alreadyAuthenticated`, releer la base; si hay un ticket vigente, usarlo. Si no hay ninguno,
  devolver un código específico y mostrar en el panel un mensaje claro ("ARCA tiene un permiso de acceso vigente que el
  sistema no tiene guardado; se podrá emitir cuando venza, hasta 12 h") en lugar del error genérico.
- RF-06: Al cambiar el certificado, ignorar el ticket del certificado anterior.
- RF-07: Mantener el registro de fallas sin exponer token, firma ni claves en logs, respuestas o errores.

## Reglas de negocio

- RN-01: Un único ticket vigente por CUIT + servicio + certificado.
- RN-02: El token y la firma nunca se envían al navegador ni se muestran en el panel.

## Contratos y datos conocidos

- WSAA respuesta OK: `loginTicketResponse` escapado en `<loginCmsReturn>` con `<token>`, `<sign>`, `<expirationTime>`.
- WSAA ticket vigente: HTTP 500, `faultcode` `coe.alreadyAuthenticated`.

## Casos borde y manejo de errores

- Base no disponible al leer o guardar el ticket: la emisión falla con el error actual, sin pedir tickets en loop.
- Ticket guardado vencido o corrupto: se descarta y se renueva.
- Renovación concurrente: una instancia renueva y las demás reutilizan el ticket guardado.
- Ticket obtenido pero falla el guardado: se usa en esa solicitud y se registra la falla.
- Reloj del servidor desfasado: el margen de renovación lo absorbe.

## Restricciones técnicas ya decididas

- Tabla nueva con RLS activo y sin acceso para `anon`/`authenticated`; acceso solo desde el servidor (migración nueva
  posterior a `20261215122000`; no editar las aplicadas).
- Tests unitarios y pgTAP. Las respuestas simuladas de WSAA deben usar la **forma real** documentada arriba.
- Validación contra WSAA homologación real antes del QA (aprendizaje de Mercado Pago y del bug del 2026-12-09).

## Criterios de aceptación

- [ ] CA-01: Dos emisiones seguidas desde instancias distintas (o tras reiniciar el servidor) usan el mismo ticket guardado
  y no piden uno nuevo a WSAA.
- [ ] CA-02: Con el ticket por vencer, la siguiente emisión lo renueva y lo guarda.
- [ ] CA-03: Dos renovaciones simultáneas producen una sola llamada a WSAA.
- [ ] CA-04: Ante `alreadyAuthenticated` sin ticket guardado, el panel muestra el mensaje específico y el log registra el
  motivo, sin token ni firma.
- [ ] CA-05: Al cambiar el certificado se obtiene un ticket nuevo.
- [ ] CA-06: Ni `anon` ni `authenticated` pueden leer ni escribir la tabla (pgTAP).
- [ ] CA-07: Emisión real en el preview contra homologación: CAE obtenido, comprobante imprimible con QR, y una segunda
  emisión reutiliza el ticket.
- [ ] CA-08: Typecheck, Vitest, pgTAP y E2E existentes en verde.

## Fuera de alcance

- Certificado y CUIT de producción, y endpoints de producción de ARCA.
- Notas de crédito.
- Cambios en la pantalla de facturación más allá del mensaje de RF-05.

## Dependencias y recursos

- Rama `feat/arca-ticket` (sale de `fix/arca-wsaa`, que corrige la lectura del ticket).
- Certificado de homologación cargado en Vercel Preview; certificado y clave locales del responsable en
  `C:\arca-pruebas` (fuera del repo) para la validación real.

## Preguntas pendientes

Ninguna.

## Decisiones aprobadas

- (2026-12-09) P-01: no se cifran el token y la firma en la base en esta feature (alcanza con RLS y acceso solo desde el servidor); se revisa en el pase a producción (decisión del responsable).

- (2026-12-09) El ticket se guarda en una tabla nueva y la feature sigue el flujo completo del kit (decisión del
  responsable).
