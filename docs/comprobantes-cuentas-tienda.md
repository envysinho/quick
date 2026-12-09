# Comprobantes de pago de cuentas y datos de la tienda

Documento para Claude. Requisitos iniciales sujetos a las aclaraciones pendientes. El objetivo es un comprobante para el cliente que paga su cuenta, no la emisión tributaria de boletas o facturas ante SUNAT ni los documentos que la tienda recibe de proveedores.

## Identidad y funcionamiento

La solución se concibe como SaaS; el propietario de la plataforma actúa como superadministrador y registra las tiendas. La idea inicial es que cada página o instalación corresponda a una tienda. La arquitectura definitiva (instalaciones separadas o aplicación compartida con separación de datos) está por decidir: no suponer que ya existe multiempresa ni implementarla sin definir el alcance.

Cada tienda tendrá sus propios datos, empezando por nombre y RUC. No solicitar horario de atención. El nombre de la tienda debe aparecer en los comprobantes de pago de cuentas; el RUC también puede mostrarse si está disponible. Mantener la configuración de la tienda separada de los datos personales de su dueño, aunque este pueda administrarla. Acordar quién puede crear y modificar los datos y cómo se identifica la tienda en cada instalación.

## Usuarios y permisos

La interfaz actual contempla soporte de la tienda, administradores y ventas. El responsable plantea añadir un rol entre soporte y administrador para la persona propietaria. Nombre propuesto: **Dueño de tienda**, entendiendo que representa al usuario propietario, no a la entidad tienda ni al superadministrador de la plataforma.

- Superadministrador: responsable de la plataforma, registra las tiendas; definir sus permisos operativos sin asumir que todos los permisos actuales de soporte equivalen a los de una futura plataforma SaaS.
- Dueño de tienda: propuesta de acceso a los datos y configuración de su tienda y a las funciones autorizadas del negocio.
- Administrador y ventas: conservar sus funciones actuales salvo cambios acordados explícitamente; revisar los permisos reales antes de modificar roles.
- Soporte: conservar su función, definiendo su alcance sin acceso innecesario a información de otras tiendas.

Antes de implementar, acordar si hace falta un rol nuevo o basta ampliar el administrador, quién lo crea, sus permisos exactos, si puede haber varios dueños y cómo se aísla la información. La configuración de una tienda no debe depender de confundirla con una cuenta de usuario.

## Comprobante de pago de cuenta

Al registrar pagos de cuentas de clientes, permitir consultar y descargar un documento para el cliente, con diseño sobrio y legible en móvil e impresión. Llamarlo **«Comprobante de pago de cuenta»** o **«Recibo de pago»** y dejar claro que es un documento interno, sin presentarlo como boleta electrónica oficial ni como comprobante tributario validado por SUNAT.

Propuesta de contenido: nombre de tienda, RUC si se configuró, identificador del recibo, fecha, nombre del cliente, importe recibido, medio de pago y saldo pendiente posterior. Si la cuenta se ha pagado por completo, mostrarlo claramente. El documento debe reflejar los datos del pago realmente registrado y mantener el historial, sin duplicar el ingreso en caja.

Las cuentas admiten pagos parciales. Confirmar si se genera un recibo por cada pago parcial, un resumen solo al saldar completamente o ambos; definir también si debe incluir el detalle de productos, pagos anteriores y saldo previo. No inventar ventas o pagos para rellenar el PDF. Si se corrige o anula un pago, definir el estado del recibo y conservar trazabilidad.

Permitir descargar el PDF y consultar los recibos emitidos. Se puede estudiar compartir por WhatsApp o enlace, previa acción del usuario y protegiendo el acceso a datos personales. Confirmar si el destinatario es el cliente, el dueño o ambos, y si se quiere compartir archivo o enlace.

## Diseño y referencias

La maqueta visual `docs/maqueta-boleta.html` ilustra una estética preliminar, pero muestra productos y está rotulada como boleta: **no es la especificación del recibo de pago de cuenta**, ni un documento real. Adaptar el contenido y título al flujo descrito aquí antes de utilizarla.

Las funciones tributarias y de proveedores investigadas en `docs/instrucciones-claude-tienda.md` siguen siendo propuestas futuras separadas; no confundir ese alcance con este recibo interno. Si posteriormente se requiere un comprobante tributario por la venta, revisar la normativa y el régimen aplicables: el recibo de pago de cuenta no sustituye la emisión tributaria que corresponda.
