# 02 · Cargar la configuración del comercio

Feature: `tienda-publica` · Orden: 4 (depende del paso 01) · Lo ejecuta el responsable del ambiente.

La migración crea la fila única de `settings` (`id = 1`) con el nombre, la sucursal y los textos del hero. Los datos de contacto y el número de WhatsApp quedan vacíos y se cargan a mano en cada ambiente, porque todavía no existe el admin. Mientras estén vacíos la tienda no muestra enlaces de WhatsApp, teléfono ni redes.

Todo el contenido de `settings` es **público**: no cargar acá datos privados (CBU, alias, claves).

## Pasos

1. En el SQL Editor del ambiente, ejecutar la siguiente plantilla reemplazando cada marcador `<...>` por el dato real del comercio:

   ```sql
   update public.settings
   set
     address = '<dirección del local>',
     phone = '<teléfono, con + y código de país si corresponde>',
     email = '<email de contacto>',
     opening_hours = '<horarios de atención>',
     facebook_url = '<URL de Facebook, empieza con https://>',
     instagram_url = '<URL de Instagram, empieza con https://>',
     whatsapp_number = '<número de WhatsApp: solo dígitos, con código de país y sin +, de 8 a 15 dígitos>',
     updated_at = now()
   where id = 1;
   ```

2. Las redes y el número tienen restricciones en la base: las URL deben empezar con `https://` y el número debe tener solo dígitos. Un valor inválido hace fallar el `update` (no se guarda nada).
3. Si alguna red social no existe, dejá esa columna en `null` (no se muestra).

Aclaración: sin admin, el catálogo real (productos, categorías, variantes e imágenes) se carga fuera de esta feature.

## Resultado esperado

`/contacto` y el footer muestran dirección, teléfono, horarios y redes; los botones de WhatsApp (barra superior, botón flotante, detalle de producto, contacto y lista de útiles) apuntan al número cargado.

## Validación

- `select address, phone, whatsapp_number from public.settings where id = 1;` devuelve los datos cargados.
- Abrir `/contacto` en el ambiente: se ven los datos y el botón de WhatsApp abre `wa.me/<número>`.

## Rollback

Volver los campos a `null` con un `update` equivalente (la tienda deja de mostrar esos datos).
