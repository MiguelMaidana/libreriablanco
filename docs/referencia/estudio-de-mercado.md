# Estudio de mercado: cómo vender mejor online una librería escolar y comercial en Argentina

**Fecha:** diciembre 2026
**Alcance:** librería de barrio, rubro escolar y comercial (papelería), con local en CABA (Sucursal Murguiondo). Vende cuadernos, artículos de escritura, papelería y resmas, arte, mochilas y cartucheras, agendas, carpetas y repuestos. Los libros son una categoría menor. Hoy ya trabaja con envíos y retiro en local, cobra por transferencia y en efectivo y atiende por WhatsApp.
**Método:** búsqueda web en fuentes públicas (prensa, cámaras, documentación oficial de ARCA, Mercado Pago, Tiendanube y Mercado Libre). Las fuentes numeradas se listan al final.

> **Cómo leer los datos.** En Argentina las tarifas (comisiones, planes, envíos, topes de monotributo) cambian varias veces por año. El documento marca cada cifra así:
> - **[verificado]**: está en una fuente oficial o en varias fuentes coincidentes.
> - **[estimado]**: sale de fuentes secundarias o hay discrepancias entre fuentes.
> - **[no verificado]**: no encontré confirmación. Hay que validarlo antes de usarlo para decidir.

---

## 0. Resumen ejecutivo

1. **El contexto de consumo es malo, pero el canal online crece.** Según la cámara sectorial, en la temporada escolar las librerías vendieron hasta 40% menos en unidades. Las familias reutilizan útiles (33% de los hogares) y financian en cuotas (12%). El e-commerce argentino, en cambio, creció 55–60% nominal en 2025, con inflación de 31% [1][2][3][17].
2. **La competencia por precio en útiles es durísima.** Compiten los mayoristas de Once (hasta 40% más baratos por unidad), los hipermercados (Coto con hasta 40% off y cuotas), Mercado Libre y cadenas como ALOT (ex Staples) o Woopy. Una librería de barrio no gana por precio [5][6][7].
3. **Gana por conveniencia y servicio:** listas de útiles por colegio de la zona, "te armamos la lista" por WhatsApp, kits, retiro en local o entrega en el día en el barrio, y ventas a oficinas (B2B) con factura A y cuenta corriente.
4. **La estacionalidad manda.** El pico es de enero a marzo (vuelta a clases), con un segundo pico más chico en julio y agosto (receso invernal y Día del Niño). La tienda y el stock tienen que estar listos en **diciembre o enero**. B2B y oficina aportan la demanda estable el resto del año.
5. **Plataforma.** Para el MVP conviene Tiendanube, con costo bajo y logística y pagos integrados, o un desarrollo propio liviano si el objetivo de fondo es integrar stock con el local y facturar con ARCA. Mercado Libre sirve como canal complementario para captar demanda, no como canal principal: cobra 12–15% más costos fijos [8][9].
6. **Pagos.** Mercado Pago (Checkout Pro para arrancar), más transferencia con descuento, que en Argentina es legal y muy usado: las transferencias desde billeteras ya son el 20% de las ventas online. Las cuotas son clave en mochilas y en tickets altos [3][10].
7. **Fiscalidad.** Los útiles pagan IVA 21%; los libros están exentos (art. 7 de la Ley de IVA). Si se apunta a empresas, ser responsable inscripto (factura A) es una ventaja competitiva real. Siendo monotributista solo se puede emitir factura C, que no le da crédito fiscal al cliente [11][12][13].

---

## 1. Tamaño y tendencias del mercado

### 1.1 Rubro librería escolar y comercial

| Indicador | Dato | Fuente / estado |
|---|---|---|
| Caída de ventas en librerías y papelerías, temporada escolar | "Vendemos un 40% menos en unidades y un 70% menos en plata" (Gustavo Fernández, presidente de la Cámara de Librerías, Papelerías y Afines) | [4] **[estimado]**: declaración de la cámara, fecha de la nota poco clara |
| Ventas minoristas pyme, febrero 2026 (CAME) | −5,6% interanual; +2,6% mensual, impulsado por el inicio de clases | [1] **[verificado]** en prensa |
| Comportamiento del hogar, vuelta a clases 2026 (Kantar) | 33% reutilizó útiles; 12% financió en cuotas | [1] **[estimado]** |
| Librerías, Día del Niño 2026 (CAME) | Ventas −1,8% interanual; ticket promedio $38.279 | [1] **[estimado]** |
| Canasta escolar primaria 2026 (Focus Market, 20 productos) | $63.636 (+12% interanual, por debajo de la inflación) | [5] **[verificado]** en varias notas |
| Canasta escolar primaria 2026 (Naranja X, combo básico) | $118.863 (+12%) | [5] |
| Canasta escolar primaria 2026 (Ecosur, promedio) | $277.405 (versión ahorro: $194.748) | [6] |
| Canasta CABA (33 productos de librería) | $130.060 en 2026, contra $91.063 en 2025 | [5] |

