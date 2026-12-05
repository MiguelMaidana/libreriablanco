# 02 · Cargar los datos de transferencia y los textos de la compra

Feature: `carrito-checkout` · Orden: 3 (depende del paso 01 de esta feature) · Lo ejecuta el responsable del ambiente.

La migración agrega a `settings` los datos de transferencia (vacíos por defecto) y tres textos con valor por defecto. Sin admin todavía, se cargan a mano en cada ambiente.

**Estos datos son públicos por decisión del IA Maker (decisión 2A):** la columna se puede leer con la clave pública de Supabase y se muestra en `/compra-exitosa` a quien tenga el enlace del pedido. No cargar acá contraseñas, claves ni datos que no deban verse.

Mientras los datos de transferencia estén vacíos, `/compra-exitosa` muestra "Te enviamos los datos de transferencia por WhatsApp".

## Pasos

1. En el SQL Editor del ambiente, ejecutar la siguiente plantilla reemplazando cada marcador `<...>` por el dato real (o dejando `null` para lo que no se use):

   ```sql
   update public.settings
   set
     transfer_alias = '<alias de la cuenta, hasta 60 caracteres>',
     transfer_cbu = '<CBU o CVU: exactamente 22 dígitos, sin espacios ni guiones>',
     transfer_holder = '<titular de la cuenta, hasta 120 caracteres>',
     transfer_bank = '<banco o billetera, hasta 120 caracteres>',
     transfer_instructions = '<instrucciones para quien paga, hasta 500 caracteres>',
     updated_at = now()
   where id = 1;
   ```

2. El CBU/CVU debe tener exactamente 22 dígitos: si no cumple, el `update` falla y no se guarda nada.
3. Opcional: cambiar los textos. Valores por defecto:
   - `whatsapp_proof_template`: `Hola, hice el pedido {pedido} por {total}. Te envío el comprobante de la transferencia.` Marcadores: `{pedido}` (número, por ejemplo `LB-1001`) y `{total}` (importe en pesos).
   - `whatsapp_shipping_template`: `Hola, quisiera consultar si pueden enviar mi compra.` En `/compra-exitosa` se le agrega ` (pedido LB-n)`.
   - `pickup_text`: `Retirás en el local una vez confirmada la transferencia. Te avisamos por WhatsApp cuándo podés acercarte.`

   ```sql
   update public.settings
   set
     whatsapp_proof_template = '<texto con {pedido} y {total}, hasta 500 caracteres>',
     whatsapp_shipping_template = '<texto de la consulta de envío, hasta 500 caracteres>',
     pickup_text = '<texto del retiro en el local, hasta 500 caracteres>',
     updated_at = now()
   where id = 1;
   ```

   Los tres textos no pueden quedar vacíos (la base lo impide).

## Resultado esperado

`/compra-exitosa` muestra los datos de transferencia cargados, el texto de retiro y los botones de WhatsApp con los textos configurados.

## Validación

- `select transfer_alias, transfer_holder, transfer_bank from public.settings where id = 1;` devuelve los datos cargados.
- Después de completar el paso 03 de esta feature (cargar `SUPABASE_SERVICE_ROLE_KEY` en el ambiente), hacer una compra de prueba en DEV o QA y abrir `/compra-exitosa`: se ven las filas cargadas y el botón de WhatsApp abre `wa.me/<número>` con el mensaje esperado.

## Rollback

Volver las columnas de transferencia a `null` y los textos a sus valores por defecto con un `update` equivalente.
