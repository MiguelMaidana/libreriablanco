# Registro de cambios posteriores a la integración

Correcciones y ajustes hechos **después** de cerrar cada feature con el flujo completo del kit (relevamiento → plan firmado →
desarrollo → documentación → QA). Surgen de la revisión del responsable y de las pruebas reales en el preview
(Vercel + Supabase staging + servicios externos). Cada fila tiene su commit en la rama `rehacer`, con la explicación completa.

**Criterio:** un ajuste chico y acotado (sin cambio de alcance ni de datos) se registra acá. Un cambio de alcance o de
modelo de datos vuelve al flujo del kit como feature o ronda nueva.

## 2026-12-14 · Cumplimiento legal, segunda vuelta de Facturación

| Cambio | Verificación |
|---|---|
| Detalle e impresión A y B con documento legible, CUIT con guiones e IVA del receptor. Razón social y datos comerciales vigentes del emisor en Configuración. La migración 20261215164000 sigue a 20261215163000. | Revisar edición con SETTINGS:EDIT, reimpresión, QR y transparencia B. El domicilio del receptor queda pendiente de consulta contable. |
| La autorización, una resolución manual o una revisión pendiente descartan la vista previa y bloquean la confirmación. | Conservar CAE e impresión y permitir reintento de numeración ocupada solo tras conciliación. |

## 2026-12-14 · Numeración tras rechazo de ARCA

El índice único incluía comprobantes rechazados e impedía reservar el último autorizado más uno para otro pedido.
La migración 20261215162500 excluye únicamente rejected, sin modificar filas. Conserva número y resolución en el
intento. Una respuesta ambigua requiere conciliación. El rechazo habilita el registro manual o un nuevo intento
con los datos válidos del pedido. El cambio no incorpora edición de la copia fiscal de la compra.

El panel traduce 10069 sin publicar mensajes de WSFE, muestra la condición de IVA legible y bloquea alícuotas
hasta habilitar la emisión. El checkout compara el CUIT normalizado con ARCA_CUIT en servidor para ambos medios.
Los errores de reserva se registran con motivos controlados.

Prueba prevista en arca-numeracion-rechazo.test.sql. Antes, la segunda reserva del 1 falla con 23505.
Después, otro pedido autoriza el 1 y el original conserva el rechazo al reintentar con el 2.
Typecheck correcto. Pendientes de ejecución pgTAP, E2E y Vitest (spawn EPERM), y de completar el build (Google Fonts).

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

## 2026-12-08 · Inicio en mobile (revisión del responsable)

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `7a2facb` | Tienda | En mobile la primera pantalla no mostraba catálogo: las categorías empezaban a 641 px de 812. | Hero (288 px) y franja de beneficios (204 px, 3 ítems apilados en rojo) usaban el tamaño de escritorio. | Mobile: hero más bajo con botón a todo el ancho; beneficios en una fila sobre fondo claro con rótulo corto (el detalle queda para lectores de pantalla); menú en una línea desde 360 px; menos margen en categorías. Desde `sm` sin cambios. Categorías ahora a 413 px. | Capturas 360/375/1280, typecheck, Vitest 801, E2E inicio/humo/estructura 33 |
| `c9ed0bb` | Tienda | Buscador y filtros hacían zoom en iPhone; "Aplicar" quedaba suelto. | Campos de 14 px (Safari agranda los menores a 16 px). | Campos a 16 px en mobile, botón "Buscar" junto al buscador y "Aplicar" dentro de Filtros (tests de búsqueda pasan a usar "Buscar"). | E2E tienda |
| `c9ed0bb` | Producto | En mobile el precio y la compra quedaban debajo de una foto cuadrada a todo el ancho. | Foto `aspect-square` y título `text-3xl` también en mobile. | Foto 4:3 (`object-contain`) y título más chico en mobile; desde `md` sin cambios. | Capturas 360 px, E2E producto |
| `c9ed0bb` | Checkout | En mobile se confirmaba sin ver el total y los radios de medio de pago medían 13 px. | El resumen va debajo del formulario en mobile; radios nativos sin estilo. | Total arriba del botón (solo bajo `lg`); radios de 20 px y opción elegida resaltada. | Capturas 360 px, E2E pedidos/carrito |
| `c9ed0bb` | Tienda | El botón flotante de WhatsApp tapaba tarjetas y el formulario del checkout. | Botón de 56 px fijo en todas las páginas. | En mobile, 48 px y oculto en `/checkout`; pie con enlaces de 32 px de alto. | E2E estructura/ajustes (291 en total) |

