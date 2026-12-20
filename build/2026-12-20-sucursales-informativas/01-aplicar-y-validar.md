# Sucursales informativas: aplicar y validar por ambiente

Feature `sucursales-informativas`: la tienda muestra Murguiondo (sucursal central y único punto de retiro) y Chilavert (solo informativa) en `/contacto` y el pie, con mapa embebido y «Cómo llegar». La ejecuta el **responsable humano de cada ambiente**; los agentes solo documentan. El SQL vive únicamente en `supabase/migrations/20261220120000_sucursales_informativas.sql` (no se copia acá).

Ambientes: local de pruebas, Preview/staging y Production. Se repite la secuencia completa en cada uno, siempre Preview/staging antes de Production. Sin seed (`supabase db push --include-seed` está prohibido) y sin resetear ninguna base.

## Secuencia obligatoria

El código nuevo selecciona columnas nuevas de `settings`: si se despliega sin la migración, la tienda no puede leer la configuración y muestra «datos no disponibles» en todas las páginas. El código anterior tolera las columnas nuevas. Por eso:

1. **Cargar y verificar la dirección real de Murguiondo, antes de la migración**, con el formulario vigente de `/admin/configuracion` (campo «Dirección»). La migración no aporta datos y, desde el código nuevo, guardar contacto sin dirección se rechaza. La dirección de Chilavert se carga recién después del despliegue, cuando se quiera publicar.
2. **Verificar el historial de migraciones** del ambiente (herramienta de Supabase del ambiente): debe llegar hasta `20261215165000_qa_legal.sql` y no estar aplicada todavía la de esta feature. En Preview/staging o Production, confirmar el destino con `docs/infraestructura.md` y contar con autorización del IA Maker.
3. **Aplicar `supabase/migrations/20261220120000_sucursales_informativas.sql` una sola vez.** Es aditiva: 7 columnas nullable, una función de validación de enlaces y el reemplazo de `admin_settings_update` con la misma firma.
4. **Confirmar la migración antes de integrar o desplegar el código:**
   - La versión figura aplicada una sola vez.
   - `settings` tiene las columnas `chilavert_branch_name`, `chilavert_address`, `chilavert_phone`, `chilavert_opening_hours`, `chilavert_whatsapp_number`, `murguiondo_maps_url` y `chilavert_maps_url`, todas vacías.
   - `anon` y `authenticated` solo pueden leer `settings` (sin permisos de escritura) y `admin_settings_update` solo la ejecuta `service_role`.
5. **Ventana con código viejo y base nueva** (mensaje amigable). Con el formulario del código anterior, intentar guardar la sección de contacto con la dirección vacía. Debe verse el mensaje genérico vigente «No pudimos completar la operación. Intentá nuevamente.», sin SQL ni excepción técnica, y la fila y la versión de `settings` no deben cambiar. Volver a cargar la dirección real si se vació.
6. **Recién ahora integrar y desplegar el código.** No desplegar código nuevo en un ambiente compartido hasta confirmar la migración de ese ambiente.

## Verificación después del despliegue

Hacerla en navegador de escritorio y móvil.

- [ ] `/contacto`: Murguiondo primero, con la marca «sucursal central · retiro de pedidos online»; Chilavert solo si tiene nombre y dirección. Teléfono, horarios y WhatsApp vacíos no generan renglones.
- [ ] Pie de página: las dos direcciones, Murguiondo como central y Chilavert sin marca de retiro; si Chilavert está incompleta, no aparece.
- [ ] Mapa de cada sucursal: el `iframe` carga el mapa del lugar correcto. En las herramientas del navegador, comprobar que tiene `title` propio, `loading="lazy"`, `sandbox="allow-scripts allow-same-origin"` y `referrerPolicy="no-referrer"`, y que la URL no contiene ninguna clave. Esa URL (`maps?q=<dirección>&output=embed`) no figura en la documentación oficial de Google: si el mapa no carga o ubica mal la dirección, **no cambiar la solución**; registrar CA-09 como pendiente e informar el resultado al IA Maker. «Cómo llegar» debe seguir funcionando.
- [ ] «Cómo llegar» de cada sucursal abre una pestaña nueva con las indicaciones al local correcto. Si se cargó un enlace manual de Google Maps en esa sucursal, abre ese enlace; el mapa embebido sigue saliendo de la dirección.
- [ ] Sin conexión a Google (o con el mapa bloqueado) el enlace «Cómo llegar» sigue visible y usable.
- [ ] Sucursal sin dirección (por ejemplo Murguiondo antes de cargarla): no hay mapa ni «Cómo llegar».
- [ ] `/privacidad`: aparece la línea que informa que Google Maps recibe datos de conexión del visitante al cargar el mapa de Contacto.
- [ ] Checkout y compra exitosa (transferencia y Mercado Pago): «Retiro en Sucursal Murguiondo — <dirección>», sin selector de sucursal ni mención de Chilavert. Con dirección vacía dice solo «Retiro en Sucursal Murguiondo», sin guion final.
- [ ] Correo al cliente (si está habilitado): la sección de retiro dice lo mismo en la versión HTML y en la de texto.
- [ ] `/admin/configuracion`, sección «Contacto y sucursal»: se editan Murguiondo y Chilavert; un enlace manual con espacios o mayúsculas en esquema y host se normaliza al guardar; un enlace que no sea de Google Maps muestra «Ingresá un enlace seguro de Google Maps válido.»; la dirección de Murguiondo es obligatoria.

Si en el futuro se agrega una Content-Security-Policy, debe permitir `frame-src https://www.google.com` antes de publicar el mapa.

## Recuperación sin pérdida de datos

- No borrar columnas ni datos, y no resetear la base. Las columnas nuevas son aditivas y el código anterior las ignora.
- Si el mapa falla en un ambiente: dejar «Cómo llegar» (no depende del iframe) e informar al IA Maker; no sustituir la solución aprobada por otra.
- Si hay que corregir validaciones o la función `admin_settings_update`, se hace con una **nueva migración correctiva** revisada y firmada, nunca editando la ya aplicada.
- Si una sucursal no debe mostrarse, vaciar su nombre o su dirección desde `/admin/configuracion`: se omite de la tienda sin tocar otros datos.
