# Preparar homologación de ARCA

## Alta en ARCA

1. Ingresar al entorno de homologación con la cuenta del responsable fiscal.
2. Generar el certificado digital de testing y asociarlo al servicio de Facturación Electrónica (WSFEv1) usando WSASS.
3. Verificar el punto de venta habilitado para web services y su tipo de comprobantes.
4. Confirmar con el responsable fiscal la emisión de comprobantes A estándar y la condición configurada para el emisor.

## Variables del servidor

Cargar los valores solamente en el gestor de secretos del entorno servidor:

- `ARCA_CUIT`
- `ARCA_EMISOR_CONDICION`
- `ARCA_PUNTO_VENTA`
- `ARCA_CERTIFICATE_PEM`
- `ARCA_PRIVATE_KEY_PEM`

`ARCA_EMISOR_CONDICION` admite `RESPONSABLE_INSCRIPTO` o `MONOTRIBUTISTA`. El cliente de este carril apunta únicamente a homologación. No usar certificados o claves privadas en archivos versionados ni en registros.

## Comprobación

- Confirmar que el servidor puede leer las variables sin mostrar sus valores.
- Ejecutar las pruebas unitarias con simuladores o respuestas sanitizadas.
- Una emisión real de homologación se realiza solo mediante la operación explícita de Facturación sobre un pedido pagado y con autorización del responsable.