## 2026-12-09 · ARCA homologación con certificado real

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `61043c6` | Facturación ARCA | "Confirmar y emitir" mostraba "No pudimos completar la operación" sin ningún log. | WSAA devuelve el ticket **escapado** dentro de `<loginCmsReturn>` del sobre SOAP; el código buscaba `<token>` literal (el mock del test repetía ese supuesto). Además, el error se descartaba sin registrarse. | Se lee y decodifica `loginCmsReturn`; el error HTTP de WSAA incluye su `faultstring`; emisión y reconciliación registran el motivo (`[arca.emitir]`, `[arca.reconciliar]`) sin credenciales. Tests con la forma real de la respuesta. | Diagnóstico local contra WSAA de homologación con el certificado del responsable; Vitest |

## 2026-12-12 · Rechazo de WSFE por condición IVA del receptor

En la prueba real de Preview del 2026-12-12, la emisión de LB-1013 (factura B a consumidor final) obtuvo `Resultado = R`. La resolución del intento quedó sin errores y no permitió ver el motivo, porque las observaciones de WSFE no se persistían.

La causa fue que la solicitud no incluía `CondicionIVAReceptorId`, obligatorio en WSFEv1 desde el 1/12/2026 (RG 5616). Confirmada el 2026-12-12: con el campo agregado, WSFE homologación autorizó LB-1013 (factura B 00001-00000001, CAE obtenido). El manual oficial WSFEv1 v4.8, página 202, indica estos códigos de referencia:

| Condición fiscal del receptor | Código `CondicionIVAReceptorId` |
|---|---:|
| Responsable inscripto | 1 |
| Exento | 4 |
| Consumidor final | 5 |
| Monotributista | 6 |

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `86ce89b` | Facturación ARCA | WSFE rechazó una factura B para consumidor final y la resolución no mostraba el motivo. | Faltaba `CondicionIVAReceptorId` (obligatorio desde el 1/12/2026, RG 5616). | Enviar la condición fiscal del receptor con el mapeo del manual; agregar `consultarCondicionesIvaReceptor` para consultar el catálogo oficial en homologación; persistir errores y observaciones en la resolución rechazada y registrar código y mensaje sin credenciales ni datos personales. | Tests unitarios con respuesta SOAP `Resultado = R`, observaciones dentro de `FECAEDetResponse` y XML de solicitud. Emisión real en el preview autorizada (2026-12-12); el ticket persistido se reutilizó desde otro despliegue sin pedir uno nuevo a WSAA. |

## 2026-12-12 · Botón de confirmar pedido descentrado en escritorio

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| `ba6b0e5` | Checkout | En escritorio el texto de "Confirmar pedido" quedaba alineado a la izquierda (reportado por el responsable). | `a13ad6a` (experiencia mobile) ocultó el botón en mobile con `hidden md:inline-flex`; como flex, el texto pierde el centrado por defecto del botón. | `md:items-center md:justify-center`. | Medición en navegador a 1440 px: márgenes del texto 364/364 px |

## Pendientes conocidos

- ARCA: emisión verificada en homologación (2026-12-12). El ticket de WSAA se persiste en `arca_access_tickets` (feature `arca-ticket-acceso`, migración `20261215123000`, aplicada en staging). Falta: certificado, CUIT y punto de venta de producción, y endpoints de producción de ARCA.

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

## 2026-12-12 · Intentos de Mercado Pago que bloqueaban compras

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
| --- | --- | --- | --- | --- | --- |
| pendiente | Checkout | Un intento sin pago impedía incluso comprar por transferencia | El vencimiento excluía intentos inciertos y la conciliación omitía aprobados de pedidos cancelados | Conciliar inciertos a los 30 minutos y cancelados de inmediato, incluso aprobados. Conservar `live_payment`, traducir el estado pendiente y ofrecer WhatsApp ante pagos de pedidos cancelados. | Typecheck correcto. Vitest, pgTAP y E2E pendientes de validación para esta corrección. |


## 2026-12-14 · Pago aprobado después de un rechazo no confirmaba el pedido

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| Pendiente | Mercado Pago | El pedido seguía en NEW tras cambiar de medio dentro del checkout. | El ID rechazado ocupaba el lugar del pago principal. | La RPC acepta el nuevo pago y permite conciliar eventos antes clasificados como adicionales. | pgTAP local y typecheck. Vitest pendiente por bloqueo de procesos. |

## 2026-12-14 · Cancelación y devoluciones en el panel: visibilidad y historial

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| Pendiente | Pedidos, arrepentimientos y devoluciones | Costaba identificar la cancelación, entender cómo registrar el cierre y consultar devoluciones hechas. | Acciones poco diferenciadas, confirmaciones del navegador, referencia sin ayuda y listado limitado a pendientes. | Cancelación destacada, diálogo accesible, ayuda de referencia e historial paginado por cierre. | Typecheck aprobado. Vitest, Playwright y build bloqueados por spawn EPERM. |

