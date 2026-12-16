# TRAMA (`trama-app`) — Contexto Maestro del Proyecto (`v1.1.1` Estable)

> **Estado oficial:** **TRAMA `v1.1.1` estable** (ciclos `v1.0.0` + Puntos 1–3 + Olas 1–5c + parche de estabilidad `v1.1.1` completados, certificados y etiquetados en `main` con tag `v1.1.1`; historial completo en [`CHANGELOG.md`](./CHANGELOG.md)).  
> **Alcance multi-root:** estas reglas aplican **exclusivamente a la raíz `trama-app/`** y no deben imponerse sobre otros repositorios del workspace.  
> **Directorio de trabajo (`CWD`):** todo comando `npm.cmd` / `npx.cmd` / `git` referido a TRAMA debe ejecutarse dentro de `D:\NetworKnight\Documents\Antigravity\trama-app`.

## 1. Qué es TRAMA, Alcance (v1) y Documento Rector
**TRAMA** unifica las capacidades operativas multi-vista de `mindweaver-space` (escala micro/operativa) con el lienzo infinito multi-objeto de `boardos-app` (escala macro/espacial).

- **Idioma oficial v1:** 100% español en UI visible mediante diccionario ligero `src/i18n/es.ts` (`t(key)`). Los enums internos (`'Backlog' | 'In Progress' | 'Done'`, `'Low' | 'Medium' | 'High'`) se mantienen en inglés; nunca escribir texto visible de UI en inglés fuera de `src/i18n/`. (Versión en inglés diferida a Fase 2).
- **Estética oficial v1:** Tema claro cálido **Desert Dune** (`#f2e1c1`, acento `#ee7c2b`, teal `#2a9d8f`, azul `#3b7a9e`, tipografía `Lexend` + `Nunito`) unificado en toda la app, incluyendo el Lienzo (con tokens CSS estructurados para tema oscuro futuro).
- **Exclusiones explícitas v1:** Sin secciones de marketing comercial, planes de precios ni licencias (solo portada interactiva en `/`). Cuentas de usuario/Auth, integración con IA, escalado S/M/L de plantillas, comentarios sobre texto resaltado y migración de `mw_card_presets_v1` quedan fuera de v1.
- **Documento rector y decisiones cerradas (`D1–D10`, `P1–P6`):** Ninguna implementación debe contradecir ni reabrir decisiones ya aprobadas sin instrucción explícita del usuario:
  - Inicio limpio con datos seed en español (sin auto-migración desde `localStorage` previo).
  - Bloques `hilo-view` en el Lienzo con mini-vistas ligeras propias (sin embeber el monolito de Vistas), incluido `Mapa vivo` interactivo (zoom/paneo interno) en el Lienzo frente a **Portales estrictamente estáticos** en el Entramado.
  - Catálogo curado de **54 plantillas** (**21 Principales Híbridas** en 6 Pilares con base operativa + Lienzo sincronizado y etiquetas aisladas `weave.cardLabels`, más **33 Secundarias** visuales en 6 subcategorías) únicamente en tamaño estándar `M` en v1.
  - 9 Vistas unificadas en una sola barra principal (`Mapa`, `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`, `Deck`, `Presentación`) + botón destacado `Lienzo` (en Vistas) o acceso directo `Entramado` (dentro del Lienzo).
  - Avance incremental por sub-etapas verificadas: núcleo `etapa-0`..`etapa-4`, QA y mejoras `etapa-5a`..`etapa-5e`, Plan v4 `etapa-6a`..`etapa-6d` (+ ajustes de UI), consolidación `etapa-7a`..`etapa-7d` → corte `v1.0.0`, rediseño modular de Plantillas v2 (Punto 1), sistema multi-escala **Patrones** (Punto 2), conectores reactivos **Nudos** (Punto 3), Olas 1–4 (formato `es-AR`, mejoras Nudos/gráficos, multiselección *marquee* `H1` y jerarquía **Proyectos**), Olas 5–5c (bordes semánticos/tintes, Inspector renovado, pastillas `labelT`, contenedores `Marco`/`Espacio`, leyendas en 2 filas, barras agrupadas de 2 series, auto-ajuste de tablas, 100 % español llano y Mapas 21/21) → corte `v1.1.0`, y parche de estabilidad `v1.1.1` (pastillas limpias en los 6 Patrones + guarda geométrica global, saneamiento defensivo de `normalizeLienzo`/`normalizeEntramado` + recorte `labelT`, y soporte de valores negativos con eje cero en gráficos de barras) → corte `v1.1.1`.

