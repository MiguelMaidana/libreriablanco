# Registro de cambios posteriores a la integración

Correcciones y ajustes hechos **después** de cerrar cada feature con el flujo completo del kit (relevamiento → plan firmado →
desarrollo → documentación → QA). Surgen de la revisión del responsable y de las pruebas reales en el preview
(Vercel + Supabase staging + servicios externos). Cada fila tiene su commit en la rama `rehacer`, con la explicación completa.

**Criterio:** un ajuste chico y acotado (sin cambio de alcance ni de datos) se registra acá. Un cambio de alcance o de
modelo de datos vuelve al flujo del kit como feature o ronda nueva.

## 2026-12-08 · Revisión del responsable y pruebas en el preview

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `9335fbd` | Tienda | Los botones no mostraban la "manito"; el aviso de carrito quedaba tapado. | Tailwind v4 no pone `cursor: pointer` en botones; el aviso estaba abajo a la izquierda. | Cursor en la capa base; efecto al presionar y ✓ en el botón; aviso arriba a la derecha con animación. | E2E tienda 87/87 |
| `5242a2e` | Mails | El mail decía "Medio de pago: BANK_TRANSFER". | Se mostraba el código interno. | Nombre legible ("Transferencia bancaria", "Mercado Pago"). | Prueba real con Resend |
| `3e93d97` | Panel · Mercado Pago | El detalle del pedido mostraba "approved", "charged_back". | Códigos internos sin traducir. | Estados e incidencias en español. | E2E mercado-pago-admin |
| `b235bfa` | Tienda | El botón del carrito "a veces" llevaba a la ficha. | Productos con variantes llevan a elegir la variante, con el mismo ícono que agregar. | Botón contorneado "Elegir" con ayuda al pasar el mouse. | E2E inicio y tienda 36/36 |
| `eb9addb` | Mercado Pago | La opción aparecía deshabilitada con credenciales de prueba. | Mercado Pago cambió el prefijo de las credenciales de prueba (`TEST-` → `APP_USR-`). | `MP_MODO_PRUEBA` + verificación `test_user` de la cuenta vendedora; pago `live_mode` sin cuenta de prueba queda como incidencia. Migración `20261215121000`. | Vitest, pgTAP, e2e |
| `62f93ce` | Mercado Pago | "No pudimos abrir el pago" sin causa visible. | El log no incluía la respuesta de la API. | Se registra código HTTP y motivo (sin token ni datos del comprador). | Logs del preview |
| `468f00d` | Mercado Pago | 400 `invalid_limit_search_query`. | La búsqueda de preferencias usaba `limit=100`. | `limit=10`. | Logs del preview |
| `8372b63` | Mercado Pago | "Búsqueda de preferencias inválida". | El código y su test suponían `{results, paging}`; la API responde `{elements, total}` sin enlaces. | Formato real y lectura de la preferencia completa por id; test corregido. | Compra en el preview |
| `dad0423` | Mercado Pago | El checkout de sandbox fallaba al iniciar sesión el comprador de prueba. | Con credenciales `APP_USR-` de vendedor de prueba corresponde `init_point`, no `sandbox_init_point`. | Redirección a `init_point` en ese caso. | Compra en el preview |
| `8aed9fb` | Mercado Pago | Pago aprobado y pedido "Estamos verificando tu pago". | El aviso (webhook) no llegó: el panel de Mercado Pago no registró envíos en este modelo de prueba. | Conciliación activa: al consultar el estado, el servidor busca los pagos del intento en Mercado Pago y los procesa como el webhook. | LB-1011 confirmado |
| `7d711eb` | Mercado Pago | El pago se retenía como "pago real". | Con vendedor de prueba, Mercado Pago informa `live_mode=true` sin dinero real. | Se acepta solo si la cuenta vendedora está verificada como `test_user`. | LB-1011 y LB-1013 confirmados |
| `b47812a` | Panel · acceso | Al ingresar aparecía un instante "No pudimos completar la operación". | El redirect dentro de la Server Action llegaba al formulario como error. | La acción devuelve el destino y el formulario navega (ingreso y cambio de contraseña). | Test de alertas + e2e admin-acceso 7/7 |
| `1d39942` | Mails | El aviso no llegaba en el preview (`mail_fallo_interno`). | Resend rechaza el envío; el motivo no se registraba. | Se registra el tipo de error de Resend (código fijo). | Pendiente de nueva prueba |