**Lectura:**
- Los precios de los útiles subieron menos que la inflación. Hay más oferta importada y stocks altos. Los márgenes se comprimen y el ticket real cae.
- Lo que más subió (Ecosur, enero 2026): resaltadores (+56%), juegos de geometría (+50%), lápices de colores (+42%) y gomas (+39%). Lo que menos subió: cuadernos tapa dura (+15%) y mochilas con carro (+27%) [6].
- Las cifras de canasta no son comparables entre sí porque cambian la cantidad de ítems, las marcas y la zona. Sirven como orden de magnitud: una lista de primaria ronda los **$65.000 a $280.000 por chico** según calidad, sin contar la mochila premium. **[estimado]**
- **Cámaras del sector.** No encontré información pública actualizada de "CAPLA" con ese nombre **[no verificado]**. La entidad que aparece en prensa es la *Cámara de Librerías, Papelerías y Afines* [4]. Para el canal de libros están la CAL, la CAP y FALPA, que nuclea a las librerías de libros.

### 1.2 E-commerce en Argentina (contexto)

- Según CACE/Kantar, la facturación de 2025 fue de **$34 a $35,3 billones**, entre +55% y +60% nominal, con 31% de inflación. Hubo 253 millones de órdenes (+3%) y 645 millones de unidades (+28%). Los compradores llegan a 25,1 millones [2][3]. **[verificado]**, aunque hay dos versiones del número total (preliminar y final).
- **8 de cada 10** compradores miran las cuotas antes de comprar. Las **transferencias desde billeteras** pasaron del 8% al 20% de las ventas online en un año [3].
- Crece la compra al exterior (Temu, Shein): 7 de cada 10 compradores online compraron afuera por primera vez [3]. Esto pega en mochilas y cartucheras con licencia, y en artículos de arte baratos.

### 1.3 Categoría libros (breve)

- En 2025, según la CAL, se registraron 36.942 títulos (+17%), pero la tirada cayó 34%, a 34,6 millones de ejemplares, por el fin de las compras estatales [14].
- Las ventas en librerías cayeron entre 10% y 20% interanual a comienzos de 2026 [15]. FALPA declaró la "emergencia librera" en septiembre de 2026: la facturación real cayó 41,5% entre 2023 y 2026 [16].
- **Ley 25.542 (precio uniforme del libro).** El editor o importador fija el precio de venta al público y el minorista no puede venderlo por debajo, salvo las excepciones de la ley. **Aplica solo a los libros.** En la práctica, la tienda no puede usar los libros como gancho de descuento, y el "10% por transferencia" del resto del catálogo **no debería aplicarse a libros**. Hay que confirmar el margen de excepción con un asesor [18]. A julio de 2026 el Gobierno impulsaba un proyecto para derogarla (tercer intento). No encontré confirmación de que se haya sancionado **[no verificado al 12/2026]** [19].
- **IVA.** La venta de libros está exenta (art. 7, inc. a, Ley de IVA) [12].

---

## 2. Canales de venta

### 2.1 Comparativa

| Canal | Costo aproximado | A favor | En contra |
|---|---|---|---|
| **Tienda propia en Tiendanube** | Plan Inicial gratis; Esencial $27.999/mes; Impulso $79.999/mes; Escala $244.999/mes. Más 2% / 1% / 0,7% por transacción si no se usa Pago Nube (con Pago Nube es 0%). Más la comisión del medio de pago [8] **[verificado, ajuste trimestral]** | Sale en días. Trae envíos integrados, Mercado Pago, variantes y **tablas de precios mayoristas desde el plan Impulso** (útil para B2B) | Cuesta integrar listas por colegio y stock con el sistema del local. El costo crece con el plan |
| **Shopify** | Planes en USD más comisión si no se usa su pasarela **[no verificado]** | Ecosistema grande | Pagos y logística locales menos integrados que en Tiendanube. Costo en dólares |
| **Desarrollo propio** (por ejemplo Next.js con Mercado Pago y ARCA) | Desarrollo inicial más hosting (bajo) | Control total: listas por colegio, integración con el stock del local, facturación ARCA automática, B2B a medida | Más tiempo hasta salir. Requiere mantenimiento |
| **Mercado Libre** | Comisión de alrededor de 12–15% (Clásica) en librería y oficina **[estimado]**, más un costo fijo por unidad en productos baratos y un costo por ofrecer cuotas. Envío gratis obligatorio desde unos $33.000 [9] **[estimado]**. Hubo cambios de tarifas desde el 1/9/2026 | Mucho tráfico. Flex permite entrega en el día en CABA y GBA [20] | **El costo fijo se come el margen en ítems de $1.000 a $5.000** (lápices, gomas). Hay que competir con mayoristas. El cliente es de ML, no de la librería |
| **Instagram + WhatsApp** | Gratis (más pauta opcional) | Es el canal real de la librería de barrio: "mandame la lista y te la cotizo" | No escala sin herramientas: catálogo, carrito y link de pago |
| **Venta B2B directa** (oficinas, consultorios, colegios) | Tiempo comercial | Demanda recurrente todo el año, menos estacional | Requiere factura A, cuenta corriente y precios por volumen |

### 2.2 Recomendación de mix

- **Canal principal: tienda propia**, con link a WhatsApp en todas las páginas. La tienda es el "catálogo vivo" que se comparte por WhatsApp e Instagram.
- **Mercado Libre, solo para algunos productos:** kits y combos de ticket medio o alto, mochilas y resmas por caja. Así se evita que el costo fijo destruya el margen en productos sueltos baratos.
- **B2B como segunda línea de ingresos**, con lista de precios mayorista y pedido recurrente (resmas, tóner y artículos de oficina).

