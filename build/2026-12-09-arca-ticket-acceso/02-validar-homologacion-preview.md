# Validar reutilización del ticket en Preview

El responsable autorizado ejecuta esta validación en staging/Preview después de aplicar la migración y desplegar la aplicación compatible. Se usa únicamente certificado de homologación configurado por el responsable.

1. Emitir un comprobante y confirmar que ARCA devuelve CAE y que el comprobante imprimible incluye el QR.
2. Registrar el horario de la emisión y confirmar en logs el evento fijo `[arca.wsaa] Solicitud de ticket iniciada`.
3. Desplegar nuevamente la misma aplicación sin cambiar staging ni el certificado, dentro de la vigencia del ticket.
4. Emitir otro comprobante y confirmar CAE y QR. Revisar ambos despliegues y verificar que entre los dos haya un solo evento fijo de solicitud a WSAA.
5. Confirmar que `obtained_at` y `expires_at` del ticket persistido se mantienen entre emisiones. No consultar ni copiar token, firma, certificado, clave privada ni datos reales.

Registrar resultado y horarios en el seguimiento operativo del ambiente. No registrar credenciales ni valores del ticket.
