# Librería Blanco — Evolución de la tienda online

**Versión:** 2.0 — Revisión de alcance  
**Fecha:** 20/12/2026  
**Metodología:** Kit de Desarrollo Agéntico  
**Estado:** Definiciones funcionales actualizadas; pendiente de relevamiento técnico e implementación aprobada.

> Este documento reemplaza el relevamiento anterior sobre una operación multisucursal. Se descarta la separación operativa por sucursales y se mantiene una única operación de comercio electrónico, con base en Murguiondo.

## 1. Contexto y objetivo

Librería Blanco cuenta con dos sucursales físicas y una tienda online. Se busca representar correctamente ambos locales en la web, centralizar la operación de comercio electrónico y preparar la facturación para admitir más de una entidad fiscal en el futuro.

La prioridad es conservar la solución existente, evitar cambios estructurales innecesarios y reducir la complejidad operativa. Utilizar el Kit de Desarrollo Agéntico durante el relevamiento, la planificación, el desarrollo y la validación, respetando las reglas y convenciones del repositorio.

## 2. Definiciones de negocio confirmadas

| Concepto | Definición |
| --- | --- |
| Sucursales físicas | Murguiondo y Chilavert. |
| Sucursal central de e-commerce | Murguiondo. |
| Retiro de pedidos online | Exclusivamente en Murguiondo. |
| Preparación y despacho de envíos online | Centralizados en Murguiondo. |
| Sucursal Chilavert | Se informa como local físico; no participa en el circuito operativo de la tienda online. |
| Panel de administración | Único, sin separación por sucursal. |
| Usuarios, vendedores y permisos | Conservar los perfiles y permisos existentes. |
| Facturación | Mantener el emisor actual y preparar la incorporación futura de otros emisores fiscales. |

## 3. Visualización de las dos sucursales físicas

### 3.1. Requerimiento funcional

Incorporar las ubicaciones de ambas sucursales físicas de Librería Blanco en la sección de Contacto, Nosotros o Nuestras sucursales, según la estructura actual de la tienda.

- Mostrar Murguiondo y Chilavert, con sus respectivas direcciones verificadas.
- Identificar a Murguiondo como sucursal central y único punto de retiro de pedidos online.
- Integrar Google Maps para que los clientes puedan visualizar ambas ubicaciones y consultar cómo llegar a cada una.
- Informar horarios y medios de contacto de cada local, si se dispone de los datos confirmados.
- Garantizar una visualización adecuada en escritorio y dispositivos móviles.
- Evitar que la presencia de Chilavert en la web genere la expectativa de que allí se pueden retirar pedidos online.

### 3.2. Investigación técnica

- Revisar las páginas y componentes actuales de Contacto y Nosotros.
- Evaluar la alternativa más simple: mapa embebido por sucursal o mapa único con dos marcadores, acompañado de enlaces a Google Maps.
- Priorizar una integración que no requiera una infraestructura adicional ni una API de pago, siempre que cumpla el requerimiento.
- Reutilizar los mecanismos de configuración existentes cuando corresponda. No crear un módulo administrativo multisucursal para resolver una necesidad informativa.
- Confirmar las direcciones y enlaces de Google Maps antes de publicar.

## 4. Operación centralizada de la tienda online

### 4.1. Pedidos, retiros y envíos

La tienda online opera exclusivamente desde Murguiondo. El cliente no debe elegir una sucursal en ningún momento del flujo de compra.

- Todos los pedidos online se gestionan mediante el circuito actual centralizado.
- Si el cliente selecciona retiro en local, debe informarse claramente que el retiro es en Murguiondo, incluyendo su dirección.
- La preparación y el despacho de los pedidos con envío se realizan desde Murguiondo.
- Mantener las modalidades de envío existentes, sin agregar reglas de asignación o enrutamiento entre sucursales.
- Revisar la información visible en el checkout, confirmaciones de pedido, correos y demás comunicaciones que indiquen el punto de retiro, cuando existan.
- Mantener el modelo actual de catálogo, inventario, ventas y pedidos, sin introducir stock independiente por local, transferencias entre sucursales ni consolidaciones nuevas.

### 4.2. Panel de administración y usuarios

Conservar un único panel administrativo y el esquema vigente de usuarios, vendedores, perfiles, roles y permisos.

- Continuar utilizando la creación y administración de perfiles existente.
- Los permisos determinan qué acciones puede realizar cada usuario, no a qué sucursal pertenece.
- No introducir selectores de sucursal, vistas administrativas independientes ni filtros obligatorios por local.
- No rediseñar la autorización actual salvo que sea estrictamente necesario para habilitar la futura configuración de emisores fiscales, reutilizando los permisos existentes siempre que sea posible.

### 4.3. Revisión de desarrollos multisucursal previos

Se ha indicado que ya se había avanzado en una alternativa multisucursal. El kit deberá verificar su estado real en el repositorio antes de modificarla.