---

## 3. Competidores y referentes

### 3.1 Mapa competitivo (CABA / AMBA)

| Competidor | Tipo | Qué hace bien | Fuente |
|---|---|---|---|
| **Librería Saturno** (San Nicolás) | Librería con web | **Listas de útiles por colegio y grado de CABA** cargadas en la web | [7] |
| **Casa Abe** (Villa Crespo / Once) | Librería con tienda online | **Cotiza la lista que le mandás en 24 h** | [7] |
| **ALOT (ex Staples / Officenet)** | Cadena (11 locales) | Vouchers escolares, descuentos por cantidad, **sección "Colegios" con listas precargadas por grado, institución y barrio** (de la época Staples), foco B2B. La operación local cambió de manos en 2026 | [7][21][22] |
| **Woopy** | Cadena (5 locales en CABA) | **Sets escolares** exclusivos, productos con licencia (Disney, Harry Potter), app propia, promociones bancarias | [7] |
| **Librería Constitución** | Minorista y mayorista | **10% de descuento con efectivo o transferencia**, envíos a todo el país, cotización por WhatsApp | [7] |
| **Teorema** (Palermo) | Arte y librería | 3 cuotas sin interés, envíos nacionales, foco en arte | [7] |
| **Tienda de Útiles** (Almagro) | Minorista y mayorista | Envío a domicilio o retiro, foco en primaria | [7] |
| **Las Flores** (Once) | Mayorista | Pedido online con mínimo de $250.000 | [7] |
| **Mayoristas de Once** | Mayoristas | Precio: hasta 40% menos por unidad. Compras grupales de familias | [6] |
| **Hipermercados (Coto, Carrefour, etc.)** | Supermercados | Hasta 40% off en vuelta a clases, cuotas sin interés, reintegros bancarios | [6] |
| **Mercado Libre** (tiendas de librería y combos) | Marketplace | Combos escolares armados, envío rápido | [9][23] |
| **Fravega, Megatone** | Retail de electro | Categoría de útiles con cuotas | [23] |

### 3.2 Lo que funciona en el rubro (buenas prácticas)

1. **Listas de útiles por colegio.** Es el diferencial más fuerte. Se cargan las listas de los colegios del barrio (Mataderos, Liniers, Villa Luro y alrededores de Murguiondo) y el cliente agrega la lista entera al carrito con un clic. Puede cambiar marcas (económica, intermedia o premium) o sacar lo que ya tiene. Esto último responde al 33% de hogares que reutiliza útiles.
2. **"Mandanos la lista".** El cliente sube la foto de la lista o la manda por WhatsApp y la librería devuelve el carrito armado como link de pago. Casa Abe lo hace en 24 h.
3. **Kits y combos** por nivel (jardín, primaria primer ciclo, secundaria), por actividad (arte, geometría) o de oficina (kit de escritorio). Suben el ticket y simplifican la decisión.
4. **Precio diferencial por transferencia o efectivo** (típicamente 10%), mostrado al lado del precio de lista [7]. La Res. 51-E/2017 exige el mismo precio en efectivo que con tarjeta en un pago. El descuento por transferencia se usa ampliamente, pero conviene validarlo con el contador o un abogado **[no verificado el encuadre exacto]** [24].
5. **Cuotas sin interés** en mochilas, cartucheras premium y kits completos. El costo se absorbe en el precio de lista o con una promo bancaria.
6. **Retiro en local en el día** ("comprá online y retirá en 2 horas") y **entrega en el barrio en el día**. Es la ventaja frente a ML y a los mayoristas de Once.
7. **Reserva y preventa de la lista en diciembre o enero**: se seña y se retira en febrero. Asegura la venta antes de que la familia vaya a Once o al súper.
8. **Vouchers o gift cards escolares**, como hace ALOT. Sirven para regalos y para empresas que dan beneficios a sus empleados.
9. **B2B para oficinas:** lista de precios por volumen, pedido recurrente mensual, factura A y cuenta corriente.
10. **Contenido en Instagram y TikTok:** "armamos la mochila de 1er grado", novedades de arte y agendas de temporada. Las agendas tienen su pico en noviembre y diciembre.

---

## 4. Medios de pago

### 4.1 Mercado Pago

| Opción | Qué es | Cuándo usarla |
|---|---|---|
| **Checkout Pro** | Pago **alojado por MP**: el comprador va a Mercado Pago y vuelve al sitio. Integración mínima. Admite tarjetas, dinero en cuenta y cuotas | **MVP.** Más rápido de integrar. Mucha gente ya tiene cuenta de MP, lo que da confianza y facilita la conversión [10] |
| **Checkout Bricks** | Componentes que se insertan **dentro del sitio** (Payment Brick, Wallet Brick, Status Screen). Más control visual. Requiere código | Fase 2, si se quiere un checkout sin salir del sitio [10] |
| **Checkout API / Transparente** | Control total, más complejidad y más carga de seguridad | No hace falta para este caso |
| **Link de pago / QR** | Sin integración | Para las ventas por WhatsApp y en el local, desde el día 1 |

