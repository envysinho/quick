# Estilo de la interfaz nueva (`frontend/src/next`)

Guía de diseño de la interfaz "nueva" de M Club Gym: estilo iOS con Liquid Glass. Sirve para
mantener todo consistente al agregar pantallas y como base para la app nativa y para
un futuro paquete de diseño reutilizable.

> La interfaz clásica (`frontend/src/classic`) **no** sigue esta guía y no se modifica salvo
> que se pida de forma explícita. Las únicas piezas "nuevas" dentro de la clásica son el
> pop-out de invitación (`NewInterfacePromo`) y el mockup del selector (`InterfacePreview`).

Todo lo de estilo vive en `frontend/src/next/styles/global.css` (tokens, vidrio, animaciones)
y en `frontend/src/next/components/` (piezas reutilizables).

---

## 1. Principios

1. **iOS, no "web con adornos".** Fondo gris claro, tarjetas blancas sin borde, listas estilo
   Ajustes, hojas que suben desde abajo, botones redondos tipo píldora.
2. **El vidrio es solo para lo que flota.** Barra inferior, botón "+", botón de tema, menús,
   calendario, hojas. El contenido (tarjetas, listas) es sólido para que se lea bien.
3. **Un color con un significado.** Cada color indica una sola cosa en toda la app (ver 3.4).
4. **Movimiento con resorte, corto y opcional.** Todo lo animado respeta "Desactivar animaciones"
   y el ajuste de movimiento reducido del sistema.
5. **Nunca dejar a la persona sin navegación.** La barra inferior tiene una red de seguridad para
   tablets que la ubican mal (ver 7.1).
6. **Se trabaja por tandas y se revisa cada una.** No hacer commit ni push sin que se pida.

---

## 2. Tipografía, formas y espacio

- **Fuente:** Geist Variable (`@fontsource-variable/geist`), con `font-feature-settings: "ss01", "cv11"`.
- **Títulos** (`h1`–`h3`): `letter-spacing: -0.015em`. Títulos de pantalla grandes y en negrita
  (`text-2xl`/`text-3xl font-bold tracking-tight`); cifras destacadas con `tabular-nums`.
- **Texto secundario:** `text-muted-foreground`, `text-sm`. Etiquetas de sección en mayúsculas
  pequeñas (`text-[13px] font-medium uppercase tracking-wide`).
- **Radio base:** `--radius: 0.875rem`. Escala: `sm` 0.6×, `md` 0.8×, `lg` 1×, `xl` 1.4×,
  `2xl` 1.8×, `3xl` 2.2×, `4xl` 2.6×.
  - Tarjetas grandes: `rounded-3xl`. Hojas: `rounded-t-[2rem]`. Botones y barras: `rounded-full`.
- **Sombras:** casi ninguna (`--shadow-soft` mínima en claro, nula en oscuro). La profundidad
  la da el vidrio, no las sombras.

---

## 3. Color

### 3.1 Superficies (claro / oscuro)

| Token | Claro | Oscuro |
|---|---|---|
| `--background` | `#f2f2f7` | `#000000` |
| `--card` | `#ffffff` | `#1c1c1e` |
| `--popover` | `#ffffff` | `#2c2c2e` |
| `--foreground` | `#1c1c1e` | `#f2f2f7` |
| `--muted` / `--secondary` / `--accent` | `#efeff4` / `#e9e9ee` | `#2c2c2e` |
| `--muted-foreground` | `#6c6c70` | `#98989f` |
| `--border` | `#e5e5ea` | `#38383a` |
| `--input` | `#d1d1d6` | `#48484a` |
| `--destructive` | `#ff3b30` | `#ff453a` |

Las tarjetas no llevan borde: el contraste con el fondo gris es suficiente.
El modo oscuro se activa con la clase `.dark` en `<html>` (`useTheme`).

### 3.2 Acento (color de la app)

`--primary` cambia según el acento que la persona elige en **Perfil** (`html[data-accent]`,
hook `useAccent`). Por defecto, morado.