### Glosario Oficial
- **Proyecto** *(Nivel raíz en Hub)*: Agrupación superior opcional en la jerarquía **`Proyecto → Carpeta → Hilo`** con color propio, filtrado global en el Hub, vista dedicada en Entramado (`entramado.projectViewports`) y soporte nativo al aplicar Patrones.
- **Entramado** *(Nivel Hub)*: Tablero global (y por Proyecto) en el Hub que visualiza, agrupa por Carpetas arrastrables e interrelaciona Hilos y Portales estáticos en modo estrictamente de visualización/conexión (renderizando `Marco` y `Espacio`, pastillas `labelT`, capa de comentarios por pines en `EntramadoState.comments`, botón «Aplicar Patrón» y captura de Carpetas o selección acotada de Hilos como Patrón propio).
- **Hilo** *(ex-Weave)*: Proyecto o espacio de trabajo individual con una base de datos común de Tarjetas Operativas (`nodes`), etiquetas aisladas opcionales (`cardLabels`) y comentarios propios (`comments`).
- **Vistas** *(ex-Lenses)*: 9 Vistas unificadas en la barra principal (`Mapa`, `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`, `Deck`, `Presentación`), con edición inline rápida de título y cuerpo en `Mapa`.
- **Lienzo** *(ex-MacroBoard)*: Botón destacado junto a las Vistas que abre el espacio infinito macro dentro de cada Hilo.
- **Bolsillo** *(ex-My Pocket)*: Contenedor transversal rápido para guardar y reutilizar tarjetas y objetos entre Hilos y Lienzos.
- **Plantillas** *(ex-Templates)*: Catálogo curado de **54 estructuras** (**21 Principales Híbridas** con modos *Con ejemplo realista* / *Solo estructura mínima* e inserción Opción B, más **33 Secundarias** visuales) en tamaño estándar `M` para crear un **Hilo nuevo** o insertar en un Lienzo/Hilo existente.
- **Patrones** *(Setup multi-escala en 1 clic)*: Sistemas de trabajo completos (**6 Patrones curados** componiendo las 21 Plantillas Principales con Paneles Ejecutivos de 3 columnas precableados con Nudos + **Mis Patrones propios** guardables en `WorkspaceState.customPatterns` y portables vía `.json` `format: 'trama-patron'`) que despliegan de forma estrictamente aditiva 1 Carpeta, múltiples Hilos, un Panel Ejecutivo con bloques/gráficos vivos cruzados (`sourceHiloId`) y topología conectada en zona libre del Entramado con «Revertir» atómico.
- **Nudos** *(Conectores reactivos derivados exclusivos del Lienzo)*: Evolución retrocompatible sobre `LienzoConnector` (`kind: 'nudo'` + `nudo?: NudoConfig`, sin contaminar `ConnectorStyle` ni `EntramadoConnection`) con grafo DAG acíclico para datos (`mode: 'data'`) separado del grafo de reglas asistidas en 1 clic (`mode: 'rule'`), **4 receptores** (`nudo-table` bidireccional, `nudo-rollup` multi-moneda + `mathEval.ts`, `chart` multi-Hilo/métrica numérica y `nudo-alerts` de vencimientos/compuertas), ejecución atómica por deltas con guard optimista «Revertir» y renderizado `readOnly` en Portales estáticos.

---