**Comisiones aproximadas en cobros online (Argentina) [estimado: no se pudo leer la tabla oficial vigente; confirmar en "Costos" de MP]:**

| Plazo de acreditación | Comisión aproximada (+ IVA) |
|---|---|
| Al instante | ~6,29–6,49% |
| 10 días | ~4,29–4,49% |
| 18 días | ~3,39% |
| 35 días | ~1,49% |
| 70 días | ~0% |

Fuentes: [25][26][27]. Las **cuotas sin interés** tienen un costo adicional para el vendedor que depende de la cantidad de cuotas. Hay que simularlo en el panel.

**Recomendaciones de pago:**
- **Transferencia** (alias/CBU o billetera) con descuento visible, alrededor del 10%. Es el medio más barato y en Argentina ya pesa el 20% del e-commerce [3]. Conviene conciliar automáticamente (fase 2) o pedir el comprobante.
- **Efectivo:** solo en el retiro en local.
- **MP a 10 o 18 días** como equilibrio entre costo y caja, en lugar de "al instante".
- **Alternativas para comparar:** Pago Nube (si se usa Tiendanube, 3,29–3,50% + IVA según plan y plazo [8]), Modo, Ualá Bis, Getnet y Payway **[no verificado comparativamente]**.

---

## 5. Logística

### 5.1 Opciones

| Opción | Uso típico | Costo y comentario |
|---|---|---|
| **Retiro en local (Murguiondo)** | Es la principal en temporada escolar | $0. Genera visitas y venta adicional en el local. Hay que ofrecer "listo para retirar en X horas" |
| **Moto o mensajería propia o tercerizada en el barrio** | Entrega en el día en un radio de 3 a 5 km | Tarifa fija por zona, por ejemplo zona 1 y zona 2 **[estimado: definir con proveedor]** |
| **Operadores de última milla en AMBA**: Moova, Treggo, Rapiboy, Delegamas, Pickit (red de retiro en comercios, de OCASA) | Entrega en el día o en 24 h en CABA y GBA | Por envío, según zona. Integrables con Tiendanube [28][29] |
| **Andreani, OCA, Correo Argentino** | Interior y AMBA lejano | Envío a sucursal o punto de retiro es siempre más barato que a domicilio [29]. Hay comparadores online con tarifa en vivo |
| **Envío Nube** (Tiendanube) | Si se usa Tiendanube | Integra varios operadores con tarifas negociadas **[no verificado]** |
| **Mercado Envíos Flex** | Solo para ventas por ML | La librería entrega con su propia logística el mismo día y ML bonifica parte del costo según zona. Las bonificaciones cambiaron desde el 1/9/2026 [20] |

### 5.2 Peso y volumen

- **Las resmas pesan alrededor de 2,3–2,5 kg cada una [estimado]**: una caja de 5 o 10 resmas encarece mucho el envío por correo. Para resmas conviene envío propio en el barrio o retiro, o fijar un precio de envío específico.
- Mochilas y kits completos ocupan mucho volumen, así que el **peso volumétrico** importa.
- **Umbral de envío gratis.** Como referencia, ML exige envío gratis desde unos $33.000 [9]. Para una tienda propia en CABA tiene sentido un **umbral cercano al ticket de una lista escolar** (por ejemplo $60.000–$80.000) **solo en la zona cercana**, con tarifa plana para el resto del AMBA **[estimado: recalcular con el margen real]**.
- La última milla puede ser hasta el 50% del costo logístico, y el envío pesa entre 8% y 15% del costo de una venta online [28].

---

## 6. Obligaciones fiscales y legales

### 6.1 Condición frente a IVA y tipo de factura

| Situación | Qué factura emite | Implicancia |
|---|---|---|
| **Monotributista** | **Factura C** a todos, empresas incluidas | Simple, pero **la empresa cliente no computa crédito fiscal de IVA**, y eso desalienta el B2B. Hay topes anuales de facturación: en diciembre de 2026 la categoría A llega hasta ~$12 millones y la K hasta ~$95–110 millones **[estimado, ARCA actualiza semestralmente]** [13] |
| **Responsable inscripto (RI)** | **Factura A** a otros RI (empresas, consultorios con CUIT RI); **factura B** a consumidores finales, monotributistas y exentos | Discrimina IVA 21% en la factura A. Es la condición necesaria para competir en B2B de oficina [11] |

- **Alícuotas.** Útiles, papelería, mochilas y arte pagan **IVA general del 21%**. Los **libros están exentos** (art. 7, inc. a, Ley de IVA) [12]. Un RI que vende ambas cosas emite comprobantes con renglones gravados y exentos, y debe prorratear el crédito fiscal. Las librerías reclaman justamente no poder recuperar el IVA de su eslabón [16][30].
- **Ingresos Brutos CABA:** régimen simplificado si es monotributista, o general / Convenio Multilateral si vende a otras provincias. Conviene revisarlo con el contador **[no detallado en este estudio]**.
- **Percepciones y retenciones:** Mercado Pago y los bancos aplican retenciones de IIBB e IVA según el padrón. Esto impacta la caja **[a validar con contador]**.

### 6.2 Facturación electrónica con ARCA (ex AFIP)

