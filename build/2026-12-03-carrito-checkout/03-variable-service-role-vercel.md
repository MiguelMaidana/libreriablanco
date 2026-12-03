# 03 · Cargar `SUPABASE_SERVICE_ROLE_KEY` en Vercel

Feature: `carrito-checkout` · Orden: 4 (depende del paso 01 de esta feature) · Lo ejecuta el responsable del ambiente.

Crear pedidos y guardar solicitudes de arrepentimiento necesita la clave de servicio de Supabase (service role). La usa **solo el servidor**, en un único archivo (`lib/supabase/admin.ts`). Sin ella, la tienda sigue funcionando, pero confirmar una compra o guardar un arrepentimiento muestra el mensaje amigable "No pudimos completar la operación. Intentá nuevamente.".

## Variable a cargar (solo el nombre; el valor lo da el panel de Supabase del ambiente)

| Variable | Dónde | Uso |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Preview y Production, **solo servidor** | Clave de servicio del proyecto de Supabase del ambiente |

Reglas:

- Nunca con prefijo `NEXT_PUBLIC_` (se publicaría en el navegador).
- El valor se copia desde el panel de Supabase del ambiente (Project Settings, API) directamente a Vercel: **nunca** en el chat, en el repo ni en un documento.
- Cada ambiente usa la clave de su propio proyecto de Supabase.

## Pasos

1. En Vercel: proyecto, Settings, Environment Variables.
2. Agregar `SUPABASE_SERVICE_ROLE_KEY` para los entornos Preview y Production, sin marcarla como expuesta al navegador, con el valor del proyecto de Supabase correspondiente a cada uno.
3. Volver a desplegar para que el build tome la variable.

## Resultado esperado

El servidor del ambiente puede crear pedidos y guardar solicitudes de arrepentimiento.

## Validación

- En DEV o QA: agregar un producto al carrito, completar el checkout con datos de prueba y confirmar. Debe abrirse `/compra-exitosa` con el número de pedido. Anotar que es una compra de prueba.
- En PROD: no se hacen compras de prueba. Validar con la persona responsable de la librería con un pedido acordado, o solo verificar que la variable figura cargada y que el despliegue terminó sin errores.

## Rollback

Quitar la variable y volver a desplegar: la tienda sigue mostrando el catálogo y la compra devuelve el mensaje amigable de error.