| Acento | Claro | Oscuro |
|---|---|---|
| morado (por defecto) | `#8944ab` | `#bf5af2` |
| azul | `#0066d6` | `#0a84ff` |
| verde | `#248a3d` | `#30d158` |
| naranja | `#c93400` | `#ff9f0a` |
| rosa | `#d30f45` | `#ff375f` |
| índigo | `#3634a3` | `#5e5ce6` |

Reglas: en claro, texto blanco sobre el acento (contraste AA); en oscuro, el tono brillante de
iOS con **texto oscuro** encima (`--primary-foreground`). Nunca usar un morado fijo en
componentes: usar `primary` para que siga la elección.

### 3.3 Colores de sistema iOS

`ios-blue`, `ios-green`, `ios-orange`, `ios-red`, `ios-purple`, `ios-teal`, `ios-indigo`,
`ios-pink`, `ios-yellow`, `ios-gray` (variables `--ios-*`, con versión clara y oscura).
Se usan como `text-ios-green`, `bg-ios-green/14`, etc. En `components/movements.jsx`, `TINTS`
da el trío listo (`text`, `soft`, `stroke`) por color.

### 3.4 Un color, un significado

- **Clientes:** azul. **Membresías:** naranja. **Renovaciones:** verde. **Productos:** rosa.
- **Por vencer:** rojo/naranja según urgencia. **Vencida (ya terminó):** **gris**, nunca rojo,
  para no confundirla con "por vencer".
- **Activa:** verde. **Presencia en línea:** punto verde.
- **Morado/acento:** acciones principales y "lo seleccionado".

---

## 4. Vidrio (Liquid Glass)

Clases en `global.css`. Todas tienen versión clara y oscura, un brillo en el borde superior
(`inset 0 1px 0`) y un **plan B sólido** cuando el navegador no soporta `backdrop-filter` o la
persona pidió menos transparencia (`prefers-reduced-transparency`).

| Clase | Para qué | Blur |
|---|---|---|
| `.glass` | Controles flotantes: barra inferior, botones redondos, píldora de impersonamiento, riel lateral | 22px |
| `.glass-tint` | Acción principal teñida con el acento (botón "+", "Ingresar", enviar). Fondo sólido primero y `color-mix` encima, para tablets viejas | 22px |
| `.glass-sheet` | Hojas grandes (ficha de cliente, formularios). Más opaca para leer texto | 40px (24px en celular) |
| `.glass-menu` | Menús desplegables y calendario. Blur más fuerte porque flotan sobre texto | 28px (20px en celular) |
| `.glass-active` | Elemento seleccionado dentro de una superficie de vidrio ("lente" más brillante) | — |
| `.glass-lens` | La lente deslizante de la barra de navegación | — |
| `.glass-pop` / `.glass-pop-item` | Animación de entrada de menús y filas (ver 5) | — |
| `.hero-today` | El único bloque de color fuerte de una pantalla (tarjeta "Ingresos" de Inicio): degradado del acento + brillo | — |

Reglas:
- Una pantalla tiene **un solo** bloque de color fuerte (`hero-today`); el resto, tarjetas blancas.
- En celular se baja el blur y se da su propia capa de GPU (`will-change: transform`) a hojas
  y menús: un blur de 40px a todo el ancho es lo más caro de pintar.
- No poner vidrio sobre fondo liso sin nada detrás: se ve como un gris sucio. Funciona
  porque hay contenido que pasa por debajo.

---

## 5. Animación

### 5.1 Curvas y tiempos

| Uso | Duración | Curva |
|---|---|---|
| Menú/calendario aparece (`glass-pop`) | 420 ms | `cubic-bezier(0.34, 1.3, 0.5, 1)` (resorte suave) |
| Menú/calendario se cierra | 180 ms | `ease-in` |
| Filas del menú (`glass-pop-item`) | 300 ms, **llegan una por una** | `ease-out` |
| Hoja (sheet) sube/baja | 300 ms | `cubic-bezier(0.32, 0.72, 0, 1)` (estilo iOS) |
| Menú "+" de la barra | 420 ms | `cubic-bezier(0.34, 1.3, 0.5, 1)` |
| Botón "+" / enviar al pulsar | 300 ms, `active:scale-90` | `cubic-bezier(0.34, 1.45, 0.5, 1)` |
| Lente de la barra, al crecer al tocar | 280 ms | `cubic-bezier(0.34, 1.45, 0.5, 1)` |
| Lente de la barra, al deslizar entre pestañas | 480 ms, se estira en el eje del movimiento (máx. ×1.3) | `cubic-bezier(0.34, 1.3, 0.5, 1)` |
| Barra inferior se encoge a círculo | 560 ms | resorte; tras 5 s sin tocar |
| Barra inferior vuelve | al subir el scroll o tocar | — |
| Login: letra al escribir | 260 ms | `cubic-bezier(0.16, 1, 0.3, 1)` |

