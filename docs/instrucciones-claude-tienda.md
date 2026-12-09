# Transformación del gimnasio en tienda

Documento de requisitos para Claude. Las decisiones marcadas como pendientes deben resolverse con el responsable antes de implementar la lógica afectada. No implementar cambios a partir de suposiciones sobre ellas.

## Objetivo

Adaptar el sistema existente de gimnasio a una tienda que vende productos al contado y permite llevar cuentas a clientes frecuentes. Mantener los módulos existentes cuando sigan siendo útiles y ajustar interfaz, backend y datos de forma coherente.

## Cuentas de clientes

- Una cuenta pertenece a un cliente frecuente y permite registrar productos que pagará después. Las ventas normales también deben funcionar sin registrar al comprador como cliente.
- Mostrar el saldo pendiente, los productos cargados, los pagos y el historial. Admitir pagos parciales y descontarlos del saldo.
- Cada cliente elige su fecha de pago; un usuario autorizado puede editarla. No asumir que todas las cuentas vencen a fin de mes.
- Un cliente puede seguir cargando compras a su cuenta aunque tenga saldo pendiente, siempre que su fecha de pago no haya vencido. Si la cuenta está vencida y tiene saldo pendiente, bloquear nuevas compras a cuenta hasta que pague el saldo pendiente. Los pagos parciales reducen la deuda, pero no levantan el bloqueo mientras quede saldo vencido.
- Al cerrar o cancelar una cuenta, conservar el cliente y su historial. Los clientes sin cuenta deben poder identificarse en el listado.
- No hay cobros por renovación de cuentas ni renovaciones de membresía en el flujo de la tienda.

## Ventas, inventario y dinero

El responsable quiere distinguir el valor total estimado de los productos vendidos, incluyendo los cargados a cuentas, del dinero efectivamente recibido. Las cuentas pueden pagarse en otro período y mediante pagos parciales.

Al entregar un producto cargado a cuenta, descontarlo del inventario y registrar la venta y el importe pendiente; registrar el cobro solo cuando se reciba el pago. Por ejemplo, un producto de 2 genera una venta y una deuda de 2; un pago parcial posterior de 1 genera un cobro de 1 y deja 1 pendiente. El pago de una cuenta ya registrada no debe volver a contar como venta de producto ni duplicar ingresos. El saldo pendiente no es dinero disponible en caja.

El responsable quiere añadir una línea o indicador que distinga el dinero ya recibido —efectivo y pagos digitales como Yape— del total que incluye los importes pendientes de las cuentas. Prefiere estudiar su presentación en reportes, junto a «Entró y salió», aunque movimientos también puede ser útil. Pide a Claude que analice el sistema y proponga dónde y cómo mostrarlo, con períodos claros cuando las ventas y los pagos caen en meses distintos. Los términos «dinero real», «dinero físico», «dinero contable» y «total» se usaron con sentidos que aún requieren aclaración: proponer etiquetas y fórmulas explícitas y confirmarlas con el responsable; no confundir efectivo con pagos digitales ni tratar saldos por cobrar como dinero recibido. Conservar los métodos de pago y el flujo de caja existentes cuando correspondan.

## Pantallas y módulos

