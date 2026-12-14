# Feature: Cumplimiento legal de la tienda online (cumplimiento-legal)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-14  
Última actualización: 2026-12-14

Estado de implementación (revisión 2026-12-14): Integrada en `rehacer` por `eeaeb4e`, con correcciones de QA, límite de altas y emisor congelado (`037dd12`, `62043a6`). Textos jurídicos, datos reales, Data Fiscal, AAIP, conformidad contable y cotejo anual siguen sujetos a pasos humanos de producción. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

El alcance aprobado que sigue conserva el contexto de su relevamiento; las referencias a «hoy» describen ese momento.

## Resumen

Incorporar a la tienda y al panel lo que la normativa argentina y de la Ciudad de Buenos Aires exige a una tienda online,
según el relevamiento `libreriablanco-docs/revisiones/2026-12-14-requisitos-legales.md` (fuentes oficiales; no es
asesoramiento legal). Los textos legales se redactan como borrador para validación de un abogado y los datos del comercio
se cargan desde el panel (con valores "(ejemplo)" hasta que la librería los provea).

## Problema

Hoy el sitio no tiene política de privacidad, términos y condiciones, identificación del proveedor, enlaces de reclamos,
libro de quejas, Data Fiscal ni la leyenda de precio sin impuestos nacionales; el botón de arrepentimiento necesita
ajustes por la Disposición 954/2025; el comprobante B no tiene la leyenda de transparencia fiscal.

## Objetivo

Que la tienda cumpla los requisitos obligatorios antes del pase a producción, sin agregar pasos innecesarios al comprador.

## Requerimientos (decididos por el IA Maker el 2026-12-14)

1. **Términos y condiciones**: página pública con borrador (condiciones de venta, retiro, medios de pago, arrepentimiento,
   precio único del libro, contacto). Enlace en pie, checkout y mail de confirmación.
2. **Política de privacidad**: página pública con borrador (responsable, finalidad, datos, destinatarios y proveedores
   fuera de Argentina, derechos de acceso/rectificación/supresión con canal y plazos, leyenda de la AAIP — Res. AAIP
   14/2018 —, cookies/almacenamiento local, inscripción en el registro cuando exista).
3. **Aceptación sin casilla**: texto debajo de "Confirmar pedido": «Al confirmar aceptás los Términos y condiciones y la
   Política de privacidad», con enlaces; más un aviso corto de privacidad junto al formulario. Sin checkbox (decisión
   del IA Maker; se puede agregar si el abogado lo pide).
4. **Identificación del proveedor** (Res. SCI 270/2020): pie con razón social, CUIT, domicilio y contacto; editable en
   Panel → Configuración (valores "(ejemplo)" hasta tener los reales).
5. **Enlaces de reclamos**: Ventanilla Única Federal (Res. SCI 274/2021, texto «Defensa de las y los Consumidores. Para
   reclamos Ingrese aquí»), Defensa al Consumidor de la Ciudad (Ley CABA 2.244) y **libro de quejas on-line** en la home
   (Ley CABA 2.247 texto Ley 6.779: formulario, acuse automático por mail con copia, respuesta ≤ 15 días hábiles, registro
   en el panel).
6. **Data Fiscal** (RG 1415/2003, texto RG 4042/2017): espacio para el código/logo que genera ARCA, configurable desde el
   panel; en staging, ejemplo.
7. **Precio sin impuestos nacionales** (Res. SIC 4/2025): debajo del precio final en tienda/ficha/carrito, con la leyenda
   «PRECIO SIN IMPUESTOS NACIONALES» y el neto según la alícuota del producto.
8. **Botón de arrepentimiento** (Disp. 954/2025 y 3/2026): texto exacto «BOTÓN DE ARREPENTIMIENTO», visible a simple
   vista desde la home (sin scroll ni menús, también en mobile), código de constancia también por mail, plazo de 10 días
   corridos contado desde la entrega/retiro cuando sea posterior a la compra.
9. **Atención al consumidor** (Disp. 954/2025 art. 6): contacto con área responsable y horario.
10. **Mail de confirmación**: enlaces a Términos y al Botón de arrepentimiento.
11. **Factura B**: leyenda «Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)» e IVA contenido en el comprobante
    imprimible, contrastado con una factura real de la librería (la provee el IA Maker).

## Fuera del sitio (tareas de la librería, no de desarrollo)

- Inscripción de la base de clientes en el Registro Nacional de Bases de Datos (AAIP, trámite TAD).
- Generar el Data Fiscal en ARCA y proveer razón social, CUIT y domicilio legal.
- Revisión de los textos legales por un abogado y de las leyendas fiscales por el contador.
- Revisar acuerdos de tratamiento de datos (DPA) de Supabase, Vercel y Resend.
- Ley 25.542 (precio único del libro): tenerla presente al cargar ofertas sobre libros.

## Criterios de aceptación (borrador)

- Cada requisito 1-11 visible y probado (unit/E2E), incluido mobile; textos editables donde se indica.
- Sin pasos adicionales en el checkout más allá del texto de aceptación.
- Sin regresiones; QA cruzado; registro de cambios.

## Preguntas pendientes

Ninguna funcional al crear el task; el explorador puede plantear técnicas.

## Decisiones aprobadas

Aprobadas por el IA Maker el 2026-12-14 en el chat: alcance 1-11; sin casilla (texto de aceptación); Data Fiscal y datos
del comercio de ejemplo y configurables; contrastar la leyenda fiscal con una factura real que pide el IA Maker.