Patrones:
- **Los menús "crecen" desde el control que los abrió** (`transform-origin: var(--transform-origin)`),
  empezando en `scale 0.4`.
- **Pulsar = encoger.** Todo lo tocable usa `active:scale-95` o `active:scale-90`.
- **La barra inferior se esconde al bajar el scroll** (48 px) como Safari y se encoge a un
  círculo tras 5 s de inactividad; al tocarla se expande.
- La lente de la barra sigue el dedo al arrastrar y, al soltar, selecciona la pestaña de abajo.

### 5.2 Respeto al movimiento

- Perfil → **"Desactivar animaciones"** pone `data-motion="off"` en `<html>`: todo dura 1 ms.
- `prefers-reduced-motion: reduce` del sistema se respeta igual.
- En JavaScript, usar `prefersNoMotion()` (`hooks/useMotion.js`) antes de animar a mano.
- Toda animación nueva en CSS debe tener su bloque `@media (prefers-reduced-motion: reduce)`.

---

## 6. Componentes

En `frontend/src/next/components/`:

| Pieza | Qué es |
|---|---|
| `icons.jsx` | Iconos **Phosphor** con los nombres que usaba lucide. Peso `regular`; `fill` para activos y énfasis. Tamaños comunes: `size-4`–`size-7`. No cambiar de librería |
| `ui/sheet.jsx` | Hoja (base-ui). `presentation="card"` = estilo de la app (ver 7.2) |
| `ui/*` | Avatar, badge, botón, tarjeta, combobox, menú, popover, etc. |
| `ios-form.jsx` | `SheetIntro`, `FormSection`, `FormRow`, `FormSelect` (menú de vidrio), `FormDate`, `IosSwitch`, `NumberWheel`, `SheetSubmit` y las clases `fieldInputClass`, `groupRowClass` |
| `IosCalendar.jsx` | Calendario propio, con `glass-menu glass-pop` |
| `StatTile.jsx`, `PageCard.jsx`, `FilterTabs.jsx`, `ItemActions.jsx` | Bloques de pantalla |
| `movements.jsx` | `TINTS`, `MOVEMENT_STYLES` y `MovementRow` (fila de movimiento estándar) |
| `DayNavigator.jsx`, `MonthNavigator.jsx` | Navegación por día y por mes (zona Lima) |
| `Toast.jsx` | `showToast`, `copyWithToast`, `ToastHost` |
| `BottomNav.jsx`, `SideRail.jsx`, `AppHeader.jsx` | Navegación (ver 7) |
| `SupportSheet.jsx` | Chat de soporte: burbujas, bandeja, selector de personas |

Patrones de pantalla:
- **Inicio:** tarjetas tipo app Salud (etiqueta con color + cifra grande + detalle), un `hero-today`.
- **Listas:** estilo Ajustes: filas con icono redondo de color suave, separador fino
  (`border-border/70`) que no toca el borde izquierdo ni la última fila, chevron `›` a la derecha.
- **Tablas → listas** en celular y tablet. Paginación = botón "Ver más".
- **Buscador:** estilo iOS, ancho completo bajo el título (centrado y de 40rem en computador).
- **Formularios:** dentro de una hoja; secciones agrupadas, interruptores `IosSwitch`, selects de vidrio.
- **Avatares:** foto si existe, si no, iniciales sobre `bg-primary/12`.
- Iconos en círculo de color suave (`bg-ios-x/12 text-ios-x`), **no** en cuadrados de color.

---

## 7. Adaptación a pantallas

