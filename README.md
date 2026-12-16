# TRAMA (`trama-app`) — `v1.1.1` Estable

> **Estado:** Versión **`v1.1.1` estable** (local-first, 100 % en español llano, estética Desert Dune, verificada en Chrome/Chromium). Ver historial completo de cambios en [CHANGELOG.md](./CHANGELOG.md).

**TRAMA** es un espacio visual conectado y local-first en español (estética cálida **Desert Dune**) que organiza iniciativas en la jerarquía **`Proyecto → Carpeta → Hilo`** y unifica dos escalas de trabajo dentro de cada **Hilo**:

- **Vistas operativas sincronizadas (9 Vistas):** `Mapa` (con conexiones y trazado ordenado 21/21 en el catálogo principal), `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`, `Deck` y `Presentación` operando sobre una base común de tarjetas, con edición rápida inline en Mapa e historial Undo/Redo independiente.
- **Lienzo espacial infinito y Nudos reactivos:** 35+ tipos de objetos (notas, texto enriquecido, Markdown, código, formas, contenedores `Marco` y `Espacio`, carriles, matrices, diagramas, 10 gráficos SVG con **barras agrupadas de 2 series**, **soporte de valores negativos con eje cero** en barras, ejes rotados y **leyendas responsivas en 2 filas** en torta/dona, ecuaciones, embebidos y bloques vivos conectados al Hilo —incluidas tarjetas vivas multi-Hilo y `Mapa vivo` con zoom/paneo interno—), selección múltiple por arrastre (*marquee*) e historial inversible `H1`, bordes semánticos por capa con tintes de tarjeta, tablas con **auto-ajuste de columnas** y formato numérico `es-AR`, conectores con **pastillas deslizables (`labelT`)** sin solapamiento sobre bloques y **Nudos reactivos** (grafo acíclico sin duplicar filas, **Tabla Maestra Consolidada** con edición bidireccional y alias de columnas, **Cuadro Resumen / Rollup** multi-moneda con fórmulas seguras, **Gráficos multi-Hilo**, **Alertas y Compuertas** y **Reglas asistidas en 1 clic** con «Revertir» atómico por deltas).
- **Proyectos, Entramado, Carpetas, Bolsillo, 54 Plantillas y Patrones de Sistema:** organización transversal por **Proyectos** con filtrado global en Hub y **Entramado por Proyecto** (carpetas arrastrables/redimensionables, Portales estrictamente estáticos con renderizado de `Marco` y `Espacio`), Bolsillo reutilizable entre Hilos y Lienzos, catálogo curado de **54 plantillas** (**21 Principales Híbridas** en 6 Pilares con base operativa + Lienzo sincronizado y etiquetas aisladas, más **33 Secundarias** visuales), **Patrones de Sistema** (**6 Patrones curados** multi-Hilo con Panel Ejecutivo vivo + **Mis Patrones propios** guardables desde Carpeta o selección acotada de Hilos y exportables en `.json` `trama-patron`) y motor global de **Comentarios con pines** (`Entramado`, `Lienzo`, `Mapa` y badges en `Documento`, `Tabla`, `Tablero` y `Galería`).

---

## Requisitos y navegador soportado

- **Node.js:** `>= 20.0.0` (fijado en `package.json`).
- **Navegador soportado en v1:** **Chrome / Chromium**.

---

## Comandos (Windows PowerShell)

Ejecutar dentro de `trama-app` usando `npm.cmd` y `npx.cmd` para evitar bloqueos de política de ejecución de scripts `.ps1`:

```powershell
# Instalar dependencias
npm.cmd install

# Servidor de desarrollo (puerto fijo 5175)
npm.cmd run dev

# Comprobación de tipos TypeScript
npx.cmd tsc -b

# Suite de tests unitarios (Vitest)
npm.cmd run test

# Benchmark opcional de carga (50 Hilos, 2.000 tarjetas, 500 objetos)
$env:BENCH='1'; npm.cmd run test; Remove-Item Env:BENCH

# Build de producción (tsc -b && vite build)
npm.cmd run build

# Previsualización local del build de producción (puerto fijo 5175)
npm.cmd run preview
```

---

## Puerto fijo `http://localhost:5175` y persistencia local-first