- **Inicio:** conservar ingresos de hoy y movimientos recientes; sustituir membresías activas por cuentas activas, con acceso a las cuentas. En «Por vencer esta semana», mostrar cuentas y adaptar el mensaje vacío a «Ninguna cuenta vence en los próximos siete días». Sustituir la referencia a ventas y membresías de hoy por un texto apropiado para la tienda, pendiente de definir.
- **Clientes:** conservar el listado de clientes registrados y sus datos. Filtros: todos, cuentas por vencer y clientes sin cuenta. Permitir consultar el historial conservado.
- **Cuentas:** permitir tanto la consulta conjunta de cuentas, saldos y vencimientos como el acceso al detalle desde la ficha del cliente, incluyendo productos y pagos. El responsable propone aprovechar y reemplazar el espacio o apartado existente de membresías para las cuentas, evitando añadir pestañas innecesarias. Claude debe revisar la navegación y estructura actuales y proponer la adaptación concreta, sin asumir que ya existe una pestaña independiente de membresías.
- **Productos:** mantener catálogo y alta de productos con nombre, precio, stock y descripción.
- **Inventario:** mantener existencias por producto, registro de compras y correcciones de stock.
- **Movimientos:** mantener el módulo; sustituir los filtros de membresías por cuentas, junto con todos y productos. Reflejar los movimientos de cuentas de forma comprensible sin duplicar ventas o ingresos.
- **Caja:** mantener apertura, cierre, caja del día y medios de pago existentes; los pagos efectivamente recibidos deben reflejarse en el momento correspondiente.
- **Reportes:** mantener entradas, salidas y unidades de productos vendidas; sustituir nuevas membresías por nuevos clientes y reflejar los pagos de cuentas. Eliminar los indicadores de renovaciones del flujo de tienda. Separar las métricas de ventas, cobros y saldos pendientes según la decisión pendiente.
- **Usuarios y soporte:** conservar comportamiento y permisos actuales.
- **Acceso y modo kiosco:** retirar sus botones y accesos visibles de la interfaz de la tienda, conservando el código para un posible uso futuro.
- **Compra de entrada:** mantenerla desactivada como está; no desarrollar cambios funcionales hasta hablar con los clientes. Confirmar su ubicación y estado exactos antes de modificarla.

## Consideraciones de implementación

- Revisar los modelos, endpoints, permisos y pantallas actuales antes de modificar el sistema; evitar que los términos de membresía o sus reglas se filtren a los flujos de tienda.
- Preservar el historial y los datos existentes; definir una estrategia de migración explícita antes de transformar o retirar datos de membresías. No asumir que las membresías existentes son cuentas de tienda.
- Consultar también `docs/pendientes-tiendas.md` para las consideraciones existentes sobre migraciones y pagos reales.
- Verificar los flujos de venta al contado, venta a cuenta, pagos parciales, vencimientos, cierre de cuenta, stock, caja y reportes, incluidas operaciones en distintos períodos.

## Funciones futuras: comprobantes, proveedores e impuestos en Perú

Estas funciones quedan planificadas para una fase futura, no como instrucciones de implementarlas ahora. El responsable investigará el funcionamiento real de la tienda antes de definir el alcance. Diseñar la adaptación actual para no impedir su incorporación posterior.

**Aclaración posterior:** el documento solicitado para clientes que pagan sus cuentas es un recibo interno de pago, distinto de los comprobantes tributarios y de proveedores tratados en esta sección. Sus requisitos están en `docs/comprobantes-cuentas-tienda.md`.

Investigación inicial al 8 de diciembre de 2026. Las obligaciones dependen del RUC, régimen, operaciones y normativa vigente; verificar con SUNAT y un contador antes de implementar cálculos o afirmar cumplimiento. El objetivo es reducir trabajo administrativo y facilitar información, sin prometer que el sistema sustituye por sí solo la contabilidad o la declaración.

