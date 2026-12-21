# Changelog — TRAMA (`trama-app`)

Todos los cambios relevantes posteriores a `v1.0.0` están documentados en este archivo.
TRAMA mantiene **retrocompatibilidad completa de respaldos (`schemaVersion = 1`)** desde `v1.0.0` en adelante.

---

## [`Unreleased`] — Posterior a `v1.1.1`

### Agregado y Mejorado
- **Tarjeta Web Expandible + Google Drive / Workspace y Vista Rápida (`6db58ec`):**
  - Motor puro `src/utils/webEmbedResolver.ts` con auto-resolución para 11 proveedores (Google Drive archivos y carpetas `#grid`/`#list`, Google Docs y Sheets `/preview` + `/edit?rm=minimal` con `?gid=`/`#gid=`, Google Slides, Google Maps regional + zoom `z`, Figma, YouTube, Vimeo, Miro y PDF directo) + web estándar, validación estricta de esquemas y bloqueo `blockedSameOrigin`.
  - Tarjeta `webpage` plegada por defecto al abrir un Hilo (`0 RAM`), separación estricta entre geometría proyectada (`projectWebpageObjectBounds`) y tamaño expandido persistido (`C-1`), proyección compacta en Portales estáticos del Entramado (`C-2`), escudo interactivo, modo `Solo marcador` (`webBookmarkOnly`) y `WebFocusModal` lazy vía `createPortal` con captura de teclado (`Shift + Espacio` / `Esc`, `C-3`).
  - `UrlQuickPreviewButton` (SVG inline `14×14`) y `WebQuickPreviewProvider` en Tabla, Inspector de tarjeta, mini-Tabla viva, Galería PDF/URL, Tabla de Nudos y Tarjetas vivas.
- **Crear Mapa Avanzado y Tarjeta Viva Enriquecida (`6db58ec`):**
  - Motor puro `src/utils/advancedMapBuilder.ts`: conversión atómica en 1 `batch` (`Ctrl+Z`) de cualquier bloque `Mapa vivo` en 1 Marco contenedor (`advancedMapFrame`) + `N` tarjetas vivas (`hilo-card`) con detección de clusters de Tabla (`55×65 px`), BFS tolerante a ciclos, garantía de 0 solapamientos y sincronización manual estrictamente aditiva (`A-3`).
  - `LiveHiloCardBody.tsx` conmutable entre Resumen y Editor scrolleable (`.lienzo-inner-scroll`) de propiedades y checklist con draft local + `useRegisterFlush`.
- **Gobernanza magra, presupuesto de bundle y blindaje automatizado de contratos:**
  - `HubPage` desacoplada con `lazyWithRetry` en `src/App.tsx` para reducir sustancialmente el peso del chunk inicial `index-*.js`.
  - `GEMINI.md` simplificado exclusivamente a reglas activas e invariantes, plantillas versionadas en `docs/plans/` (`_PLANTILLA_TRIAGE.md` y `_PLANTILLA_PLAN.md`), matriz exhaustiva de portabilidad (`portabilityContract.test.ts` tipada sobre `keyof LienzoObject`) y suite `workflowStateE2E.test.ts`.

---

## [`v1.1.1`] — 2026-12-15 (Estable · Parche de Estabilidad y Pulido)

Parche certificado sobre `v1.1.0` (`ed7e9f3`) resolviendo todos los hallazgos no bloqueantes de la auditoría de segunda opinión con **0 cambios en archivos protegidos** (`InteractiveWorkspace.tsx`, `cardProperties.ts`, `vite.config.ts`) y `dist/assets/index-*.js < 500 kB`.

### Corregido y Mejorado
- **Pastillas de conectores limpias en los 6 Patrones Curados (`M-1`):**
  - Reconectados los 6 cables horizontales largos (`row2[0] → col3`) desde su tarjeta `exec-ref-sX` equivalente en el Marco superior (`Plan E1–E8`, `Flujo de Caja`, `Control de Calidad`, `Compulsa`, `Ciclos` preservando `columnAliases`, y `Catálogo SUB`) y calibrados en el pasillo superior libre `y ∈ [174, 218]`.
  - Pasados ambos cables `Desde Tabla Maestra` → gráfico (`#3` y `#5`) a `curve: 'elbow', labelT: 0.71` (`y = 600`, corredor libre `584..608`) y calibrado `Capacidad` en Patrón `#2` (`curve: 'curved', labelT: 0.32`) para evitar cercanía con `Cobranzas`.
  - Añadida guarda geométrica automatizada global en `src/data/patterns/__tests__/catalog.test.ts`: verifica en los 6 Patrones (`sample` + `skeleton`) que `0` pastillas caigan dentro de bloques ajenos y que toda pareja hermana del mismo corredor guarde `Δx ≥ 120 px`.