> **IMPORTANTE:** Tanto `npm.cmd run dev` como `npm.cmd run preview` están fijados en **`http://localhost:5175`** (`strictPort: true`).

TRAMA guarda todos tus datos localmente en el navegador, ligados estrictamente al origen (`http://localhost:5175`):

- **Estado del espacio de trabajo:** `localStorage` bajo la clave `trama_workspace_v1`.
- **Adjuntos multimedia del Lienzo (`media://`):** IndexedDB bajo `trama_media_v1`.

**Advertencia sobre pérdida de datos locales:**
- **Borrar los datos del sitio** en el navegador, abrir TRAMA en **otro puerto** o usar **otro navegador/perfil** equivale a no ver o perder los datos locales guardados.
- Se recomienda **exportar respaldos completos `.json` periódicamente** desde el Hub (*Respaldo e importación*).
- Si se detecta un archivo dañado en `localStorage`, TRAMA activa el modo de protección (pausa escrituras y limpieza de adjuntos, retiene una copia única en `trama_workspace_v1_corrupt`, y ofrece descarga cruda, botón directo **«Restaurar respaldo (.json)»** y vista contraíble).

### Limitación conocida en `v1.1.1`
- Los ajustes preestablecidos de tarjetas guardados en `mw_card_presets_v1` viven fuera de `WorkspaceState` y **no se incluyen en el respaldo `.json`** (previsto para el roadmap post-v1).

---

## Respaldos, exportación e importación

Desde **Hub → Respaldo / Importar**:
- **Exportar respaldo completo TRAMA (`.json`):** guarda Proyectos, Carpetas, Hilos, 9 Vistas, Lienzos (incl. `Espacios`, Nudos y `labelT`), Entramado (incl. marcos de carpetas redimensionados y vistas por Proyecto), Bolsillo, **Patrones propios**, Comentarios con pines y (opcionalmente) archivos multimedia de IndexedDB.
- **Restaurar respaldo completo (`.json` TRAMA):** valida y restaura el espacio completo (también saca a la aplicación del modo de protección si hubo corrupción de storage).
- **Patrones de Sistema individuales (`format: 'trama-patron'`, `.json`):** exporta e importa Patrones propios reutilizables tanto desde **Hub → Plantillas → Patrones de Sistema** como desde **Hub → Respaldo / Importar**.
- **Tableros y archivos externos:** importa archivos **«Hilo completo (.json)»**, tableros de otras apps (`.json`) y archivos `.md`, `.opml`, `.csv` y diagramas Mermaid `.mmd` como nuevos Hilos conservando propiedades y relaciones (`edges`), además de migración completa desde otra app vía DevTools.

Desde el menú de acciones dentro de un Hilo (**`…`**):
- **Exportar «Hilo completo (.json)» (`format: 'trama-hilo'`):** respaldo nativo 100% fiel de un Hilo individual (tarjetas, posiciones, colores, checklists, conexiones `edges`, comentarios y Lienzo completo).
- **Otras exportaciones por Hilo:** `.md`, `.csv` (con columnas opcionales `ID` y `ConectadoCon` para round-trip), `.ics`, `.png`, `.svg`, `.opml` (anidado por relaciones y con metadatos) y `.mmd` (Mermaid mapa y flujo).
- **Importación aditiva en el Hilo actual (*Importar archivos…*):** al importar `.json` de Hilo/Lienzo, `.mmd`, `.opml`, `.csv` o `.md`, suma las tarjetas, conexiones (`edges`), comentarios y objetos del Lienzo en una zona libre a la derecha sin sobrescribir lo existente (y rechaza archivos binarios como `.png` con un aviso en español).

---

## Atajos de teclado principales

- **`Ctrl/Cmd + Z`:** Deshacer (independiente en Vistas del Hilo y en Lienzo; fuera de campos de texto para respetar el deshacer nativo del navegador).
- **`Ctrl/Cmd + Y` / `Ctrl/Cmd + Shift + Z`:** Rehacer.
- **`Supr` / `Backspace`:** Eliminar elemento/conector seleccionado (fuera de campos editables).
- **`Esc`:** Cancelar modo de pin, herramienta activa o cerrar menús/paneles flotantes.
- **Rueda del ratón / arrastre en Lienzo, Entramado y bloque `Mapa vivo`:** Zoom alrededor del cursor y paneo espacial.
