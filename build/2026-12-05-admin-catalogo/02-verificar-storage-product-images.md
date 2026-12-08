# 02 · Verificar el almacenamiento de fotos de productos

Feature: `admin-catalogo` · Orden: 5 · Lo ejecuta el responsable del ambiente, después del paso 01.

Las fotos se suben directo a Storage con una URL firmada que emite el servidor, y el servidor confirma el contenido real (cabecera del archivo, tamaño y etag) antes de dejar guardar la foto. Este paso comprueba que el bucket está bien configurado y que el formato real de los metadatos del ambiente coincide con el que espera la aplicación.

## 1. Bucket

```sql
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'product-images';
```

Debe dar `public = true`, `file_size_limit = 5242880` (5 MB) y `allowed_mime_types = {image/jpeg,image/png,image/webp}`.

## 2. Sin políticas de escritura públicas

```sql
select policyname, cmd, roles
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  and (roles::text like '%anon%' or roles::text like '%authenticated%' or roles::text like '%public%');
```

No debe devolver filas: `anon` y `authenticated` no escriben en el bucket; solo el servidor emite URLs firmadas de subida.

## 3. Subida firmada de prueba y formato de los metadatos

1. Entrar a `/admin/productos/nuevo` con un usuario con permiso de fotos y subir una foto JPG chica de prueba (sin datos reales). La foto debe aparecer en la lista de fotos del formulario.
2. Anotar el nombre del objeto (`productos/<uuid>.jpg`; se ve en la URL de la imagen) y consultar sus metadatos:

   ```sql
   select name,
          metadata,
          metadata ->> 'eTag' as etag,
          metadata ->> 'size' as size,
          pg_typeof(metadata -> 'size') as tipo_size
   from storage.objects
   where bucket_id = 'product-images' and name = 'productos/<uuid>.jpg';
   ```

3. Comparar con el encabezado de la respuesta pública (el etag puede traer comillas o el prefijo débil `W/`; la aplicación los normaliza en `utils/firmas-imagen.ts`):

   ```powershell
   curl.exe -sI "<URL pública de la foto>"
   ```

   El tamaño debe coincidir con `Content-Length` y con `metadata ->> 'size'`, y el etag de `metadata ->> 'eTag'` debe coincidir con el `ETag` del encabezado una vez quitadas las comillas y el prefijo débil.
4. Si en el ambiente la clave se llama distinto (por ejemplo `etag` en minúsculas) o el tamaño no es numérico, avisar al equipo de desarrollo antes de habilitar las fotos: hay que ajustar la normalización.
5. Quitar la foto de prueba desde el formulario (o cancelar el alta sin guardar): el objeto se borra en el servidor. Comprobar que ya no existe:

   ```sql
   select count(*) from storage.objects
   where bucket_id = 'product-images' and name = 'productos/<uuid>.jpg';
   ```

## 4. Vigencia de la URL firmada

La vigencia de la URL firmada de subida está pendiente de confirmar en el ambiente. La aplicación limpia las reservas sin confirmar a las 3 horas; antes de depender de esa relación, confirmar la vigencia efectiva de la URL firmada en la documentación y configuración aplicables al ambiente. Si la vigencia es distinta, avisar al equipo de desarrollo.

## Rollback

Este paso no cambia el esquema. Si quedó algún objeto de prueba, borrarlo desde el panel de Storage del ambiente (solo los de prueba).