## 2026-12-14 · Correcciones de revisión

| Commit | Área | Problema detectado | Causa | Corrección | Verificación |
|---|---|---|---|---|---|
| Pendiente | Compra, Mercado Pago y administración | Instrucciones de doble pago, exposición del pedido por email, bloqueos indebidos, eventos mal procesados, alta sin permiso previo y listados incompletos. | Controles de medio, estado, permiso, firma y paginación insuficientes. | C-01/02/03/05/06/07/09/10/12/13/14/15. Aviso genérico, conciliación y contracargos por pago, permiso antes de Auth y lecturas por lotes. | Typecheck local. Pendientes suites, build, staging y QA cruzado con otra cuenta. |
| Pendiente | Checkout, facturación y correo | C-11 permitía solicitar A con DNI. Faltaba distinguir caja y pedidos sin facturar. | Validación fiscal genérica y ausencia de resolución manual. | Factura A con CUIT verificado, razón y condición. Control auditado, resumen por cobro, idioma español y capitalización del saludo. | Typecheck local. Pendientes Vitest, pgTAP, Playwright y homologación autorizada. |
| Pendiente | Cumplimiento legal R1–R11 | Faltaban textos, datos del proveedor, canales de reclamo, netos y transparencia fiscal. | Alcance legal relevado el 14/12/2026. | Borradores, pie y primer acceso móvil, libro privado con calendario y constancias, precios netos, correo de compra e impresión B. | Typecheck local aprobado. Pendientes suites, QA cruzado, cotejo de feriados y validación jurídica y contable. |

## 2026-12-14 · cumplimiento-legal · correcciones del QA cruzado (vuelta 1)

- Libro de quejas: límite de 3 presentaciones por hora por email, teléfono o documento y 30 por origen, antes de guardar.
- Comprobante: condición frente al IVA real del receptor (exento), datos del emisor congelados al emitir
  (`issuer_snapshot`), formato alineado a una factura B real emitida por ARCA.
- Precios: se muestran centavos cuando el precio los tiene; el precio sin impuestos usa el mismo formato.
- Migración `20261215165000_qa_legal.sql`.

### 2026-12-21 · admin-sin-configuracion · `95481df`
- **Problema:** C:/Program Files/Git/admin responde 500 cuando faltan las variables de Supabase (e2e-sin-configuracion), en vez del mensaje amigable
- **Causa:** `app/admin/(panel)/layout.tsx` llamaba a `exigirAdmin()`, que ante un estado `error` (sin variables de Supabase o falla transitoria) lanza `ErrorVerificacionAcceso`. Ese error se mostraba con `app/admin/error.tsx`, pero un error lanzado durante el render del servidor hace que Next responda HTTP 500, aunque el cuerpo traiga el mensaje amigable. El proxy no era la causa (deja pasar sin configuración). `/admin/login` no fallaba porque renderiza el mensaje en lugar de lanzar.
- **Corrección:** El armazón del panel consulta `obtenerContextoAdmin()` (cacheado por request) y, si el estado es `error`, renderiza el nuevo componente `ErrorPanelAdmin` (mismo mensaje y título que `error.tsx`, con enlace "Reintentar" a `/admin`) en vez de lanzar; no renderiza la página. Las páginas, las acciones y `error.tsx` no cambian (las guardas siguen igual; una navegación en el cliente que falle sigue yendo a `error.tsx`).
- **Archivos:** - `app/admin/(panel)/layout.tsx` (modificado) - `components/admin/ErrorPanelAdmin.tsx` (nuevo) - `tests/unit/admin-sin-configuracion.test.ts` (nuevo)
- **Verificación:** - Unitario nuevo `admin-sin-configuracion.test.ts`: falló antes del cambio (el layout lanzaba) y pasa después (2/2). - E2E `sin-configuracion.spec.ts` en copia limpia sin `.env*` (build + `next start`, `E2E_SIN_CONFIG=1`): antes `/admin` respondía 500 (12/13 pasaban); después 13/13. - `typecheck` sin errores; `pnpm test` 111 archivos / 1094 tests OK. - E2E normales del panel (admin-acceso, admin-seguridad, admin-gestion): NO EJECUTADOS, el worktree no tiene `.env.local` (no se copia ni se lee) y la guarda exige Supabase local. · Regresión completa OK (33 tandas) · QA cruzado: codex/cuenta-1, apto (Causa raíz correcta, guardas intactas; typecheck y 1094 unit OK)