- Las boletas corresponden a operaciones de venta, no a una boleta mensual por categoría de producto. Puede existir un reporte mensual por producto o categoría, pero no sustituye los comprobantes. Para ventas a consumidores finales de hasta S/ 5, SUNAT indica que puede omitirse el comprobante individual salvo que el comprador lo solicite; se lleva control diario y se emite al final del día una boleta consolidada por esas operaciones sin comprobante. Verificar el mecanismo aplicable según el sistema y régimen del contribuyente. [SUNAT: boleta de venta](https://emprender.sunat.gob.pe/comprobantes-libros/comprobantes-pago/boleta-venta).
- En venta de bienes, la oportunidad general del comprobante es la entrega o el pago, lo que ocurra primero; una venta a crédito no se debe dejar para emitir simplemente cuando se cobre a fin de mes. Revisar excepciones y particularidades aplicables. [SUNAT: informe sobre oportunidad de emisión](https://www.sunat.gob.pe/legislacion/oficios/2011/informe-oficios/i093-2011.pdf).
- Distinguir ventas, comprobantes emitidos y recibidos de proveedores, notas de crédito o débito, cobros, gastos y pagos. Permitir guardar y consultar por fecha, proveedor o cliente, tipo, serie y número, importe, estado y archivo; vincularlos a la operación sin perder el historial. Diseñar respaldo y conservación conforme a las obligaciones aplicables. [SUNAT: conservación](https://renta.sunat.gob.pe/sites/default/files/inline-files/cartilla%20Instrucciones%20Empresa_2_5.pdf#page=8).
- Un PDF de reporte interno no es una boleta electrónica válida por sí mismo. Evaluar emisión mediante SUNAT o proveedor habilitado, identificando requisitos, estados y constancias; si solo se guardan comprobantes externos, indicarlo con claridad. Permitir exportar un resumen mensual PDF y datos detallados para revisión, sin presentarlos como declaración presentada ni comprobantes oficiales. Consultar [SUNAT: boleta electrónica](https://cpe.sunat.gob.pe/tipos_de_comprobantes/boleta) y [obligados a emisión electrónica](https://cpe.sunat.gob.pe/informacion_general/obligados_cpe).
- No aplicar automáticamente un porcentaje diferente por vender galletas o gaseosas. Las obligaciones dependen del régimen y tratamiento de la operación. En Nuevo RUS, SUNAT describe cuotas mensuales por categoría según ingresos y compras, con requisitos y límites; otros regímenes tienen reglas distintas de renta e IGV. [SUNAT: Nuevo RUS](https://emprender.sunat.gob.pe/ruc/regimenes-tributarios-mype/nuevo-regimen-unico-simplificado-nuevo-rus), [regímenes tributarios](https://emprender.sunat.gob.pe/ruc/regimenes-tributarios-mype/regimenes-tributarios).
- Para regímenes sujetos al IGV, analizar impuesto de ventas y crédito fiscal admisible de compras, así como exoneraciones y demás condiciones. El ISC puede afectar ciertos bienes y operadores, pero no presumir que una bodega minorista deba liquidarlo directamente por cada gaseosa. [SUNAT: IGV y crédito fiscal](https://emprender.sunat.gob.pe/principales-impuestos/impuesto-general-las-ventas-igv/impuesto-general-las-ventas), [SUNAT: ISC](https://cultura.sunat.gob.pe/sites/default/files/2026-01/2025_Cartilla4_ISC.pdf).
- Considerar la integración o exportación compatible con SIRE solo tras verificar obligaciones y especificaciones vigentes; un PDF o exportación genérica no equivale a presentar registros. [SUNAT: SIRE](https://cpe.sunat.gob.pe/node/131).
- Proponer un resumen mensual con ventas por fecha y categoría, comprobantes de venta y compra, cobros por efectivo y medios digitales, cuentas pendientes, gastos y una estimación tributaria solo cuando haya datos y reglas suficientes. Explicar supuestos, faltantes y período; no confundir ingresos cobrados con base tributaria ni convertir la estimación en monto definitivo.
- Antes de definir alcance, consultar al responsable: régimen y RUC de la tienda; si ya emite comprobantes y mediante qué sistema; si desea guardar comprobantes de compra, venta o ambos; si necesita emitir boletas y facturas desde la aplicación; y si el cálculo será solo orientativo o requiere integración y revisión profesional.

## Perfil de usuario

En `frontend/src/next/pages/Profile.jsx` aparecen el logro «Anfitrión» por 25 asistencias, la estadística «Asistencias» y texto que menciona asistencias; también revisar la descripción de funciones en `Users.jsx`. Sustituir referencias visibles vinculadas al gimnasio por una métrica útil para la tienda. Propuesta: logro «Atención al cliente» por ventas registradas y estadística «Ventas este mes», si esas métricas se calculan correctamente por usuario; evitar reutilizar datos de asistencias como si fueran ventas. Confirmar el indicador elegido y revisar backend y logros relacionados.

## Consulta y descarga de comprobantes

- Incorporar un espacio para consultar los comprobantes de la tienda y filtrarlos por período y demás datos relevantes. El alcance de comprobantes de venta y compras recibidas debe confirmarse con el responsable.
- Priorizar descarga individual y por período, con PDF cuando exista una representación disponible y conservación de archivos electrónicos y constancias originales cuando corresponda. Un resumen generado por el sistema debe identificarse como tal, sin llamarlo comprobante oficial.
- Como opción adicional, permitir que el propietario registre su número y abra WhatsApp con un mensaje y enlace de descarga para enviárselo a sí mismo, o use la función de compartir del dispositivo si está disponible; el usuario debe confirmar el envío. No asumir que WhatsApp permite adjuntar automáticamente un archivo mediante un enlace simple. Para enlaces de documentos privados, considerar autenticación o enlaces temporales difíciles de adivinar y revocables, sin exponer datos sensibles en URLs permanentes. La descarga directa es prioritaria.
- El régimen de esta tienda aún es desconocido. Permitir configurarlo después de verificarlo y mantener desactivados los cálculos que dependan de él mientras no se conozca. Los vencimientos se consultan en el cronograma vigente según período y RUC, con posibles excepciones; no fijar fechas permanentes. [SUNAT: cronograma 2026](https://www.sunat.gob.pe/orientacion/cronogramas/2026/cObligacionMensual2026.html).

## Futuro: compras de proveedores y emisión propia

- Planificar la emisión de boletas y, cuando corresponda al régimen, facturas desde la plataforma para ventas de la tienda. Investigar la integración aplicable con SUNAT o servicios de emisión y validación; contemplar estados, constancias, errores, anulaciones y notas relacionadas. Un PDF generado localmente no es por sí solo un comprobante electrónico válido. [SUNAT: sistemas y OSE](https://cpe.sunat.gob.pe/informacion_general/operador_servicios_electronicos).
- Distinguir documentos de venta emitidos por la tienda de los comprobantes de compra emitidos por sus proveedores. La tienda debe poder registrar y conservar los documentos que recibe; no emitirlos en nombre del proveedor. Una orden o pedido generado por la tienda es un documento interno diferente de una factura o boleta del proveedor.
- Planificar proveedores con identificación y datos de contacto, y compras con múltiples líneas: cada compra tiene su proveedor y cada línea su producto, cantidad, presentación, costo y otros datos necesarios. Un proveedor puede entregar productos de diversas marcas; un producto puede comprarse a distintos proveedores. Permitir buscar comprobantes por proveedor y producto sin generar una boleta por cada producto. Conservar datos históricos aunque cambien precios o proveedores.
- Estudiar el registro de recepción, diferencias, devoluciones, compras al contado o crédito y pagos parciales; vincular compra, comprobante, inventario y pagos sin duplicar stock ni gastos. Verificar con la tienda cómo ocurre realmente antes de fijar el flujo.
- Situación actual observada: el formulario de inventario registra compras por producto y deja proveedor o factura como nota opcional; revisar el código actualizado antes de diseñar el modelo futuro. `frontend/src/next/pages/Inventory.jsx`.
- Para la visita, preguntar por régimen y emisión actual; cómo llegan y se guardan comprobantes; cómo se piden y reciben productos de varios proveedores; presentaciones y unidades; diferencias, devoluciones, precios y descuentos; pagos al contado o crédito; obligaciones y trabajo realizado por el contador; y cuáles consultas y descargas necesita el dueño. No solicitar contraseñas.
