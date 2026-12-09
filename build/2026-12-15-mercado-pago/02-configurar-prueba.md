# Configurar Checkout Pro de prueba

El responsable carga las variables solo en el entorno servidor del Preview público autorizado de Vercel. No guardar valores en el repositorio, el chat ni variables `NEXT_PUBLIC_*`.

Variables necesarias:

- `MP_TEST_ACCESS_TOKEN`
- `MP_MODO_PRUEBA=true` si el Access Token de prueba tiene prefijo `APP_USR-`. Usar credenciales de una cuenta vendedora de prueba.
- `MP_WEBHOOK_SECRET`
- `MP_WEBHOOK_URL`
- `MP_RETURN_URL_BASE`

## Pasos del responsable

1. Cargar las credenciales de prueba usando el almacén de variables de entorno de Vercel para Preview.
2. Configurar en Mercado Pago el webhook de prueba apuntando a `MP_WEBHOOK_URL`.
3. Verificar que la URL de retorno use el dominio público del Preview y corresponda a `MP_RETURN_URL_BASE`.
4. Volver a desplegar el Preview si el proveedor lo requiere.
5. Confirmar la presencia de cada variable por nombre sin mostrar ni copiar su valor.
6. Comprobar que Mercado Pago se ofrece en el checkout solo cuando la configuración está completa.

La transferencia continúa disponible. No configurar credenciales reales ni activar esta integración en producción como parte de esta validación.