- **Web service WSFEv1** (RG 4291): emite comprobantes A, B, C y M sin detalle de ítems y obtiene el **CAE**. Códigos: 1 = Factura A, 6 = Factura B, 11 = Factura C [11][31].
- Requiere **certificado digital** (clave fiscal, "Administración de certificados digitales"), **WSAA** para autenticarse y un **punto de venta** de tipo "web services". ARCA tiene homologación (testing) y producción [11].
- Si se necesita detallar ítems (por ejemplo códigos de producto en el comprobante), existe **WSMTXCA** [11].
- **Opciones de implementación:**
  - Facturador de terceros integrado a Tiendanube (apps como Facturante, Contabilium o Xubio) **[no verificado precio ni integración actual]**.
  - Librerías open source (por ejemplo `pyafipws` [32], y equivalentes en Node o PHP) dentro de un desarrollo propio.

### 6.3 Defensa del consumidor (tienda online)

- **Botón de arrepentimiento** visible desde el primer acceso y sin registro previo. Permite revocar la compra dentro de los **10 días corridos** (Disp. 954/2025, precisada por la Disp. 3/2026, que admite validar la identidad) [33].
- **Precios transparentes:** precio de contado; si se muestran cuotas, cantidad, monto, CFT y precio de contado [24].
- Datos del vendedor (razón social, CUIT), términos y condiciones y política de cambios y devoluciones.
- Ley 25.326 de protección de datos personales: política de privacidad y consentimiento para el newsletter.

---

## 7. Funcionalidades recomendadas

### 7.1 Tienda (frente)

| Funcionalidad | Por qué importa en este rubro | Prioridad |
|---|---|---|
| Catálogo por categoría (escolar, escritura, papelería, arte, mochilas, agendas, carpetas y repuestos, libros) con **filtros por marca, color, tamaño y nivel escolar** | El cliente busca "cuaderno Rivadavia ABC tapa dura" | MVP |
| **Variantes de producto** (color, rayado, cuadriculado o liso, cantidad de hojas, tamaño N°3 / A4 / oficio) con stock por variante | Es central en cuadernos, repuestos, carpetas y mochilas | MVP |
| **Búsqueda rápida** por nombre, marca y **código EAN** (para B2B y repetición de compras) | Tolerancia a errores ("rivadabia") | MVP |
| **Listas de útiles por colegio y grado**, con "agregar toda la lista", elegir gama (económica, intermedia o premium) y quitar ítems | Diferencial número uno frente a ML y Once | MVP (versión simple: listas armadas a mano para 5 a 10 colegios cercanos) |
| **"Subí tu lista"** (foto o PDF) o botón de WhatsApp para cotizar | Captura a quien no tiene lista cargada | MVP |
| Kits y combos | Más ticket y decisión simple | MVP |
| Precio de lista y precio con transferencia visibles; cuotas con CFT | Lo exige la norma y convierte mejor | MVP |
| Checkout: retiro en local, envío en el barrio o envío nacional; Mercado Pago o transferencia | Así trabaja hoy la librería | MVP |
| Estado del pedido y aviso por WhatsApp o email ("listo para retirar") | Baja las consultas | MVP |
| Botón de arrepentimiento, T&C, privacidad | Obligación legal | MVP |
| **Cuenta B2B**: lista de precios mayorista, pedido recurrente, datos fiscales para factura A, recompra de pedidos anteriores | Ingreso estable todo el año | Fase 2 |
| Wishlist y "avisame cuando llegue" | Útil en arte, agendas y licencias | Fase 2 |
| Reseñas de productos | Ayuda en mochilas y arte | Fase 2 |
| Newsletter y segmentación (familias o empresas) | Campaña de vuelta a clases y agendas | Fase 2 |
| Gift cards y vouchers escolares | Regalos y beneficios corporativos | Fase 2 |
| Preventa y seña de listas (diciembre a febrero) | Asegura la venta temprana | Fase 2 (o MVP si llega a la temporada 2027) |
| Libros: ficha con ISBN, autor y editorial; precio fijo sin descuento (Ley 25.542) | Categoría menor, pero con regla especial | MVP básico |
| **SEO local**: "librería en Mataderos / Liniers", páginas de cada colegio ("lista de útiles Escuela N° X 2027"), Google Business Profile | Captura búsquedas de temporada con baja competencia | MVP (perfil de Google) / Fase 2 (páginas por colegio) |

### 7.2 Backoffice

