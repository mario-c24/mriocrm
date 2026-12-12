# MiCRM · Sistema de diseño (v0.2)

## Principios (de la revisión de guías de paneles tipo Power BI y de apps como Linear, Notion o Attio)
1. **Jerarquía:** lo más importante arriba a la izquierda. Orden del Panel: acciones rápidas → 4 tarjetas KPI → 2 gráficos → 2 listas (8 elementos, nunca más de 8 visuales por pantalla).
2. **Paleta corta y semántica:** azul = acción/selección, verde = positivo, ámbar = atención, rojo = atrasado/error. Nada de arcoíris.
3. **El color nunca va solo:** todo estado lleva etiqueta de texto y las leyendas muestran la cifra.
4. **Cristal moderado:** el desenfoque y la transparencia sirven al fondo, nunca a costa de la lectura (contraste AA).
5. **Móvil pensado aparte:** barra inferior, objetivos táctiles de 44–46 px, fichas como hoja inferior, texto de 16 px en campos.
6. **Movimiento discreto** y desactivable (respeta "reducir animaciones" de Windows).

## Paleta (códigos)
| Rol | Oscuro | Claro |
|---|---|---|
| Texto | `#E8EEF7` | `#0F1B2D` |
| Texto atenuado | `#9FB0C7` | `#4A5B73` |
| Acento (azul) | `#6FA3FF` | `#1E56C8` |
| Texto sobre acento | `#06101F` | `#FFFFFF` |
| Éxito | `#3FD1A0` | `#0E7A55` |
| Atención | `#F0B955` | `#8A5A00` |
| Peligro | `#FF7A8F` | `#B4233F` |
| Fondo sólido | `#0A1220` | `#EEF3F9` |
Base de marca: azul marino `#0B1B33`, azul grisáceo `#5B7A9D`, grafito `#11151C`, gris claro `#F2F5F9`, blanco.

Estados de cliente (oscuro / claro): nuevo `#7C96B8`/`#5B7A9D` · potencial `#6FA3FF`/`#2F6BDB` · activo `#3FD1A0`/`#0E7A55` · recurrente `#4CC3D9`/`#0B7F96` · inactivo `#6B7A90` · preferencial `#A9C4F5`/`#6C8FD6` · pendiente de seguimiento `#F0B955`/`#B07400`.

**Contraste medido (WCAG, sobre color sólido):** todas las parejas texto/fondo, acento y semánticas en ambos modos ≥ 4,5:1 (rango 4,97–16,09). Sobre la imagen de fondo el contraste depende del velo; se puede subir en Ajustes → Apariencia.

## Tokens
Radios 20/14/10 px · espaciado 4/8/12/16/24/32 · tipografía Segoe UI Variable (con respaldo) · cristal: `--glass`, `--glass-main`, `--glass-2` y `--sheet` (hojas opacas) en `src/renderer/styles.css`.

## Puntos de quiebre
- ≥ 1101 px: barra lateral con texto, ficha de cliente en columna.
- 761–1100 px (tableta): barra lateral de iconos, ficha como panel lateral flotante.
- ≤ 760 px (móvil): barra de navegación inferior, ficha como hoja inferior, tarjetas KPI 2×2.

## Fondo animado
Imagen con deriva lenta (zoom/desplazamiento), tres haces de luz que "respiran" y 36 motas de polvo en un canvas a ~30 fps. Solo usa `transform`/`opacity`; se detiene con la ventana oculta o con "reducir animaciones". Modos: Animado · Imagen fija · Color liso. Imágenes: `src/renderer/assets/bg-wide.jpg` (panorámica) y `bg-tall.jpg` (vertical).
Nota: la foto original es vertical y de baja resolución (675×1200); para un fondo más nítido en monitores grandes conviene aportar una versión ≥ 1920×1080.
