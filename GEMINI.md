# TRAMA (`trama-app`) — Gobernanza y Reglas Maestras del Proyecto

> **Historial de versiones y cambios:** ver [`CHANGELOG.md`](./CHANGELOG.md) (`schemaVersion = 1` retrocompatible desde `v1.0.0`).  
> **Alcance multi-root:** estas reglas aplican **exclusivamente a `D:\NetworKnight\Documents\Antigravity\trama-app`** (ejecutar siempre `npm.cmd`, `npx.cmd` y `git` dentro de este `CWD` en Windows PowerShell 5.1).

## 1. Identidad, Alcance (v1) y Glosario Oficial
**TRAMA** unifica vistas operativas sincronizadas (escala micro) con un lienzo espacial infinito y conectores reactivos (escala macro).

- **Idioma y estética v1:** 100 % español llano en UI visible vía `src/i18n/` (`es.ts` + diccionarios lazy; enums internos `'Backlog' | 'In Progress' | 'Done'` y `'Low' | 'Medium' | 'High'` permanecen en inglés; cero siglas técnicas prohibidas como `DAG`, `QA/QC`, `Sprint`, `ODC`, `CLM`, `OC`, `RAID`, `P&L`, `Punch List`, `RFI`, `Look-Ahead`). Tema claro cálido **Desert Dune** (`#f2e1c1`, `#ee7c2b`, `#2a9d8f`, `#3b7a9e`, `Lexend` + `Nunito`, iconos SVG propios).
- **Exclusiones v1:** Sin secciones comerciales/precios/licencias, Auth, IA, escalado S/M/L de plantillas, comentarios sobre texto resaltado ni auto-migración de `localStorage` legados.
- **Glosario:**
  - **Proyecto → Carpeta → Hilo:** Jerarquía en el Hub; cada **Hilo** contiene Tarjetas Operativas (`nodes`), etiquetas aisladas opcionales (`cardLabels`), `comments` y su propio **Lienzo**.
  - **Entramado:** Tablero global/por Proyecto en el Hub estrictamente de visualización/conexión con **Portales 100 % estáticos** (`readOnly`, tarjetas `webpage` proyectadas colapsadas, sin interacción interna).
  - **Vistas (9):** `Mapa` (con edición inline protegida por umbral `> 4 px`), `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`, `Deck`, `Presentación` + acceso a **Lienzo** / **Entramado**.
  - **Bolsillo:** Contenedor transversal para reutilizar tarjetas y bloques entre Hilos y Lienzos.
  - **Plantillas (54) y Patrones (6 curados + propios):** 21 Plantillas Principales Híbridas + 33 Secundarias en tamaño `M`; Patrones multi-escala aditivos con Panel Ejecutivo precableado, «Revertir» atómico y formato portable `.json` (`trama-patron`).
  - **Nudos:** Conectores reactivos exclusivos del Lienzo (`kind: 'nudo'`, DAG acíclico en `mode: 'data'` separado de `mode: 'rule'`), 4 receptores (`nudo-table`, `nudo-rollup`, `chart`, `nudo-alerts`) y ejecución atómica con «Revertir».
  - **Tarjeta Web (`webpage`) y Vista Rápida:** Resolución frontend de 11 proveedores (Google Drive/Docs/Sheets/Slides/Maps, Figma, YouTube, Vimeo, Miro, PDF) + web externa; arranca colapsada (`0 RAM`), separa bounds proyectados de tamaño expandido persistido y comparte `WebFocusModal` lazy en portal.
  - **Mapa Avanzado:** Conversión atómica (`batch` `H1`) de un bloque `Mapa vivo` en `Marco` (`advancedMapFrame`) + `hilo-card` enriquecidas sin solapamientos y sincronización manual aditiva.

## 2. Stack y Fronteras de Carpetas
- **Stack fijo:** React 19, TypeScript 5.7 (`strict`), Vite 6 (`http://localhost:5175`, `strictPort: true` en `server` y `preview` para preservar el origen de `trama_workspace_v1` y `trama_media_v1`), `react-router-dom` v7, Tailwind CSS v4, `dompurify`, `vitest` + `jsdom`.
- **Fronteras clave:**
  - `src/data/` y `src/types/`: estado persistido (`store.ts` sin importar `dompurify` ni módulos de UI/Lienzo), reductores puros (`workspaceOps.ts`), catálogos de `templates/` y `patterns/`.
  - `src/utils/`: motores puros (`ids.ts` sin imports pesados, `nudoEngine.ts`, `nudoRules.ts`, `webEmbedResolver.ts`, `advancedMapBuilder.ts`, `patternOps.ts`, `pocketOps.ts`, `mathEval.ts`, `sanitizeHtml.ts`, `urlSafety.ts`).
  - `src/i18n/`: `es.ts` (core ligero) + diccionarios lazy (`nudosEs.ts`, `lienzoMultiEs.ts`, `projectsUiEs.ts`, `webEmbedEs.ts`, `advancedMapEs.ts`) para proteger `index-*.js < 500 kB`.
  - `src/components/InteractiveWorkspace.tsx`: monolito heredado de Vistas (**PROHIBIDO** agregar lógica del Lienzo o expandirlo fuera de su contrato mínimo de props).
  - `src/components/lienzo/`, `src/components/entramado/`, `src/components/web/`, `src/pages/`: rutas y motores pesados desacoplados con `lazyWithRetry`; estilos del Lienzo bajo `.trama-lienzo` en `src/styles/lienzo.css`.
  - `docs/plans/`: ubicación canónica versionada de triages, planes de implementación (`.md`) e informes de auditoría (`.audit.md`).