Puntos de corte y variantes (en `global.css` y Tailwind):

- **`< 64rem` (celular y tablet vertical):** barra inferior flotante (`BottomNav`).
- **`≥ 64rem` (computador y tablet horizontal):** riel lateral derecho (`SideRail`) con el "+".
- Variante **`tablet-land`**: `≥ 64rem` **y** `(pointer: coarse)`, solo tablets en horizontal.
- Variante **`top-nav`**: igual que la anterior **y** `data-nav="top"`. La opción "Barra
  superior" de Perfil **solo existe en tablets**; en computador con ratón no existe ni se muestra.

### 7.1 Barra inferior

- Píldora de vidrio con las secciones fijas (`dashboard`, `clients`, `products`, `validation`) más
  el botón "+" redondo y separado a la derecha. En iPad va de borde a borde con el "+" a la derecha:
  **no rediseñarla**.
- El menú "+" crece hacia arriba desde el botón (Nueva venta, Nuevo cliente, Nuevo producto,
  Renovar membresía, según el rol).
- **Red de seguridad:** se dibuja directo en `<body>` (portal). Si bajo 1024 px no está a la
  vista (navegador que la ubica fuera de pantalla), se fija al borde inferior de la parte
  visible con estilos simples (`useGuaranteedBar`). No se activa con pinch-zoom ni con el
  teclado abierto.

### 7.2 Hojas (sheets)

- Celular y tablet vertical: suben desde abajo, a todo el ancho, **solo esquinas superiores
  redondeadas**, pegadas al borde inferior.
- Computador y tablet horizontal: **idénticas**, pero a media pantalla de ancho
  (`clamp(34rem, 50vw, 44rem)`) y centradas. **Nunca flotantes con las 4 esquinas redondas.**
- Alto máximo `88dvh`; el chat usa `h-[88dvh]` y sube con el teclado.

---

## 8. Chat de soporte (referencia de comportamiento)

- Burbujas: propias en `bg-primary`, ajenas en `bg-foreground/[0.07]`; esquina inferior de la
  burbuja más cuadrada del lado de quien habla; hora solo al final de cada grupo; separador por día.
- Carga los últimos 30 mensajes; arriba, "Ver mensajes anteriores" (y carga al subir con el
  dedo). Al agregar mensajes viejos la lectura no salta.
- Baja directo al último mensaje al enviar o recibir, y se queda abajo mientras el teclado o el
  cuadro de texto cambian de tamaño; si la persona sube a leer, deja de seguirla.
- Enter envía en computador; en pantalla táctil agrega línea. El cuadro usa `text-base`
  (16 px) para que iOS no haga zoom al enfocar.
- "En línea" = punto verde en el avatar; presencia solo visible para la cuenta principal.

---

## 9. Qué se probó y se descartó (no repetir)

- Cuadrados de color como iconos (IconBadge) → rechazado; usar círculos suaves.
- Rediseñar la barra inferior de iPad → rechazado; se restauró la original.
- Hojas flotantes con las 4 esquinas redondas en computador → rechazado.
- Login rediseñado → rechazado; el login es el original.
- Barra superior en computador → no debe existir.
- Mockup de la interfaz nueva en el selector con barra lateral → rechazado; el mockup debe
  mostrar vidrio (fondo de colores, tarjetas translúcidas, barra inferior).
- Animación suave de "bajar al último mensaje" en el chat → se cortaba con el teclado; ahora es directo.

---

## 10. Lista de verificación al crear una pantalla o pieza

- [ ] Usa `primary`, `ios-*` o `TINTS`; ningún color fijo suelto.
- [ ] Funciona en claro y oscuro.
- [ ] Tarjetas sólidas; vidrio solo si flota.
- [ ] Pulsar = `active:scale-*`; animaciones con resorte y con su bloque de movimiento reducido.
- [ ] Probada en celular (`< 40rem`), tablet vertical, tablet horizontal y computador.
- [ ] Respeta `prefersNoMotion()` si anima con JavaScript.
- [ ] Tiene plan B sin `backdrop-filter`.
- [ ] Texto en español neutro, sin jerga, y cifras con `tabular-nums`.
