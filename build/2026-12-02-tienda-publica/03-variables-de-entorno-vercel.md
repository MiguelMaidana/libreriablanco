# 03 · Variables de entorno en Vercel

Feature: `tienda-publica` · Orden: 5 (depende del paso 01) · Lo ejecuta el responsable del ambiente.

## Variables a cargar (solo nombres; los valores los da el panel de Supabase del ambiente)

| Variable | Dónde | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Preview y Production | URL de la API del proyecto de Supabase del ambiente |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Preview y Production | Clave pública (anon / publishable) del proyecto |

No las usa esta feature (no hace falta cargarlas todavía):

- `SUPABASE_SERVICE_ROLE_KEY`: esta feature (`tienda-publica`) no la usa. La usa la feature `carrito-checkout` (solo servidor, para crear pedidos y guardar solicitudes de arrepentimiento): se carga con el paso `build/2026-12-03-carrito-checkout/03-variable-service-role-vercel.md`, nunca con prefijo `NEXT_PUBLIC_`.
- `NEXT_PUBLIC_WHATSAPP_NUMBER`: la tienda toma el número de la tabla `settings`; la variable queda declarada sin uso hasta que una feature posterior defina su rol.

## Pasos

1. En Vercel: proyecto, Settings, Environment Variables.
2. Agregar `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` para los entornos Preview y Production, con los valores del proyecto de Supabase correspondiente a cada uno (el valor se copia desde el panel de Supabase, nunca se pega en el chat ni en el repo).
3. Volver a desplegar para que el build tome las variables.

## Resultado esperado

La tienda del ambiente lee el catálogo y la configuración desde Supabase.

## Validación

Abrir `/` en el ambiente: se ven las categorías y los bloques de productos (si ya hay catálogo cargado) y no aparece el mensaje "No pudimos cargar esta página".

## Rollback

Quitar las variables y volver a desplegar: la tienda muestra el mensaje amigable de datos no disponibles.