## 2. Stack Tecnológico Fijo
- **Core:** React 19, TypeScript 5.7 (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `ES2022`), Vite 6, Node `>= 20.0.0`.
- **Routing & UI:** `react-router-dom` v7 (`/` Portada, `/hub` Hub, `/hilo/:id` Espacio de Hilo), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react` + `Icon.tsx` (SVG propios; sin Google Material Symbols).
- **Seguridad & Tests:** `dompurify` (sin `@types/dompurify`), `vitest` + `jsdom` (sin `@testing-library/react`).
- **Puerto e integridad de origen:** Tanto `vite dev` (`server`) como `vite preview` (`preview`) corren fijados en **`http://localhost:5175` (`strictPort: true`)**. Los datos en `localStorage` (`trama_workspace_v1`) e IndexedDB (`trama_media_v1`) dependen del origen; cambiar de puerto equivale a no ver los datos guardados.
- **Navegador objetivo v1:** Chrome / Chromium.
- **Entorno Windows PowerShell:** Ejecutar comandos Node/npm siempre con `npm.cmd` y `npx.cmd` para evitar bloqueos por política de ejecución de scripts `.ps1`.

---

## 3. Estructura de Carpetas
- `src/data/` — `store.ts` (incl. `loadWorkspaceSafe`, `migrateWorkspaceWithReport`, `WeaveSpace.cardLabels` aisladas, `WorkspaceState.customPatterns` sin importar `dompurify`), `WorkspaceContext.tsx`, `workspaceOps.ts` (reductores puros incl. `insertHybridTemplateIntoHiloOp`/`revertHybridTemplateInsertOp`, `applyPatternToWorkspaceOp`/`revertPatternApplyOp`/`saveCustomPatternOp`/`deleteCustomPatternOp`), `storageAdapter.ts`, `mediaStore.ts` (IndexedDB), `templates.ts` (barrel v2), `templates/` (`types.ts`, `builders.ts`, `catalog.ts`, `secondaries.ts` y `principals/{pm,operations,architecture,construction,crewsInventory,legal}.ts`) y `patterns/` (`builders.ts`, `catalog.ts` con 6 Patrones curados).
- `src/types/` — `lienzo.ts` (tipos del Lienzo, `AnyConnectorStyle`, `LienzoConnectorKind`, `filterLabels`, `visibleColumns`, `chartSeriesLabels`, comandos inversibles `H1`, Comentarios globales y Entramado), `patterns.ts` (contratos de Patrones) y `nudos.ts` (contratos de Nudos, receptores, filtros, fórmulas y deltas atómicos).
- `src/utils/` — `ids.ts` (`newId`, `remapIds`, `cloneNudoObjectConfigs`, `cloneNudoConnectorFields` con degradación `B4` y saneamiento `labelT`), `paletteRemap.ts`, `mathEval.ts`, `sanitizeHtml.ts`, `urlSafety.ts` (`toSafeExternalHref`), `chartBinding.ts` (`filterLiveBlockNodes`, `resolveChartBindingSource` cross-Hilo), `chartBarGeometry.ts` (escala con valores negativos y eje cero para barras), `entramadoLayout.ts`, `projectScope.ts`, `numberFormat.ts` (`es-AR`), `lienzoSelection.ts` (*marquee* `H1`), `lienzoStyleDefaults.ts` (bordes semánticos y tintes), `tableColumnSizing.ts` (auto-ajuste `<colgroup>`), `patternOps.ts`, `nudoEngine.ts` (grafo de datos, adaptadores, Rollup multi-moneda, Gráficos multi-Hilo y Alertas), `nudoRules.ts` (parseo numérico determinista, fechas locales, semántica tipada y reglas asistidas `card-to-card`/`match-by-key`), `templateToHilo.ts`, `exporters.ts`, `hiloImporters.ts`, `pocketOps.ts`, `commentsOps.ts`, `liveMiniViews.ts`, `connectorGeometry.ts` (incl. `evaluateConnectorPointAtT` / `projectPointOntoConnectorT`), `lienzoEnhancements.ts`, `cardProperties.ts`, `emergencyBackup.ts`, `lazyWithRetry.ts`, `globalErrorGuard.ts`.
- `src/i18n/` — `es.ts` (core transversal), `nudosEs.ts`, `lienzoMultiEs.ts` y `projectsUiEs.ts` (diccionarios lazy para proteger `index-*.js < 500 kB`) y formatters `Intl`.
- `src/hooks/` — `useMediaUrl.ts`, `useCanvasViewport.ts`, `useHiloHistory.ts`, `useWorkspaceShortcuts.ts`.
- `src/components/InteractiveWorkspace.tsx` — Motor de Vistas (monolito heredado de **8.427 líneas**). **PROHIBIDO agregar lógica del Lienzo o hacer crecer este archivo fuera del contrato mínimo.**
- `src/components/ProjectManageModal.tsx` — Gestión de Proyectos (`Proyecto → Carpeta → Hilo`, cargado con `lazyWithRetry`).
- `src/components/ErrorBoundary.tsx` — Fronteras de error Desert Dune en 3 alcances (`app`, `section`, `object`) con `resetKeys` y respaldo crudo de emergencia.
- `src/components/WorkspaceBanners.tsx` — Banners globales (cuarentena de corrupción, saneamiento M8, cambio multi-pestaña P3, cuota con copia de cuarentena y toast de errores async).
- `src/components/comments/` — `CommentsDrawer.tsx`, `CommentPinLayer.tsx`, `CardCommentBadge.tsx`.
- `src/components/connectors/` — `ConnectorSvgLayer.tsx`, `ConnectorEditorPopover.tsx`.
- `src/components/lienzo/` — Motor macro aislado (cargado con `lazyWithRetry`): `LienzoWorkspace.tsx`, `CanvasObjectView.tsx`, `LiveHiloViewWidget.tsx`, `LiveHiloMiniViews.tsx`, `FormattedNumberInput.tsx`, `ChartWidget.tsx`, `DiagramWidget.tsx`, `ProcessChartWidget.tsx`, `PlanningWidget.tsx`, `EmbedWidget.tsx`, `PropertiesPanel.tsx`, `LienzoMinimap.tsx` y `nudos/` (`NudoTableWidget.tsx`, `NudoRollupWidget.tsx`, `NudoAlertsWidget.tsx`, `NudoConnectorEditor.tsx`, `NudoPropertiesSection.tsx`).
- `src/components/entramado/` — `EntramadoView.tsx` (cargado con `lazyWithRetry`).
- `src/styles/lienzo.css` — Estilos del Lienzo encapsulados en `@layer components` bajo `.trama-lienzo`.
- `src/pages/` — `LandingPage.tsx` (lazy), `HubPage.tsx`, `SpacePage.tsx` (lazy).

