-- Feature tienda-publica: bucket público de Storage para las imágenes de productos.
-- Sin políticas sobre storage.objects: la lectura es por URL pública y la escritura queda denegada
-- hasta la feature de admin.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;
