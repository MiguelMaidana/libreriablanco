# Configurar Resend y validar notificaciones

Completar después del paso `01-aplicar-migracion.md` y del despliegue compatible. Repetir en local, preview y producción según corresponda. No registrar valores secretos ni datos personales reales en este documento.

## Configuración por ambiente

1. Cargar `RESEND_API_KEY` como variable secreta de servidor en el ambiente. No usar un prefijo público ni compartir su valor.
2. Cargar `SITE_URL` con el origen HTTPS público de ese ambiente. En local se permite HTTP solo con `localhost` o `127.0.0.1`.
3. En Configuración del panel, definir la casilla privada para avisos internos. Si se deja vacía, se utiliza el email público de contacto del comercio. Revisar que el destinatario sea permitido por la cuenta de prueba de Resend.
4. Mantener como remitente de prueba `onboarding@resend.dev` mientras el dominio propio no esté verificado. La recepción de emails externos está sujeta a las restricciones actuales de la cuenta del proveedor.
5. Mantener apagado el interruptor de email al cliente hasta que el responsable verifique dominio y remitente en Resend. Tras esa verificación operativa, una persona autorizada puede cambiar el remitente y habilitar el interruptor desde Configuración.

## Validación manual segura

1. Crear un pedido ficticio en un ambiente local o de prueba, con email y teléfono de prueba; confirmar que el aviso interno llega a la casilla prevista y enlaza al pedido protegido por sesión.
2. Revisar versión HTML y texto en un cliente de correo de escritorio y móvil. Confirmar caracteres especiales escapados, campos fiscales opcionales y variantes.
3. Con dominio/remitente verificados y autorización del responsable, habilitar el envío de prueba al cliente. Confirmar resumen, alias/CBU configurados, mensaje para comprobante de WhatsApp, retiro y enlace de WhatsApp si existe número configurado.
4. Confirmar en el panel que se envía al cliente apagado por defecto y que la casilla privada no aparece en páginas ni lecturas públicas de la tienda.
5. Si Resend falla o supera cinco segundos, comprobar que el pedido se mantiene y que el log contiene solo un código de error, sin direcciones ni contenido. No repetir el checkout para reenviar: la política aprobada no realiza reenvíos. `after()` puede perder el aviso si el proceso termina antes de completar el envío y una terminación abrupta puede impedir el log.
6. Ejecutar los comandos de tests automatizados de la sección Ejecución de `tsoft-dev/notificaciones-mail/design.md` contra Supabase local. Nunca enviar correos a destinatarios reales desde tests.

## Resultado esperado

El pedido se crea con independencia de Resend; el aviso interno se intenta una vez para cada pedido nuevo. El correo al cliente solo se intenta cuando el interruptor está activo y el responsable ha verificado el dominio/remitente. No hay reenvío automático ni manual.

## Registro por ambiente

- [ ] Local — fecha: ____ · responsable: ____
- [ ] Preview/QA — fecha: ____ · responsable: ____
- [ ] Producción — fecha: ____ · responsable: ____