| Funcionalidad | Detalle | Prioridad |
|---|---|---|
| Alta de productos con **código EAN**, marca, categoría, variantes, fotos y peso y dimensiones | El lector de código de barras del local sirve también para dar de alta | MVP |
| **Carga y actualización masiva por planilla** (Excel o CSV) | Imprescindible con miles de SKUs y listas de precios de distribuidores | MVP |
| **Actualización masiva de precios** por % (por marca, categoría o proveedor), redondeo y precio de transferencia calculado | La inflación obliga a ajustar seguido | MVP |
| **Stock único compartido entre local y web** (o sincronizado), con reserva al confirmar el pedido | Evita vender lo que no hay. Es crítico en temporada | MVP (aunque sea con un proceso de sincronización diario) / Fase 2 (tiempo real con el POS) |
| Gestión de pedidos: estados (pagado, preparando, listo para retirar, enviado, entregado), picking por lista, etiquetas de envío | Ordena la temporada pico | MVP |
| Editor de **listas por colegio** (copiar la lista del año anterior y editarla) | Mantenimiento año a año | MVP |
| Clientes y empresas: datos fiscales, condición frente a IVA, lista de precios asignada | Necesario para B2B y factura A | Fase 2 |
| **Facturación electrónica ARCA** automática al confirmar el pago (WSFEv1), con comprobante A, B o C según el cliente; ítems exentos para libros | Ahorra tiempo y errores | Fase 2 (en el MVP se puede facturar manualmente en el facturador de ARCA o con una app) |
| Reportes: ventas por día, categoría y canal; productos más vendidos; stock crítico; ventas por lista o colegio; margen | Para comprar mejor la próxima temporada | MVP básico / Fase 2 completo |
| Integración con Mercado Libre (publicaciones y stock) | Si se usa ML | Fase 2 |
| Usuarios y permisos (dueño, empleado) | Control | Fase 2 |

---

## 8. Recomendaciones priorizadas

### 8.1 MVP: tiene que estar online **antes de mediados de enero de 2027**

1. **Plataforma.** Elegir entre:
   - (a) **Tiendanube Esencial o Impulso**, si se prioriza salir rápido. Impulso trae una tabla de precios mayorista para B2B.
   - (b) **Desarrollo propio liviano**, si el objetivo de fondo es stock integrado, listas por colegio a medida y facturación ARCA. En ese caso, recortar el alcance para llegar a la temporada.
2. **Catálogo inicial acotado:** los 300 a 800 SKUs más vendidos en temporada (lo que aparece en las listas), con variantes, EAN y fotos. Carga por planilla.
3. **Listas de 5 a 10 colegios cercanos** al local, más el flujo "mandá tu lista por WhatsApp".
4. **Kits** por nivel, con 3 gamas de precio.
5. **Pagos:** Mercado Pago Checkout Pro (acreditación a 10 o 18 días) y transferencia con alrededor de 10% de descuento, excluyendo libros.
6. **Entrega:** retiro en local (prioridad), envío en el barrio con tarifa fija por zona y correo para el resto.
7. **Requisitos legales:** botón de arrepentimiento, T&C, precios transparentes, datos fiscales.
8. **Google Business Profile** con link a la tienda, catálogo de WhatsApp Business y reels de "armamos tu lista".
9. **Actualización masiva de precios** desde el día 1.

### 8.2 Fase 2 (de marzo a junio de 2027, fuera de temporada)

1. **B2B:** cuentas de empresa, listas de precios, recompra, factura A y evaluar el pase a **responsable inscripto** con el contador.
2. **Facturación ARCA automática** (WSFEv1) integrada a los pedidos.
3. **Sincronización de stock en tiempo real** con el POS o el sistema del local.
4. Páginas SEO por colegio y newsletter.
5. Preventa y seña de listas para la temporada 2028, a partir de noviembre.
6. Mercado Libre para kits, mochilas y resmas por caja, con stock sincronizado.
7. Checkout Bricks, reseñas, wishlist y gift cards.
8. Reportes de margen y de rotación para planificar compras.

### 8.3 Calendario comercial sugerido

| Mes | Foco |
|---|---|
| Noviembre–diciembre | Agendas, regalos, **preventa de listas**, carga de listas de colegios |
| Enero–marzo | **Temporada escolar** (pico): listas, kits, mochilas, retiro en el día |
| Abril–junio | B2B oficinas, reposición escolar, arte |
| Julio–agosto | Receso invernal y Día del Niño: arte, manualidades, licencias |
| Septiembre–octubre | B2B, Día del Maestro, Día de la Madre (papelería y regalo) |

---

## 9. Principales riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| **No llegar a la temporada escolar 2027** | Se pierde el 30–50% de la venta anual **[estimado]** | MVP recortado; salir con Tiendanube si el desarrollo propio no llega |
| **Competencia por precio** (Once, hipermercados, ML, Temu) | Margen bajo | No competir por precio. Competir por conveniencia: lista armada, retiro en el día, cercanía, B2B |
| **Desincronización de stock** local/web en el pico | Ventas canceladas y mala reputación | Stock de seguridad por SKU; ocultar productos con menos de N unidades; sincronizar con frecuencia |
| **Inflación y desactualización de precios** | Vender por debajo del costo de reposición | Actualización masiva por proveedor; revisión semanal en temporada |
| **Costos de pago y envío** que se comen el margen en tickets chicos | Pérdida en pedidos baratos | Compra mínima para envío; envío gratis solo con umbral y en la zona cercana; incentivar transferencia y retiro |
| **Encuadre fiscal** (monotributo frente a crecimiento y B2B) | Exclusión del monotributo o pérdida de clientes empresa | Planificar con el contador el pase a RI si se apunta a B2B |
| **Regulación cambiante** (Ley del libro, botón de arrepentimiento, comisiones de ML y MP) | Ajustes forzados | Revisión trimestral; parametrizar comisiones y reglas de descuento por categoría |
| **Carga operativa** (WhatsApp, armado de listas) | Cuello de botella en febrero | Respuestas rápidas, catálogo de WhatsApp, links de pago, armado anticipado de kits |
| **Fraude con tarjeta y contracargos** | Pérdidas | Usar Checkout Pro (MP gestiona el antifraude); validar los envíos de alto valor |