## 2026-12-08 · Ajustes de Mercado Pago después de la prueba en Preview

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `cde258b` | Checkout | El pago en curso podía aparecer como error genérico. | Mercado Pago dependía del bloqueo en base y transferencia solo consultaba si había un intento. | Ambos medios muestran el número y un enlace al pedido que coincide con el email. | Tests unitarios y pgTAP |
| `cde258b` | Mercado Pago | Un intento abandonado impedía volver a comprar. | Los intentos abiertos carecían de vencimiento. | Después de 30 minutos, conciliar al consultar y marcar como fallido si el proveedor confirma una búsqueda vacía. | Tests unitarios y pgTAP |
| `cde258b` | Mercado Pago | Reintentar podía abrir el enlace de sandbox anterior. | Se devolvía el enlace persistido sin consultar la preferencia. | Con `APP_USR-`, recuperar el `init_point` vigente y actualizar el enlace. | Test unitario |
| `cde258b` | Tienda | El pedido de Mercado Pago mencionaba confirmar la transferencia para retirar. | Compartía el texto configurable de retiro de transferencia. | Mostrar instrucciones de retiro para un pago aprobado. | Test unitario |

## 2026-12-09 · ARCA homologación con certificado real

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `61043c6` | Facturación ARCA | "Confirmar y emitir" mostraba "No pudimos completar la operación" sin ningún log. | WSAA devuelve el ticket **escapado** dentro de `<loginCmsReturn>` del sobre SOAP; el código buscaba `<token>` literal (el mock del test repetía ese supuesto). Además, el error se descartaba sin registrarse. | Se lee y decodifica `loginCmsReturn`; el error HTTP de WSAA incluye su `faultstring`; emisión y reconciliación registran el motivo (`[arca.emitir]`, `[arca.reconciliar]`) sin credenciales. Tests con la forma real de la respuesta. | Diagnóstico local contra WSAA de homologación con el certificado del responsable; Vitest |

## 2026-12-12 · Rechazo de WSFE por condición IVA del receptor

En la prueba real de Preview del 2026-12-12, la emisión de LB-1013 (factura B a consumidor final) obtuvo `Resultado = R`. La resolución del intento quedó sin errores y no permitió ver el motivo, porque las observaciones de WSFE no se persistían.

La causa probable es que la solicitud no incluyera `CondicionIVAReceptorId`. Confirmada el 2026-12-12: con el campo agregado, WSFE homologación autorizó LB-1013 (factura B 00001-00000001, CAE obtenido). El manual oficial WSFEv1 v4.8, página 202, indica estos códigos de referencia:

| Condición fiscal del receptor | Código `CondicionIVAReceptorId` |
|---|---:|
| Responsable inscripto | 1 |
| Exento | 4 |
| Consumidor final | 5 |
| Monotributista | 6 |

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `86ce89b` | Facturación ARCA | WSFE rechazó una factura B para consumidor final y la resolución no mostraba el motivo. | Posible ausencia de `CondicionIVAReceptorId`; la causa real del rechazo no está confirmada. | Enviar la condición fiscal del receptor con el mapeo del manual; agregar `consultarCondicionesIvaReceptor` para consultar el catálogo oficial en homologación; persistir errores y observaciones en la resolución rechazada y registrar código y mensaje sin credenciales ni datos personales. | Tests unitarios con respuesta SOAP `Resultado = R`, observaciones dentro de `FECAEDetResponse` y XML de solicitud. Emisión real en el preview autorizada (2026-12-12); el ticket persistido se reutilizó desde otro despliegue sin pedir uno nuevo a WSAA. |

## Pendientes conocidos

- ARCA: el certificado de homologación ya está cargado en Preview (2026-12-09). WSAA rechaza un ticket nuevo mientras el anterior siga vigente (~12 h) y el ticket hoy vive solo en la memoria de cada instancia: hay que **persistirlo** (cambio de datos → flujo del kit) antes de producción.

## Verificado en el preview (2026-12-08)

- Compra con Mercado Pago de punta a punta (LB-1011 y LB-1013): pago aprobado y pedido confirmado automáticamente.
- Compra por transferencia (LB-1014) y aviso por mail recibido por el responsable (casilla de notificaciones cargada en el panel y `RESEND_API_KEY` actualizada en Vercel).
- Reintento de un pedido con enlace viejo (LB-1004): redirige al checkout vigente.
- Previsualización de factura B con CUIT ficticio (LB-1013): neto, IVA y total correctos. La emisión requiere el certificado de homologación.

## Lecciones

- Los supuestos sobre APIs externas (formato de respuestas, límites, modo de prueba) deben verificarse contra el servicio
  real: el desarrollo y el QA pasaron en verde con mocks que repetían el mismo supuesto equivocado.
- Probar en un ambiente desplegado (preview) detectó problemas que local no muestra: avisos que no llegan, protección del
  despliegue, credenciales del modelo nuevo.