- Identificar componentes, configuraciones, cambios de modelo de datos, migraciones, endpoints, permisos y pruebas que hayan incorporado la dimensión de sucursal.
- Determinar qué debe conservarse, simplificarse, deshabilitarse o retirarse para cumplir el nuevo alcance.
- Mantener únicamente lo necesario para informar las dos ubicaciones físicas y operar desde Murguiondo.
- Evitar refactorizaciones generales, eliminaciones destructivas o migraciones innecesarias. Si existen datos persistidos, presentar previamente una estrategia de compatibilidad, preservación y reversión.
- No revertir indiscriminadamente cambios previos ni sobrescribir trabajo ajeno.

## 5. Preparación para facturación con múltiples entidades fiscales

### 5.1. Situación actual

Actualmente, la tienda permite solicitar factura y utiliza el CUIT de la librería como emisor. A futuro, se contempla la posibilidad de incorporar otra figura fiscal, correspondiente al monotributo de uno de los socios.

La entidad fiscal emisora es un concepto independiente de las sucursales físicas. La incorporación futura de otro CUIT no implica volver a un modelo operativo multisucursal.

### 5.2. Alcance funcional de esta etapa

Preparar la solución para que posteriormente pueda configurarse más de una entidad fiscal y un usuario autorizado pueda seleccionar el emisor que corresponda a la operación, conforme a las reglas fiscales aplicables.

- Mantener el CUIT actual como emisor predeterminado y operativo.
- Revisar dónde y cómo se define actualmente el emisor y evitar acoplamientos innecesarios a un único CUIT.
- Diseñar e implementar, según el diagnóstico y el plan aprobado, la base mínima extensible para incorporar otra entidad fiscal sin rediseñar toda la integración.
- Evaluar la configuración independiente por emisor: CUIT, razón social o denominación, condición fiscal, punto de venta, referencias seguras a credenciales y estado de habilitación, según corresponda a la integración existente.
- Prever la selección interna de un emisor habilitado por parte de usuarios autorizados; el cliente no selecciona el CUIT emisor.
- Mantener inactivos o no disponibles los emisores que todavía no estén configurados y validados. No habilitar la emisión con el segundo CUIT en esta etapa.
- Preservar la trazabilidad de la entidad fiscal y el punto de venta de los comprobantes emitidos. Una factura ya emitida no debe reasignarse a otro CUIT mediante una edición administrativa.

### 5.3. Restricciones y activación futura

- No solicitar ni incorporar ahora credenciales reales del segundo emisor.
- No realizar pruebas reales de facturación, emitir comprobantes ni ejecutar llamadas de validación contra ARCA o el proveedor externo utilizando el segundo CUIT en esta etapa.
- No modificar el comportamiento de facturación vigente ni reemplazar sus credenciales actuales.
- No almacenar secretos en el código, frontend, logs ni documentación. Reutilizar el mecanismo seguro de gestión de credenciales existente o proponer la adaptación mínima necesaria.
- No permitir que se emita una factura con un emisor incompleto, inactivo o no autorizado para la operación. No cambiar automáticamente al CUIT actual ante una falla de otro emisor.
- La elección del emisor debe corresponder al vendedor real y a las reglas fiscales de la operación, previamente validadas con el contador. No es una elección arbitraria de CUIT.
- La incorporación de datos fiscales definitivos, credenciales, habilitaciones, pruebas de integración y aceptación final del nuevo emisor queda para una etapa posterior, con autorización expresa y los datos necesarios.

### 5.4. Validación de esta etapa

La facturación con el segundo CUIT no se probará de punta a punta ni se considerará operativa en esta entrega. Como propuesta técnica, se podrán ejecutar pruebas locales aisladas o con mocks de la configuración, las validaciones de emisores inactivos y la compatibilidad del circuito actual, sin conectarse a servicios fiscales reales ni emitir comprobantes. No se requiere simular una habilitación fiscal exitosa.

## 6. Fuera de alcance

- Administración operativa multisucursal o múltiples paneles administrativos.
- Selección de sucursal por el comprador.
- Retiros de pedidos online en Chilavert.
- Preparación o despacho de envíos online desde Chilavert.
- Stock, precios, promociones, pedidos, ventas o reportes separados por sucursal.
- Transferencias de inventario entre locales y asignación automática de pedidos.
- Usuarios o vendedores restringidos por sucursal y rediseño general de roles.
- Alta operativa, pruebas fiscales reales y puesta en producción del segundo CUIT en esta etapa.
- Rediseño integral de la tienda o de la facturación actual.

## 7. Plan de trabajo con el Kit de Desarrollo Agéntico

### Fase 1 — Relevamiento y diagnóstico