- **Saneamiento defensivo de `localStorage` y recorte `labelT` (`B-1` / `B-2`):**
  - Endurecidos `normalizeLienzo` y `normalizeEntramado` en `src/data/store.ts` con filtrado defensivo sobre `objects`, `connectors`, `comments`, `spaces` (defaults `Espacio` / `#2a9d8f`) y `portals`, preservando compatibilidad con `fromId`/`toId` legados de `backup-v1.0.0.json`.
  - Helper inline `sanitizeLabelT` (sin importar `connectorGeometry.ts` ni `dompurify` en el chunk inicial) que acota `labelT` en `[0.15, 0.85]` o elimina valores no finitos tanto en conectores de Lienzo como en conexiones de Entramado.
- **Soporte de valores negativos en gráficos de barras (`B-3`):**
  - Nuevo módulo puro `src/utils/chartBarGeometry.ts` + integración en `ChartWidget.tsx` para `kind === 'bar'` (1 serie y 2 series agrupadas): calcula eje cero proporcional, proyecta barras negativas hacia abajo (`opacity: 0.78`) sin pisar etiquetas del eje X, añade guía punteada base + rótulo `0` y preserva tooltips `es-AR` con signo `−`. 100 % idéntico píxel por píxel cuando todos los valores son `≥ 0`.

### Verificación de Certificación `v1.1.1`
- `npx.cmd tsc -b`: **0 errores**.
- `npm.cmd run test`: **34/34 suites aprobadas — 184 passed | 1 skipped (185)** *(incluye `backup-v1.0.0.json`, `hilo-completo-v1.0.0.json` y `backup-v1.1.0.json`)*.
- Benchmark (`BENCH=1`, 50 Hilos · 2.000 tarjetas · 500 objetos): **`841,2 KB` (`16,4 %` de `5 MB`)**.
- `npm.cmd run build`: **0 warnings**, `dist/assets/index-*.js < 500 kB`, 18 chunks lazy separados, `dist/index.html`, `dist/hub/index.html` y `dist/404.html` presentes.

---

## [`v1.1.0`] — 2026-12-10 (Estable · Plantillas v2, Patrones, Nudos, Proyectos y Lienzo Avanzado)

Evolución mayor sobre `v1.0.0` (`a2e9f06` → `ed7e9f3`, 7 commits verificados) manteniendo `schemaVersion = 1` y 100 % de compatibilidad con respaldos `v1.0.0`.

### Punto 1 — Catálogo Modular de Plantillas v2 (`f76ff5e`)
- Rediseño modular en `src/data/templates/` con **54 plantillas curadas**: **21 Principales Híbridas** (en 6 Pilares: Gestión de Proyectos, Operaciones y Contabilidad, Arquitectura y Diseño, Obra y Sitio, Cuadrillas e Inventario, Legales y Documentación) + **33 Secundarias** visuales.
- Modos **Con ejemplo realista (`sample`)** y **Solo estructura mínima (`skeleton`)**, inserción **Opción B** en Hilos existentes con `originBlockId` remapeado y **«Revertir»** atómico, etiquetas aisladas por Hilo (`WeaveSpace.cardLabels`) y 8 convenciones de datos preparadas para Nudos (números puros + `Moneda` separada, `Código` unificado, ejes ortogonales y compuertas).

### Punto 2 — Patrones de Sistema Multi-Escala (`afd1df3`)
- **6 Patrones Curados** listos en 1 clic (`Obra Residencial Integral`, `Gestión Integral de Estudio / Empresa`, `Dirección de Obra y Control Técnico en Campo`, `Licitación, Contratos y Abastecimiento`, `Lanzamiento de Producto / Proyecto Ágil`, `Proyecto Ejecutivo, Catálogo Técnico y Permisos`) que despliegan de forma estrictamente aditiva 1 Carpeta, sus Hilos operativos, un Panel Ejecutivo vivo y la topología en Entramado con **«Revertir»** atómico.
- **Mis Patrones propios** guardables en `WorkspaceState.customPatterns` desde cualquier Carpeta o selección de Hilos, y portables individualmente vía `.json` (`format: 'trama-patron'`).