---

## 4. Reglas Críticas de Arquitectura
1. **Regla de Oro (Dos Capas sin Interferencia):**
   - `hilo.nodes` (Capa Operativa) alimenta las Vistas y los bloques vivos del Lienzo (`hilo-view`, `hilo-card`, `ChartWidget` vinculado).
   - `hilo.lienzo.objects` (Capa Espacial Libre) vive solo en el Lienzo y **no** contamina las Vistas, salvo promoción explícita (*Promover a Tarjeta del Hilo*).
2. **Propiedad de Estado y Mutaciones Granulares:**
   - `LienzoWorkspace` (`key={hilo.id}`) es controlado para datos persistentes y mantiene estado local solo para lo transitorio (`dragDelta`, trazo en curso, `viewport`).
   - Toda escritura pasa por reductores puros en `workspaceOps.ts` con updaters funcionales (`updateCardOp`, `applyLienzoCommandOp`, `updateHiloCommentsOp`, etc.). Prohibido sobrescribir arrays completos desde closures.
3. **IDs y Remapeo:** Toda entidad nueva usa `newId(prefix)` (`crypto.randomUUID()` con fallback `crypto.getRandomValues`). Al insertar plantillas, soltar desde Bolsillo, duplicar Hilos o importar JSON, pasar siempre por `remapIds()`.
4. **Dos Historiales Undo/Redo Independientes en v1:**
   - **Lienzo (capa libre):** historial `H1` mediante **operaciones inversas** (nunca snapshots completos). Las operaciones entre capas (*Promover*, *Soltar creando tarjeta*) actúan como **barrera de historial + toast «Revertir»**.
   - **Vistas del Hilo (`useHiloHistory.ts`):** historial acotado (50 pasos, reiniciado al cambiar de Hilo e independiente del Lienzo) con coalescencia de 700 ms para arrastres continuos en Mapa/Gantt y escritura rápida, registrando cambios estructurales de inmediato. Los atajos globales (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`, `Ctrl/Cmd+Shift+Z`) solo actúan fuera de campos editables (`isEditableTarget`) para preservar el Undo nativo de `<input>`/`<textarea>`, mientras que los botones visibles funcionan siempre.
5. **Comentarios globales, Mapa vivo, Portales y Edición Inline:**
   - Motor unificado de comentarios con pines anclados a elementos (`object | card | hilo | portal | folder`) o coordenadas libres `(x, y)` en **Entramado**, **Lienzo** y **Mapa**, más badges y foco en **Documento**, **Tabla**, **Tablero** y **Galería** (sin comentarios sobre texto resaltado en v1).
   - El bloque `Mapa vivo` admite zoom/paneo interno únicamente en el **Lienzo** (`interactive={!readOnly}`); en el **Entramado**, todos los Portales permanecen **estrictamente estáticos sin interacción interna** y los comentarios viven solo en `EntramadoState.comments`. Los marcos punteados de Carpeta en Entramado (`EntramadoState.folderFrames`) incluyen automáticamente los Portales de sus Hilos y permiten redimensión libre respetando el tamaño mínimo envolvente.
   - En la vista **Mapa** del Hilo, título y cuerpo permiten edición inline con clic simple protegida por umbral de arrastre (`> 4 px`), y la barra superior de 9 Vistas soporta scroll horizontal con rueda del mouse.
6. **Resiliencia ante fallos y corrupción de datos:**
   - Ante `localStorage` corrupto (`loadWorkspaceSafe`), se preserva el crudo en memoria, se guarda copia idempotente en clave fija `trama_workspace_v1_corrupt` (*best-effort*), se pausan escrituras (`pauseWrites()`) y se omite `gcUnusedMedia` (`shouldRunMediaGc`) hasta salir de cuarentena mediante respaldo completo `.json` TRAMA (`exitQuarantine`, serializando `migrated` directamente) o confirmación de «Empezar de cero».
   - `ErrorBoundary` en 3 niveles: `scope="app"` fuera de `WorkspaceProvider`/`BrowserRouter` (con descarga cruda sin parsear e «Ir al Hub»), `scope="section"` con `resetKeys` + `lazyWithRetry` sobre rutas/chunks lazy e `InteractiveWorkspace` (conservando `key={weave.id}`), y `scope="object"` posicionado con borrado inversible `H1` por cada objeto del Lienzo.
7. **Seguridad y Sanitización (3 Casos):**
   - HTML inyectado al DOM de TRAMA (`RichTextBody`, HTML renderizado de Markdown/Doc) → `DOMPurify.sanitize` al hacer commit/import.
   - Código fuente y fuente Markdown → texto plano, nunca sanitizar.
   - Widget HTML (`EmbedWidget`) → sin sanitizar, aislado en `<iframe sandbox="allow-scripts">` **sin `allow-same-origin`**. (`webpage` bloquea URLs del mismo origen).
   - Ecuaciones (`mathEval.ts`) → parser recursivo seguro; prohibido `eval` o `new Function`.
8. **Media (`media://`):** IndexedDB (`trama_media_v1`) aplica **solo en el Lienzo en v1**. Usar `isMediaUri` + `useMediaUrl` (con `revokeObjectURL`), `navigator.storage?.persist?.()`, y GC al iniciar con margen de 24 h + lock (`navigator.locks?.request`), omitido en modo cuarentena/pausa.
9. **Contrato del Monolito (`InteractiveWorkspace.tsx`):** Solo exponer props explícitas (`lienzoButtonSlot`, `leftToolbarSlot`, `initialViewport`, `onViewportChange`, `moreViewsIds`, `cardLabels`/`hiddenViews`/`deckPanels`, props de comentarios y callbacks).
10. **Ediciones locales y Multi-pestaña:** Editores hacen `flush()` en desmontaje y `flushAll()` en `pagehide` antes del debounce del `StorageAdapter`. Ante evento `storage` en `trama_workspace_v1`, pausar escrituras y mostrar banner de recarga.
11. **Importaciones y Migraciones Atómicas e Idempotentes:** Toda importación externa (`.json`, `.md`, `.opml`, `.csv`) valida estructura (incl. `assertPlainWorkspaceObject` en `replaceWorkspaceState`) y aplica `remapIds()` antes de mutar `WorkspaceState`; un archivo inválido nunca corrompe ni sobrescribe datos existentes. Las migraciones de esquema y la carga inicial seed son idempotentes y jamás duplican datos.

---

## 5. Patrones Prohibidos y Regresiones Conocidas
- **Prohibido** usar `eval`, `new Function` o `document.execCommand`.
- **Prohibido** dejar `console.log` en producción *(se permite explícitamente `console.error` dentro de `ErrorBoundary.componentDidCatch` y `console.info` en tests de benchmark bajo `BENCH=1`)*.
- **Prohibido** escribir en `localStorage` en cada `pointermove` o propagar `dragDelta`/`viewport` al `WorkspaceContext` durante el arrastre.
- **Prohibido** agregar `allow-same-origin` al `iframe` del widget HTML en `EmbedWidget`.
- **Prohibido** resucitar datos demo cuando `schemaVersion >= 1` y `weaves: []` o `pocket: []` (distinguir siempre `localStorage === null` de colecciones vaciadas por el usuario).
- **Prohibido** hacer crecer `InteractiveWorkspace.tsx` fuera del contrato mínimo (`P5 + M3`) o meter lógica del Lienzo en él.
- **Prohibido** cambiar el puerto `5175` (`strictPort: true` en `server` y `preview`), subir `chunkSizeWarningLimit` o introducir texto de UI en inglés fuera de `src/i18n/`.
- **Prohibido** reintroducir alcances descartados en v1 (marketing/precios/licencias, Auth, IA, escalado S/M/L de plantillas, auto-migración silenciosa de storages legados, comentarios por texto resaltado).

---

## 6. Protocolo de Verificación Pre-Commit
Antes de dar por finalizada cualquier sub-etapa, tarea o proponer un commit/tag, ejecutar en terminal (usando `npm.cmd` / `npx.cmd` en Windows PowerShell):
1. `npx.cmd tsc -b`: La comprobación de tipos de TypeScript debe finalizar con **0 errores**.
2. `npm.cmd run test`: El **100%** de la suite de Vitest debe pasar en verde (sin regresiones en `workspaceOps`, `ids`, `mathEval`, `sanitizeHtml`, `exporters`, `hiloImporters`, `emergencyBackup`, `storeResilience`, `backupContractV1`, `lazyWithRetry`, `hiloHistory`, `commentsOps` ni integridad referencial).
3. `npm.cmd run build`: El build de producción de Vite debe completarse **limpio con 0 warnings** (chunk inicial `< 500 kB`) y mantener en chunks separados (`lazyWithRetry` / code-splitting): `SpacePage`, `LandingPage`, `InteractiveWorkspace`, `LienzoWorkspace`, `EntramadoView`, `PlantillasGallery`, `PatronesGallery`, `ProjectManageModal`, `SavePatternModal`, `BackupImportModal`, `LiveHiloViewWidget` y `hiloImporters`, además de `dist/hub/index.html` y `dist/404.html`.
4. **Verificación de configuración:** Si se modificó `vite.config.ts` o `package.json`, comprobar que `server` y `preview` siguen fijados en `http://localhost:5175` con `strictPort: true`.
5. **Cero asunciones silenciosas:** Ninguna tarea continúa si surge una ambigüedad de arquitectura, reglas de datos o UX no resuelta en el plan; detenerse y consultarla al usuario antes de decidir.

---

## 7. Protocolo Estricto de Aprobación Humana y Planificación (Human-In-The-Loop)
- **Aprobación Explícita Obligatoria:** Cuando el agente cree o actualice un plan de implementación, o cuando el usuario indique explícitamente *"solo planifica / no ejecutes / primero analizamos / espera confirmación"*, está **terminantemente prohibido** iniciar modificaciones de código o ejecutar comandos de escritura de forma automática.
- **Espera Activa del Usuario Humano:** El agente debe detener su ejecución por completo y esperar la instrucción escrita, consciente y directa del usuario en el chat antes de tocar archivos de código o iniciar la siguiente etapa.
- **Invarianza durante Planificación:** Mientras dure la revisión o planificación, ningún archivo operativo del repositorio (`src/`, configuraciones, historial Git) puede alterarse.