1. Leer las instrucciones, documentación, arquitectura, skills y convenciones del repositorio y del kit.
2. Identificar el estado real de las funcionalidades multisucursal previamente desarrolladas.
3. Revisar el checkout, los retiros, los envíos, las comunicaciones, el panel administrativo, los usuarios y el flujo fiscal actual.
4. Identificar los archivos, componentes, servicios, configuraciones y tablas afectados, respaldando las conclusiones con evidencia del repositorio.
5. Presentar brechas, riesgos, dependencias y preguntas pendientes. No modificar código ni ejecutar migraciones durante el diagnóstico.

### Fase 2 — Diseño y planificación

- Proponer los cambios mínimos para informar ambos locales y centralizar la operación en Murguiondo.
- Determinar cómo simplificar o retirar la funcionalidad multisucursal existente sin afectar la integridad de los datos.
- Diseñar la extensión mínima del circuito fiscal, con el emisor actual como predeterminado y futuros emisores deshabilitados hasta su validación.
- Presentar un backlog priorizado, criterios de aceptación y estrategia de regresión. Solicitar aprobación antes de implementar los cambios.

### Fase 3 — Implementación incremental (sujeta a aprobación)

1. Incorporar las ubicaciones de los dos locales en la tienda.
2. Adecuar los flujos de retiro y despacho a la operación exclusiva de Murguiondo.
3. Simplificar los componentes multisucursal que existan, manteniendo el panel y los permisos vigentes.
4. Preparar la extensibilidad de la facturación para incorporar nuevos emisores en el futuro.
5. Ejecutar las pruebas locales y de regresión correspondientes, sin pruebas fiscales reales del segundo emisor.
6. Documentar las decisiones, cambios realizados y pendientes para la futura activación fiscal.

### Fase futura — Incorporación del segundo emisor (no aprobada para esta etapa)

Una vez disponibles los datos, credenciales y autorizaciones fiscales, completar la configuración, realizar las pruebas de integración correspondientes y solicitar la aprobación para habilitar el nuevo emisor. Esta fase deberá contar con su propio plan y validación.

## 8. Entregables esperados

- Diagnóstico técnico-funcional del estado actual, con referencias concretas al repositorio.
- Matriz de impacto de los cambios mínimos y de los desarrollos multisucursal previos.
- Propuesta técnica para Google Maps, operación centralizada y extensibilidad fiscal.
- Backlog con criterios de aceptación, riesgos y dependencias.
- Estrategia de compatibilidad y migración únicamente si el estado real de los datos la requiere.
- Evidencia de pruebas locales y de regresión, sin validar fiscalmente el segundo CUIT.
- Documento de configuración y pasos pendientes para incorporar futuros emisores fiscales.

## 9. Criterios de aceptación preliminares

- [ ] Ambas sucursales físicas se muestran correctamente y cuentan con acceso a Google Maps.
- [ ] Murguiondo está identificada como sucursal central y único punto de retiro online.
- [ ] El cliente no puede seleccionar Chilavert como lugar de retiro ni como origen de envío.
- [ ] Los pedidos online se gestionan desde una única operación centralizada.
- [ ] El panel de administración no requiere dividir la gestión por sucursal.
- [ ] Los perfiles, vendedores, usuarios y permisos actuales mantienen su comportamiento.
- [ ] Los desarrollos multisucursal previos se han revisado y simplificado cuando corresponde, sin pérdida de datos.
- [ ] El emisor fiscal actual continúa funcionando según el circuito existente.
- [ ] La solución queda preparada para incorporar un segundo emisor y seleccionarlo internamente una vez configurado, autorizado y validado.
- [ ] El segundo emisor no está habilitado para facturar y no se realizaron pruebas fiscales reales con él.
- [ ] Se documentaron los requisitos y pasos de la futura activación, sin introducir secretos reales.

## 10. Información pendiente

- Dirección exacta y enlace de Google Maps de Murguiondo y Chilavert.
- Horarios y datos de contacto de ambos locales, si se decide publicarlos.
- Estado técnico real de los cambios multisucursal ya desarrollados.
- Modalidad de facturación e integración vigente, para determinar la extensión mínima necesaria.
- En una etapa futura: datos definitivos de la segunda entidad fiscal, puntos de venta, credenciales, habilitaciones y validación contable.

## 11. Instrucción final al agente de desarrollo

Utilizar el Kit de Desarrollo Agéntico y partir de este documento como nueva fuente de alcance funcional. Si el repositorio contiene planes, historias o diseños anteriores que contemplan una operación multisucursal, identificarlos como desactualizados y proponer su actualización conforme a esta versión.

No volver a diseñar un sistema multisucursal. Las dos sucursales son ubicaciones físicas informativas; Murguiondo es la única base operativa de la tienda online. Mantener la administración y los perfiles actuales. La facturación debe quedar preparada para incorporar más de una entidad fiscal, pero sin activar ni probar realmente el segundo emisor en esta etapa.

Primero relevar y presentar el diagnóstico y el plan de cambios para aprobación. Priorizar la solución más simple que respete la arquitectura vigente, la integridad de los datos, la seguridad y la continuidad de la operación.
