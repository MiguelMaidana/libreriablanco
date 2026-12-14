# Cumplimiento legal · preparación por ambiente

Guía para el responsable del ambiente. Los textos de venta y privacidad son **borradores sujetos a revisión jurídica**. No publicar ejemplos ni usar la impresión B con una línea fiscal pendiente.

## Orden y preparación

1. Identificar ambiente y responsable. Para preview, producción o ramas de despliegue revisar antes [infraestructura](../../docs/infraestructura.md). Asegurar respaldo y una ventana de cambio. Confirmar historial hasta 20261215162500. Sin datos semilla fuera de local.
2. Aplicar una sola vez [la migración](../../supabase/migrations/20261215163000_cumplimiento_legal.sql) y luego [los datos del emisor](../../supabase/migrations/20261215164000_datos_emisor.sql) mediante el procedimiento autorizado. Omitir las versiones ya aplicadas. Confirmar 33 permisos, protección del rol de sistema habilitada, cuatro tablas privadas con RLS sin acceso directo de anon/authenticated y RPC solo para service_role. Comprobar que catalog_products conserva security_invoker y agrega national_net_price al final.
3. Desplegar la versión compatible. Usar SETTINGS para la identidad y el calendario, COMPLAINTS para el libro y ORDERS para arrepentimiento. VIEW permite consultar y EDIT operar. Solo SUPER_ADMIN recibe inicialmente ambos permisos nuevos. Revisar la delegación por rol antes de habilitar atención.
4. Comprobar en Configuración razón social, CUIT, domicilio legal, nombre, dirección de retiro, canales públicos, área y horario. Verificar [Data Fiscal](https://www.argentina.gob.ar/servicio/obtener-el-formulario-de-data-fiscal) contra el banner emitido para ese dominio. Ingresar solo el enlace HTTPS validado. Comparar el logo y el destino con el original. Ante otra ruta oficial pedir revisión del validador. Dejar el ejemplo inerte en pruebas.
5. Verificar el origen canónico SITE_URL, el secreto RESEND_API_KEY y el remitente aprobado, sin registrar valores. No hay variables nuevas. El correo comercial respeta su interruptor. Las constancias se programan también con ese interruptor apagado. El servicio aplica un límite de cinco envíos en una hora por destinatario entre ambos formularios. Los ingresos que excedan el límite quedan registrados con fallo de envío.

## Calendario y fuentes

La precarga inicial toma 16 fechas por año para 2026 y 2027 según [Ley 27.399, arts. 1 y 6](https://www.argentina.gob.ar/normativa/nacional/ley-27399-281835/texto). Ambas coberturas quedan provisionales hasta su cotejo. No se pudo verificar un calendario anual oficial completo para 2027. Cotejar también los traslados discrecionales de fin de semana del [Decreto 614/2025](https://www.argentina.gob.ar/normativa/nacional/decreto-614-2025-416911/texto), en particular el 20/11/2027. No sumar días turísticos o locales sin confirmar aplicabilidad.

- Comparar con el [calendario oficial](https://www.argentina.gob.ar/feriados) y las resoluciones vigentes. Registrar altas o correcciones con fecha, fuente y motivo. Para cambiar la fecha eliminar la anterior y guardar la nueva. Revisar una sola fecha efectiva por feriado.
- Tras verificar el año completo, registrar la URL oficial y confirmar el cotejo en Configuración. Cualquier edición invalida esa revisión. Repetir cada año para el año actual y siguiente. No hay actualización externa automática.
- Se cuentan 15 días hábiles desde el día siguiente al envío en hora argentina. Las solicitudes pendientes se recalculan, las cerradas conservan la fecha y condición de revisión. Atender manualmente los plazos provisorios sin esperar al cotejo.

| Año | Fuente anual y resoluciones | Fecha del cotejo | Responsable |
|---|---|---|---|
| 2026 | Pendiente | — | — |
| 2027 | Pendiente | — | — |

## Recepción y atención

- Probar con datos ficticios y proveedor simulado. Revisar pendientes, fallidos e inciertos en ambas bandejas. El código de revocación se muestra de inmediato y debe comunicarse dentro de 24 h. El libro envía una copia literal. Un estado aceptado identifica aceptación del proveedor, sin garantía de entrega.
- Si el proceso se interrumpe después de guardar, revisar pendientes o en proceso tras cinco minutos. Para inciertos o en proceso confirmar primero que el proveedor no aceptó el envío. Reintentar manualmente solo cuando corresponda y corregir fallos de configuración. Nunca reenviar en masa. Responder desde el correo comercial y registrar la fecha real de respuesta. No incluir datos personales en los registros de verificación.
- Cotejar la leyenda de [Ley 2.244](https://digesto.buenosaires.gob.ar/documento/download/Ley%20Ciudad-2244__3731393a26925065639f3a4fbe7845234979e5df.pdf) y el [anexo del Decreto 1384/07, págs. 7–8](https://documentosboletinoficial.buenosaires.gob.ar/publico/20071011.pdf#page=7). Confirmar con el GCBA si distribuye pieza gráfica actual. Verificar ambos destinos de defensa del consumidor y el QR físico hacia /libro-de-quejas. Revisar [art. 7 del libro](https://boletinoficial.buenosaires.gob.ar/files/digesto/Anexo_I_COrganizacionAdministrativa_2022.pdf#page=156) y [Ley 6.779, arts. 34–37](https://boletinoficial.buenosaires.gob.ar/normativaba/norma/772619).

## Condiciones para publicar

- [ ] Verificación jurídica de textos, plazos, transferencias, DPA y conservación. Inscripción AAIP a cargo del comercio y referencia en la política al acreditarse. Verificación de precio único y garantías.
- [ ] Reemplazar ejemplos y confirmar calendario, contactos y dominio fiscal. Revisar origen y enlaces en las confirmaciones de ambos medios.
- [ ] Contrastar impresión B con factura real y [RG 5614/2024](https://www.argentina.gob.ar/normativa/nacional/norma-407183/texto). No guardar el comprobante en el repo. Confirmar con el contador otros impuestos antes de reemplazar el texto pendiente en lib/content/legales.ts. Si aplican importes no disponibles, solicitar ampliación del alcance. Controlar total, QR, exentos, mezcla de alícuotas y desglose de A sin bloque de transparencia B.
- [ ] En Configuración reemplazar los ejemplos de razón social, domicilio comercial, ingresos brutos e inicio de actividades (DD/MM/AAAA). Verificar guardado con SETTINGS:EDIT y lectura con SETTINGS:VIEW. Las reimpresiones toman estos cuatro datos vigentes. El CUIT y la condición del emisor provienen de la autorización.
- [ ] En Facturación e impresión A y B revisar identificación e IVA del receptor, sin domicilio del receptor. Comprobar que una autorización, una marca manual o una revisión pendiente oculten la vista previa, la casilla y el botón de emisión. Mantener CAE e impresión de autorizados.
- [ ] QA cruzado en local descartable con datos ficticios. Ejecutar typecheck, Vitest, pgTAP, build y Playwright con E2E_FRESH_SERVER=1 y --workers=1. Usar un puerto sin servidor previo y proveedor simulado. Verificar 320, 390 y 1280 px, navegación por teclado, acciones sin superposición, pie y primer acceso sin scroll. No usar servicios reales en las pruebas.

## Recuperación

Ante error SQL revertir la transacción. Si falla la aplicación detener publicación y recuperar la última versión compatible, sin borrar registros ni deshacer migraciones aplicadas. Preservar el seguimiento de constancias de ambas clases, revisar pendientes manualmente y coordinar una migración correctiva si corresponde.
