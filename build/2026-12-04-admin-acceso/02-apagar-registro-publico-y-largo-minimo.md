# 02 · Desactivar registro público y fijar contraseña mínima

Feature: `admin-acceso` · Orden: 2 · Lo ejecuta el responsable del ambiente.

Repetir en cada proyecto Supabase (DEV, QA y PROD). Este paso se hace en el panel de Supabase del proyecto correcto.

## Pasos

1. En Authentication → Settings, desactivar **Allow new users to sign up**.
2. Fijar el largo mínimo de contraseña en `8`.
3. Configurar la URL del sitio y los redirect permitidos para el ambiente actual. No copiar redirects de otro ambiente.
4. Guardar los cambios y confirmar que se aplicaron.

## Resultado esperado

El registro público está deshabilitado y Supabase exige contraseñas de al menos ocho caracteres. Los usuarios administrativos se crean por el flujo autorizado del panel.

## Validación

Intentar un registro con la clave pública desde una herramienta local usando los marcadores del entorno, sin poner valores secretos en comandos compartidos. Supabase debe rechazarlo. Confirmar el largo mínimo en Authentication → Settings.

## Rollback

No se recomienda reactivar el registro público para el MVP. Si el ambiente necesita una política distinta, acordarla antes con el responsable del producto y actualizar este paso.