### Punto 3 — Conectores Reactivos Nudos (`768d105`)
- Motor reactivo derivado exclusivo del Lienzo (`src/utils/nudoEngine.ts`, `src/utils/nudoRules.ts`) sobre `LienzoConnector` (`kind: 'nudo'`), sin duplicar filas y con detección de bucles (grafo acíclico DAG).
- **4 receptores nativos:** **Tabla Maestra Consolidada** (`nudo-table`, edición bidireccional + alias de columnas), **Cuadro Resumen / Rollup** (`nudo-rollup`, agrupación automática por moneda y fórmulas seguras vía `mathEval.ts`), **Gráficos multi-Hilo** (`chart` con selector de moneda) y **Alertas y Compuertas** (`nudo-alerts` accionables en 1 clic).
- **Reglas asistidas en 1 clic** (`card-to-card` y `match-by-key`) con ejecución atómica por deltas y guard optimista **«Revertir»**, más renderizado `readOnly` en Portales estáticos del Entramado.
- Los **6 Patrones Curados** enriquecidos de fábrica con Nudos reactivos precableados y primera rectificación de nomenclatura a español llano (eliminando `DAG`, `QA/QC`, `Sprint`, `ODC`, `CLM`, `OC`, `RAID`).

### Olas 1–4 — Formato `es-AR`, UX de Nudos/Gráficos, Multiselección `H1` y Proyectos (`6b4a1d3`)
- **Formato numérico `es-AR`** (`2.400.000,0`) en tablas vivas, Tablas Maestras, gráficos y editor `FormattedNumberInput`.
- **Mejoras en Nudos y gráficos:** selectores desplegables de columnas numéricas/texto en el Inspector y editor del cable sincronizado, eliminación de solapamiento de etiquetas en ejes de gráficos (`shouldRotateAxis`), reemplazo de `P&L con signo` por español llano y alineación de botones `Tarjeta viva` / `Ref. a Hilo`.
- **Multiselección en Lienzo (`H1`):** ventana de selección por arrastre (*marquee*) y `Shift+clic` con movimiento/borrado grupal inversible en el historial `H1`.
- **Jerarquía `Proyecto → Carpeta → Hilo`:** entidad `WeaveProject` en Hub (`ProjectManageModal`), filtrado global por Proyecto, `entramado.projectViewports`, acotación de selectores de Hilo origen al Proyecto/Carpeta activa y reordenamiento del panel lateral del Hub.

### Olas 5, 5b y 5c — Bordes Semánticos, Pastillas `labelT`, Tablas/Gráficos, Español Llano y Mapas 21/21 (`fdcbaec`)
- **Ola 5 — Estética semántica y contenedores:** bordes por capa (`3 px` naranja `#ee7c2b` en bloques vivos, `3 px` turquesa `#2a9d8f` en receptores/gráficos Nudo), corrección de `frame.borderColor`, tintado opaco de widgets, Inspector reorganizado (`Capa → Borde → Colores`, `Exportar` al final, `Presets rápidos` como desplegable), **pastillas arrastrables `labelT`** en Lienzo (`H1`) y Entramado, y contenedores **`Marco` «Hilos de referencia» + `Espacio` «Panel de trabajo»** en los 6 Patrones y Portales estáticos.
- **Ola 5b — Gráficos, tablas y español llano total:** leyendas HTML flex en 2 líneas + guardas 100 %/0 en torta/dona, **auto-ajuste compacto de columnas `<colgroup>`** en `LiveHiloViewWidget` y `NudoTableWidget`, y limpieza completa de nomenclatura (`Lista de Repasos`, `Consulta Técnica`, `Plan Anticipado`, `Muestras y Fichas`, prefijos `CT-` / `MF-`).
- **Ola 5c — Optimización Patrones `#2`–`#6` y Mapas 21/21:** **barras agrupadas de 2 series** con guardas SVG en `ChartWidget`, alias de columnas en Patrón `#3` (`N° Ref → Código`, `Etapa / Rubro → Etapa`), columna `Adjudicado` viva en Patrón `#4`, y conexiones ordenadas en vista Mapa en las **21/21 Plantillas Principales**.

### Cierre de Certificación `v1.1.0` (`ed7e9f3`)
- Espaciado verificado sin solapamientos en vista Mapa (`C-1`, guarda geométrica 21/21 en `catalog.v2.test.ts`), actualización de registros y congelamiento del fixture de regresión `backup-v1.1.0.json` (`C-2`).

---

## [`v1.0.0`] — 2026-12-01 (Base Estable Inicial)

- Lanzamiento inicial local-first en español con estética **Desert Dune**, puerto fijo `http://localhost:5175`, 9 Vistas operativas sincronizadas (`Mapa`, `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`, `Deck`, `Presentación`), Lienzo infinito multi-objeto con historial inversible `H1`, Entramado con Portales estáticos, Bolsillo transversal, motor global de Comentarios con pines, almacenamiento multimedia `media://` en IndexedDB, resiliencia ante corrupción con cuarentena (`trama_workspace_v1_corrupt`), fronteras `ErrorBoundary` en 3 niveles y respaldos/exportaciones completas (`.json`, `.md`, `.csv`, `.opml`, `.mmd`, `.ics`, `.png`, `.svg`).