## 3. Reglas Críticas de Arquitectura e Invariantes
1. **Dos Capas sin Interferencia:** `hilo.nodes` alimenta Vistas y bloques vivos (`hilo-view`, `hilo-card`, `ChartWidget` vinculado); `hilo.lienzo.objects` vive solo en el Lienzo salvo promoción explícita.
2. **Mutaciones Granulares y Estado Controlado:** toda escritura persistente pasa por updaters puros en `workspaceOps.ts`; estado transitorio (`dragDelta`, trazo, `viewport`, `expandedWebIds`) vive local en `LienzoWorkspace` (`key={hilo.id}`).
3. **IDs y Portabilidad Completa:** usar `newId(prefix)` y `remapIds()`. Todo campo nuevo en `LienzoObject` debe declararse en `src/utils/__tests__/portabilityContract.test.ts` y cubrir `store.ts`, `ids.ts`, `pocketOps.ts` y `patternOps.ts` (`sourceHiloId` auto-referencial siempre `undefined`).
4. **Dos Historiales Undo/Redo Independientes:** `H1` por operaciones inversas en Lienzo (barrera + toast «Revertir» al cruzar capas) y `useHiloHistory.ts` (50 pasos, coalescencia 700 ms, respetando `isEditableTarget`) en Vistas.
5. **Resiliencia y Multi-pestaña:** cuarentena idempotente en `trama_workspace_v1_corrupt` pausando escrituras y `gcUnusedMedia`; `ErrorBoundary` en 3 niveles (`app`, `section`, `object`); `flush()` al desmontar + `flushAll()` en `pagehide` y pausa ante evento `storage` externo.
6. **Seguridad (H2) y Media (`media://`):** HTML al DOM con `DOMPurify.sanitize`; Markdown/código en texto plano; widget `html` en `<iframe sandbox="allow-scripts">` **estrictamente sin `allow-same-origin`**; `webpage` y `WebFocusModal` validan `http`/`https` (`toSafeExternalHref`) y bloquean mismo origen (`blockedSameOrigin`); fórmulas solo con `mathEval.ts` (prohibido `eval` / `new Function` / `document.execCommand`). `media://` solo en Lienzo con `useMediaUrl` y GC con lock.
7. **Higiene de Producción:** prohibido `console.log` (solo `console.error` en `ErrorBoundary` y `console.info` bajo `BENCH=1`), prohibido escribir en `localStorage` en `pointermove`, prohibido resucitar datos demo cuando `schemaVersion >= 1` con colecciones vacías, y prohibido subir `chunkSizeWarningLimit` o cambiar el puerto `5175`.

## 4. Verificación Pre-Commit Obligatoria
1. `npx.cmd tsc -b` → **0 errores** (incl. exhaustividad `keyof LienzoObject` en `portabilityContract.test.ts`).
2. `npm.cmd run test` → **100 % verde** en Vitest (incl. `portabilityContract`, `workflowStateE2E`, `backupContractV1`, `storeResilience` y catálogos).
3. `npm.cmd run build` → **0 warnings**, `dist/assets/index-*.js < 500 kB`, chunks lazy separados (`HubPage`, `SpacePage`, `LandingPage`, `InteractiveWorkspace`, `LienzoWorkspace`, `EntramadoView`, `PlantillasGallery`, `PatronesGallery`, `ProjectManageModal`, `SavePatternModal`, `BackupImportModal`, `LiveHiloViewWidget`, `WebFocusModal`, `hiloImporters`) y emisión de `dist/hub/index.html` + `dist/404.html`.
4. **Smoke Visual (5 puntos en `http://localhost:5175` al cerrar UI):** (a) 0 errores en consola/chunks, (b) teclado y foco (`Esc`, `Delete`, `Espacio`, `Shift+Espacio`, `Ctrl+Z/Y`), (c) scroll interno (`.nudo-scroll-body`, `.lienzo-inner-scroll`) sin zoom accidental, (d) aislamiento de `<iframe>` (`webpage` plegadas al recargar) y Portales estáticos en Entramado, (e) persistencia tras `F5` en puerto `5175`.

## 5. Workflow Automatizado y Aprobación Humana (Human-In-The-Loop)
- **Aprobación Explícita e Invarianza:** prohibido modificar archivos operativos o ejecutar commits mientras se analiza o planifica. Detenerse siempre ante cualquier ambigüedad o al presentar/actualizar un plan y esperar confirmación escrita del usuario.
- **Triage con Filtro de Problema Real:** al clasificar observaciones (`docs/plans/_PLANTILLA_TRIAGE.md`), evaluar Factibilidad × Complejidad × Riesgo e indicar siempre qué problema real resuelve y el impacto de diferirlo.
- **Mockups Previos Selectivos:** si una propuesta introduce nuevos paneles, modales, tablas o rediseños de tarjetas, ofrecer en 1 oración un mockup HTML (`visual-proposal-mockups`) antes de congelar el plan (no aplica a física de zoom/arrastre).
- **Planes por Intención y Auditoría por Riesgo (`docs/plans/`):** redactar planes según `docs/plans/_PLANTILLA_PLAN.md` separando *(1) Decisiones Vinculantes*, *(2) DoD Observable* y *(3) Guía Sugerida*. Tope de auditoría al plan: **1 ronda** en riesgo bajo/medio y **máx. 2 rondas** en riesgo alto, moviendo la validación final a `auditoria-diff-puntual` en **Modo `DIFF`** sobre el código real.
- **Contrato de Cierre por Sub-etapa:** al concluir cada sub-etapa reportar: (1) archivos y resultado de compuertas, (2) **«Desvíos respecto al Plan»** verificados contra `git diff` (o declarar literalmente *«0 desvíos respecto al plan»*), y (3) **«Cómo probarlo ahora (3 pasos)»** si hay cambios de UI. Realizar 1 commit atómico tras la aprobación de cada sub-etapa verde.
