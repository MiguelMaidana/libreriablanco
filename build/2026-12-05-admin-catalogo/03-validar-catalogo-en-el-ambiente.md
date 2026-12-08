# 03 · Validar la administración del catálogo en el ambiente

Feature: `admin-catalogo` · Orden: 6 · Lo ejecuta el responsable del ambiente, después de los pasos 01 y 02. Usar solo datos de prueba (nada de datos reales de clientes).

## Checklist de humo

Con un usuario administrador con permisos de productos, precios, fotos y categorías:

1. **Categoría:** crear una categoría de prueba en `/admin/categorias`. Aparece en la lista y, estando activa, en la tienda. Moverla de lugar y desactivarla: desaparece de la tienda.
2. **Alta de producto con foto:** en `/admin/productos/nuevo` crear un producto de prueba con precio, costo, alícuota de IVA (21, 10,5 o 0) y una foto. Guardar. Debe mostrarse el aviso de producto guardado.
3. **Tienda sin costo:** publicar el producto y abrir su ficha en la tienda: se ven nombre, precio y foto; **no** aparecen costo, margen ni historial. En el navegador, comprobar que la respuesta de la tienda no contiene el costo.
4. **Precios e historial:** cambiar el precio desde la lista; el historial del producto muestra el cambio con fecha y usuario.
5. **Planilla:** en `/admin/productos/planilla`, descargar la plantilla, completar 2 filas válidas de prueba, subirla, revisar la vista previa y aplicar. Volver a subir el mismo archivo: la vista previa debe indicar 0 altas, 0 actualizaciones y 2 filas sin cambios.
6. **Pedido de prueba:** hacer una compra de prueba del producto y confirmar en la base que el ítem guardó `unit_cost_snapshot` y `vat_rate_snapshot`:

   ```sql
   select oi.product_name_snapshot, oi.unit_cost_snapshot, oi.vat_rate_snapshot
   from public.order_items oi
   join public.orders o on o.id = oi.order_id
   order by o.created_at desc
   limit 1;
   ```

7. **Limpieza:** desactivar o eliminar el producto y la categoría de prueba desde el panel.

## Resultado esperado

Todos los puntos se cumplen sin errores técnicos visibles. Si alguno falla, no avanzar al siguiente ambiente y avisar al equipo de desarrollo con el paso y el mensaje que se vio.

## Rollback

Este paso no cambia el esquema, por lo que no requiere rollback de migraciones. Retirar desde el panel los productos y categorías de prueba; la aplicación puede eliminar definitivamente un producto de prueba que nunca tuvo pedidos y en ese caso también elimina su historial de precios.