---

## 10. Datos que quedaron sin verificar (pendientes)

- Tabla oficial vigente de comisiones de Mercado Pago (la página de costos devolvió 403). Las cifras de este documento son de prensa y de terceros.
- Comisión exacta de Mercado Libre para la categoría librería y oficina, y costos fijos vigentes desde el 1/9/2026.
- Topes exactos del monotributo vigentes a diciembre de 2026 (las fuentes difieren).
- Existencia y datos de "CAPLA". La entidad citada en prensa es la Cámara de Librerías, Papelerías y Afines, y la fecha de su declaración no está clara.
- Estado legislativo de la derogación de la Ley 25.542 al cierre de 2026.
- Encuadre exacto del descuento por transferencia frente a la Res. 51-E/2017.
- Tarifas de los operadores de última milla en CABA (requieren cotización directa).

---

## Fuentes

1. Ventas minoristas pyme y temporada escolar 2026 (CAME, Kantar): https://www.cronista.com/economia-politica/ventas-minoristas-pyme-el-repunte-de-fin-de-febrero-no-alcanzo-para-levantar-un-sector-de-capa-caida ; https://www.baenegocios.com/amp/las-ventas-minoristas-de-las-pymes-volvieron-a-caer-en-febrero-1981/ ; https://www.ellitoral.com/economia/diadelnino2026-ventasminoristas-came-comercios-juguetes-descuentos_0_JQCpfgzvrg.html
2. CACE, estudio anual 2025: https://mercado.com.ar/tendencias/comercio-electronico-el-estudio-anual-de-cace-midio-34-033-238-millones-en-2025 ; https://mercado.com.ar/tendencias/cace-el-ecommerce-facturo-35-326-983-millones-en-2025-y-subio-60
3. Cuotas, billeteras y compras al exterior: https://www.perfil.com/noticias/amp/economia/cuotas-y-billeteras-las-claves-del-ecommerce-8-de-cada-10-argentinos-miran-la-financiacion-antes-de-comprar-a40.phtml ; https://www.infobae.com/economia/2026/03/17/comercio-electronico-7-de-cada-10-argentinos-compraron-online-en-el-exterior-por-primera-vez-en-los-ultimos-6-meses/
4. Cámara de Librerías, Papelerías y Afines (caída en unidades): https://www.unidiversidad.com.ar/papelerias-en-su-peor-epoca-y-sin-stock-para-el-otro-ciclo-lectivo ; https://www.elonce.com/uid-883081
5. Canasta escolar 2026: https://www.infobae.com/economia/2026/01/30/cuanto-cuesta-la-canasta-escolar-en-2026-y-cuales-fueron-los-utiles-que-mas-aumentaron/ ; https://www.ambito.com/economia/canasta-escolar-2026-los-utiles-subieron-12-interanual-debajo-la-inflacion-n6241115 ; https://www.naranjax.com/blog/precios-canasta-escolar-2026-cuanto-cuesta-la-vuelta-al-cole-este-ano ; https://www.canal26.com/economia/2026/02/14/vuelta-a-clases-mas-cara-cuanto-cuesta-la-canasta-escolar-para-2026-en-caba/
6. Ecosur (precios por ítem) y canales de compra (Once, hipermercados): https://www.infobae.com/economia/2026/02/04/cuanto-cuesta-llenar-la-mochila-con-utiles-escolares-para-el-inicio-de-clases/ ; https://www.iprofesional.com/economia/448695-ni-super-ni-libreria-truco-para-equipar-mochila-gastar-menos
7. Librerías de CABA para la vuelta al cole 2026 (Time Out): https://www.timeout.com/es/buenos-aires/vuelta-cole-regreso-clases-2026-libreria-utiles-escolares
8. Tiendanube, planes y costos por transacción (Argentina): https://www.tiendanube.com/planes-y-precios?c=AR ; https://ayuda.tiendanube.com/es_AR/123484-costos-por-transaccion/por-que-tiendanube-cobra-un-costo-por-transaccion ; https://www.tiendanube.com/blog/pago-nube-costos/
9. Comisiones y costos de Mercado Libre 2026 (fuentes secundarias): https://jaguarsheet.com/es/blog/comisiones-mercado-libre ; https://algoritmodigital.com.ar/nuevos-costos-mercado-libre-septiembre-2026/ ; https://www.iprofesional.com/impuestos/434603-lo-que-realmente-te-queda-tras-una-venta-de-medio-millon-de-pesos-en-mercado-libre
10. Mercado Pago, Checkout Pro, Bricks y API: https://www.mercadopago.com.ar/developers/es/docs/checkout-bricks/overview ; https://www.mercadopago.com.mx/blog/checkout-pro-api-bricks-mercado-pago
11. ARCA, web services de factura electrónica y clases de comprobantes: https://www.arca.gob.ar/ws/documentacion/ws-factura-electronica.asp ; https://www.afip.gob.ar/facturacion/regimen-general/comprobantes.asp ; https://www.afip.gob.ar/ws/documentacion/manuales/manual-desarrollador-ARCA-COMPG.pdf
12. Ley de IVA, art. 7 (exención de libros): https://archivo.consejo.org.ar/Bib_elect/BD_May/documentos/art7_leyIVA.htm ; https://www.afip.gob.ar/impresion-produccion-editorial/beneficio-impositivo/actividades-exentas.asp
13. Monotributo 2026 (topes y actualizaciones): https://www.iprofesional.com/impuestos/469210-monotributo-arca-cuanto-se-paga-en-diciembre-2026-y-nuevos-topes ; https://www.cronista.com/economia-politica/monotributo-2026-arca-fijo-hasta-cuanto-se-puede-facturar-en-cada-categoria
14. CAL, producción editorial 2025: https://chequeado.com/el-explicador/feria-del-libro-2026-se-publican-mas-titulos-pero-cae-fuerte-la-cantidad-de-ejemplares-impresos/ ; https://www.cadena3.com/noticia/sociedad/crecen-los-titulos-de-libros-en-argentina-pero-caen-las-tiradas-de-ejemplares_540981
15. Ventas de libros 2026: https://www.lanacion.com.ar/cultura/estiman-una-caida-en-las-ventas-de-libros-de-hasta-el-20-y-las-distribuidoras-tienen-problemas-para-nid19032026/
16. FALPA, emergencia librera (septiembre 2026): https://buenosairesherald.com/culture-ideas/argentine-bookshops-declare-bookselling-emergency ; https://www.tiempoar.com.ar/ta_article/libreria-desplome-de-venta-reclamo/
17. E-commerce frente a inflación 2025: https://www.iproup.com/economia-digital/64641-por-que-el-ecommerce-crecio-por-encima-de-la-inflacion-en-la-argentina-en-2025
18. Ley 25.542, texto: https://www.argentina.gob.ar/normativa/nacional/71549/texto
19. Proyecto de derogación de la Ley del Libro (julio 2026): https://www.cronista.com/economia-politica/sturzenegger-defiende-el-tercer-intento-para-derogar-la-ley-del-libro-es-un-pecado-capital/ ; https://chequeado.com/?p=114592
20. Mercado Envíos Flex: https://developers.mercadolibre.com.ar/envios-flex ; https://jaguarsheet.com/es/blog/que-es-mercado-libre-flex
21. Staples / ALOT (sección Colegios, cambio de marca y venta 2026): https://mercado.com.ar/protagonistas/staples-en-la-vuelta-al-colegio ; https://www.forbesargentina.com/negocios/cambio-marca-staples-argentina-convierte-alot-n7021 ; https://www.iprofesional.com/negocios/263728-staples-argentina-cambia-de-manos-el-empresario-hector-colella-se-quedo-con-el-negocio-local-de-la-empresa-estadounidense
22. Staples Argentina, historia: https://en.wikipedia.org/wiki/Staples_Argentina
23. Otros competidores online: https://www.mercadolibre.com.ar/pagina/fanlibreria ; https://www.megatone.net/listado/bebes-ninos/utiles-y-escolares/
24. Precios transparentes y precio contado/tarjeta: https://www.argentina.gob.ar/justicia/derechofacil/leysimple/precios-transparentes ; https://www.marval.com/Publicacion/nueva-obligacion-de-diferenciar-los-precios-en-operaciones-al-contado-y-las-financiadas-a-traves-de-medios-de-pago-alternativos-12945
25. Mercado Pago, comisiones (prensa): https://mercado.com.ar/protagonistas/mercado-pago-amplia-las-opciones-de-cobro-para-los-vendedores-online ; https://www.iprofesional.com/tecnologia/386153-mercado-pago-que-debes-saber-sobre-comisiones-plazos-y-montos
26. Mercado Pago en Tiendanube: https://ayuda.tiendanube.com/es_AR/122921-mercado-pago/preguntas-frecuentes-sobre-mercado-pago
27. Comisión de la app de Mercado Pago: https://www.cronista.com/finanzas-mercados/atencion-mercado-pago-la-app-te-cobra-esta-comision-por-usar-su-servicio
28. Logística para pymes y última milla: https://www.iprofesional.com/negocios/398948-comercio-electronico-avanza-pero-logistica-sigue-siendo-desafio-para-pymes ; https://tiendanube.com/blog/ultima-milla-que-es
29. Opciones de envío Tiendanube y comparador: https://ayuda.tiendanube.com/es_AR/122809-informacion/cuales-son-las-opciones-de-envio-disponibles ; https://servidos.ar/comparador-envios
30. Librerías y recupero de IVA: https://www.iprofesional.com/impuestos/291906-afip-impuesto-paritarias-Las-librerias-quedaron-afuera-de-la-exencion-del-IVA-y-reclamaron-en-la-Feria
31. Códigos de comprobantes (consulta de CAE): https://servicioscf.afip.gob.ar/publico/comprobantes/cae.aspx
32. pyafipws (librería open source): https://www.github.com/reingart/pyafipws
33. Botón de arrepentimiento (Disp. 954/2025 y 3/2026): https://abogados.com.ar/disposicion-32026-derecho-de-arrepentimiento/38519 ; https://www.argentina.gob.ar/node/220493