### 2026-12-22 · timeouts-tests-escaneo · `ecabc66`
- **Problema:** Tests unitarios que recorren todo el repo superan el límite de 5 s con la máquina cargada y dan fallas falsas en la regresión
- **Causa:** Vitest usa 5 s por test por defecto. Varios tests (tokens.test.ts, migraciones-y-build.test.ts) leen todos los archivos del repo para controlar reglas de AGENTS.md; con la máquina cargada (E2E y Supabase en Docker) tardan más de 5 s aunque el control pase. En la regresión del 21-22/12/2026 fallaron por TestTimeoutError y al repetirlos pasaron.
- **Corrección:** Se sube testTimeout a 30 s en vitest.config.mts. Es un techo: no cambia qué se controla ni hace pasar un test que falle por aserción; solo evita fallas falsas por lentitud. Se eligió la configuración global porque los tests de escaneo están repartidos en varios archivos.
- **Archivos:** - vitest.config.mts
- **Verificación:** - Antes: regresión 21/12 y 22/12 con TestTimeoutError en tokens.test.ts y migraciones-y-build.test.ts (5000 ms). - Después: typecheck OK; 1094/1094 unitarios OK; regresión completa sobre el commit. · Regresión completa OK (33 tandas) · QA cruzado: codex/cuenta-2, apto (Solo sube el límite de Vitest; ningún control desactivado)

### 2026-12-22 · teclado-tapa-campos-mobile · `6816e6e`
- **Problema:** En mobile, al abrir el teclado en el checkout, la barra Confirmar pedido y la navegación inferior suben sobre el teclado y tapan el campo que se está completando
- **Causa:** NavegacionInferior desplazaba las dos barras fijas con `bottom: innerHeight - visualViewport.height - visualViewport.offsetTop`. En Safari de iOS `innerHeight` no acompaña al teclado ni a la barra del navegador, así que las barras quedaban flotando ~100 px por encima del teclado. iOS ubica el campo enfocado justo sobre el teclado: el campo quedaba debajo de las barras (acción con texto legal + accesos, ~190 px) y detrás de la píldora de dirección. La emulación de Chrome no reproduce el teclado virtual; la QA de experiencia-mobile lo había dejado pendiente en dispositivo real (qa.md, CA-06).
- **Corrección:** - Con el teclado abierto (medido por visualViewport, o foco en un campo de texto en pantalla táctil) NavegacionInferior marca `body[data-teclado="abierto"]` y publica `--fondo-visible = visualViewport.offsetTop + visualViewport.height`. - CSS: en ese estado se oculta la barra de accesos y la barra de acción se ubica con `top: var(--fondo-visible); transform: translateY(-100%)`, apoyada en el borde inferior de lo visible sin depender de `innerHeight`. - Después de medir, si el campo en edición quedó debajo de la barra de acción, se desplaza la página lo justo para dejarlo arriba (iOS no respeta `scroll-margin` al enfocar). - Al cerrar el teclado o salir del campo se quita la marca y todo vuelve a la posición normal. - Se elimina la variable `--teclado-offset`.
- **Archivos:** - components/store/NavegacionInferior.tsx - app/globals.css - tests/e2e/experiencia-mobile.spec.ts
- **Verificación:** - Antes: capturas del IA Maker en iPhone (22/12/2026, preview rehacer) con el campo tapado por las barras. - E2E mobile (Pixel 7, táctil): con foco en Email se marca el teclado abierto, la barra de accesos se oculta, total y botón visibles, el campo queda por encima de la barra; al salir del campo vuelve la barra de accesos. Tanda e2e-mobile-chromium OK (commit abf318a). - Typecheck OK. - 22/12: el IA Maker lo probó en iPhone sobre la preview de la rama: funciona, aprobado para esta versión (dice que no lo termina de convencer; mejora posible después del lanzamiento). - QA cruzado 1 (Codex): NO APTO. H1 `offsetParent` es null en elementos fixed, así que no se medía la barra; H2 cuadros rAF sin cancelar; H3 el E2E no forzaba un campo tapado. Corregido en 6816e6e: medición por getClientRects, cancelación de todos los cuadros, readonly/inputmode=none excluidos, E2E con viewport de 480 px y campo que arranca debajo de la barra. Se verificó que ese E2E FALLA con el código anterior (offsetParent) y PASA con la corrección. - QA cruzado 2 (Codex cuenta 1): APTO (qa.md). Regresión completa 33/33 OK sobre 6816e6e. · Regresión completa OK (33 tandas) · QA cruzado: codex/cuenta-1, apto
