<div align="center">

<img src="docs/logos/quick-circle.png" alt="quick" width="104" height="104" />

# quick

**Sistema web para tiendas con cuentas de crédito para clientes, con diseño Liquid Glass.**
Ventas, cuentas por cobrar, inventario, caja y reportes en una sola aplicación, rápida y pensada para el celular y la tablet.

</div>

---

## Para qué sirve

quick es un sistema web para llevar una tienda día a día: saber qué se vendió hoy, qué clientes deben y cuánto, quién tiene que pagar esta semana y cuánto hay en caja. Todo en un solo lugar, sin cuadernos ni hojas de cálculo.

- **Inicio** — El día de un vistazo: ventas de hoy, cuentas por cobrar, clientes que deben pagar pronto con aviso por WhatsApp, y los últimos movimientos.
- **Cuentas de clientes** — Una cuenta por cliente: se le cargan las compras a crédito, se registran los pagos y la cuenta se cierra sola cuando el saldo llega a cero. El vencimiento se ve con colores: verde, naranja, rojo o gris si ya venció.
- **Recibos y estados de cuenta** — Recibo por cada pago y estado de cuenta en PDF, con el nombre de la tienda. Son documentos internos: no son boleta ni comprobante de SUNAT.
- **Clientes** — Ficha de cada cliente con su cuenta, su saldo y su historial.
- **Productos e inventario** — Catálogo con precio y costo, stock, entradas y ajustes, para ver la ganancia real de cada venta.
- **Ventas y caja** — Ventas al contado en efectivo o Yape, o cargadas a la cuenta del cliente; apertura y cierre de caja por día y registro de gastos.
- **Movimientos** — Todo lo que pasó en la tienda. Lo que se anula no se borra: queda tachado con su motivo y fuera de los totales.
- **Reportes** — Vendido, cobrado y por cobrar; ganancia; productos más vendidos y clientes que más compran.
- **Equipo** — Usuarios con distintos permisos (sudo, dueño, supervisor y vendedor), foto de perfil, quién está en línea y un chat de soporte.

## Estilo

La interfaz está pensada como una app nativa de iOS, llevada a la web.

- **Liquid Glass.** Vidrio translúcido en todo lo que flota: la barra de navegación, los menús, el calendario y las hojas.
- **Movimiento con resorte.** Animaciones suaves y cortas que se sienten naturales, y que se pueden desactivar desde el perfil.
- **Claro y oscuro,** con seis colores de acento para elegir; el morado es el de origen.
- **Listas y tarjetas limpias.** Fondo suave, tarjetas blancas sin bordes y listas al estilo Ajustes de iOS, con iconos Phosphor.
- **Hecho para el celular y la tablet.** Barra inferior flotante en pantallas chicas y menú lateral flotante en pantallas grandes.
- **Accesible.** Respeta el movimiento y la transparencia reducidos que pide el sistema.

---

## Ficha técnica

| | |
|---|---|
| **Interfaz** | React 18 · Vite · Tailwind CSS 4 · Base UI · Phosphor Icons |
| **Servidor** | Java 21 · Spring Boot · Spring Security con JWT · JPA |
| **Base de datos** | PostgreSQL |
| **Despliegue** | Docker · Dokploy |

<div align="center">

<br />

Diseñado y desarrollado por **[envysinho](https://github.com/envysinho)**

</div>
