# TRAMA (`trama-app`) — Contexto Maestro del Proyecto

## 1. Qué es TRAMA, Alcance (v1) y Documento Rector
**TRAMA** unifica las capacidades operativas multi-vista de `mindweaver-space` (escala micro/operativa) con el lienzo infinito multi-objeto de `boardos-app` (escala macro/espacial).

- **Idioma oficial v1:** 100% español en UI visible mediante diccionario ligero `src/i18n/es.ts` (`t(key)`). Los enums internos (`'Backlog' | 'In Progress' | 'Done'`, `'Low' | 'Medium' | 'High'`) se mantienen en inglés; nunca escribir texto visible de UI en inglés fuera de `src/i18n/`. (Versión en inglés diferida a Fase 2).
- **Estética oficial v1:** Tema claro cálido **Desert Dune** (`#f2e1c1`, acento `#ee7c2b`, teal `#2a9d8f`, azul `#3b7a9e`, tipografía `Lexend` + `Nunito`) unificado en toda la app, incluyendo el Lienzo (con tokens CSS estructurados para tema oscuro futuro).
- **Exclusiones explícitas v1:** Sin secciones de marketing comercial, planes de precios ni licencias (solo portada interactiva en `/`). Cuentas de usuario/Auth, integración con IA y escalado S/M/L de plantillas quedan fuera de v1.
- **Documento rector y decisiones cerradas (`D1–D10`, `P1–P6`):** Ninguna implementación debe contradecir ni reabrir decisiones ya aprobadas sin instrucción explícita del usuario:
  - Inicio limpio con datos seed en español (sin auto-migración desde `localStorage` previo).
  - Bloques `hilo-view` en el Lienzo con mini-vistas ligeras propias (sin embeber el monolito de Vistas).
  - 102 plantillas únicamente en tamaño estándar `M` en v1.
  - 9 Vistas unificadas en una sola barra principal (`Mapa`, `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`, `Deck`, `Presentación`) + botón destacado `Lienzo`.
  - Avance incremental por sub-etapas verificadas (`etapa-0` a `etapa-4`, y ciclo QA `etapa-5a` a `etapa-5e`), cada una cerrada con commit limpio y tag Git.

### Glosario Oficial
- **Entramado** *(Nivel Hub)*: Tablero global en el Hub que visualiza, agrupa por Carpetas e interrelaciona Hilos y Portales en modo estrictamente de visualización/conexión.
- **Hilo** *(ex-Weave)*: Proyecto o espacio de trabajo individual con una base de datos común de Tarjetas Operativas (`nodes`).
- **Vistas** *(ex-Lenses)*: 9 Vistas unificadas en la barra principal (`Mapa`, `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`, `Deck`, `Presentación`).
- **Lienzo** *(ex-MacroBoard)*: Botón destacado junto a las Vistas que abre el espacio infinito macro dentro de cada Hilo.
- **Bolsillo** *(ex-My Pocket)*: Contenedor transversal rápido para guardar y reutilizar tarjetas y objetos entre Hilos y Lienzos.
- **Plantillas** *(ex-Templates)*: Catálogo de 102 estructuras (tamaño estándar `M` en v1) para crear un **Hilo nuevo** o insertar **standalone** en un Lienzo.

---

## 2. Stack Tecnológico Fijo
- **Core:** React 19, TypeScript 5.7 (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `ES2022`), Vite 6.
- **Routing & UI:** `react-router-dom` v7 (`/` Portada, `/hub` Hub, `/hilo/:id` Espacio de Hilo), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react` + `Icon.tsx`.
- **Seguridad & Tests:** `dompurify` (sin `@types/dompurify`), `vitest` + `jsdom` (solo para tests DOM puntuales como `sanitizeHtml.test.ts`).
- **Puerto e integridad de origen:** Vite corre fijado en **`http://localhost:5175` (`strictPort: true`)**. Los datos en `localStorage` (`trama_workspace_v1`) e IndexedDB (`trama_media_v1`) dependen del origen; cambiar de puerto equivale a no ver los datos guardados.
- **Entorno Windows PowerShell:** Ejecutar comandos Node/npm siempre con `npm.cmd` y `npx.cmd` para evitar bloqueos por política de ejecución de scripts `.ps1`.

---

## 3. Estructura de Carpetas
- `src/data/` — `store.ts`, `WorkspaceContext.tsx`, `workspaceOps.ts` (reductores puros), `storageAdapter.ts`, `mediaStore.ts` (IndexedDB), `templates.ts`.
- `src/types/` — `lienzo.ts` (tipos del Lienzo, comandos inversibles y Entramado).
- `src/utils/` — `ids.ts` (`newId`, `remapIds`), `paletteRemap.ts`, `mathEval.ts`, `sanitizeHtml.ts`, `chartBinding.ts`, `templateToHilo.ts`, `exporters.ts`.
- `src/i18n/` — `es.ts` y formatters `Intl`.
- `src/hooks/` — `useMediaUrl.ts`, `useCanvasViewport.ts`.
- `src/components/InteractiveWorkspace.tsx` — Motor de Vistas (monolito heredado de 7,742 líneas). **PROHIBIDO agregar lógica del Lienzo o hacer crecer este archivo.**
- `src/components/lienzo/` — Motor macro aislado (cargado con `React.lazy`): `LienzoWorkspace.tsx`, `CanvasObjectView.tsx`, `LiveHiloViewWidget.tsx`, `ChartWidget.tsx`, `DiagramWidget.tsx`, `ProcessChartWidget.tsx`, `PlanningWidget.tsx`, `EmbedWidget.tsx`, `PropertiesPanel.tsx`.
- `src/components/entramado/` — `EntramadoView.tsx` (cargado con `React.lazy`).
- `src/styles/lienzo.css` — Estilos del Lienzo encapsulados en `@layer components` bajo `.trama-lienzo`.
- `src/pages/` — `LandingPage.tsx`, `HubPage.tsx`, `SpacePage.tsx`.

---

## 4. Reglas Críticas de Arquitectura
1. **Regla de Oro (Dos Capas sin Interferencia):**
   - `hilo.nodes` (Capa Operativa) alimenta las Vistas y los bloques vivos del Lienzo (`hilo-view`, `hilo-card`, `ChartWidget` vinculado).
   - `hilo.lienzo.objects` (Capa Espacial Libre) vive solo en el Lienzo y **no** contamina las Vistas, salvo promoción explícita (*Promover a Tarjeta del Hilo*).
2. **Propiedad de Estado y Mutaciones Granulares:**
   - `LienzoWorkspace` (`key={hilo.id}`) es controlado para datos persistentes y mantiene estado local solo para lo transitorio (`dragDelta`, trazo en curso, `viewport`).
   - Toda escritura pasa por reductores puros en `workspaceOps.ts` con updaters funcionales (`updateCardOp`, `applyLienzoCommandOp`, etc.). Prohibido sobrescribir arrays completos desde closures.
3. **IDs y Remapeo:** Toda entidad nueva usa `newId(prefix)` (`crypto.randomUUID()` con fallback `crypto.getRandomValues`). Al insertar plantillas, soltar desde Bolsillo, duplicar Hilos o importar JSON, pasar siempre por `remapIds()`.
4. **Undo en v1:** Cubre **solo la capa libre del Lienzo** mediante **operaciones inversas** (nunca snapshots completos). Las operaciones entre capas (*Promover*, *Soltar creando tarjeta*) actúan como **barrera de historial + toast "Revertir"**.
5. **Seguridad y Sanitización (3 Casos):**
   - HTML inyectado al DOM de TRAMA (`RichTextBody`, HTML renderizado de Markdown/Doc) → `DOMPurify.sanitize` al hacer commit/import.
   - Código fuente y fuente Markdown → texto plano, nunca sanitizar.
   - Widget HTML (`EmbedWidget`) → sin sanitizar, aislado en `<iframe sandbox="allow-scripts">` **sin `allow-same-origin`**. (`webpage` bloquea URLs del mismo origen).
   - Ecuaciones (`mathEval.ts`) → parser recursivo seguro; prohibido `eval` o `new Function`.
6. **Media (`media://`):** IndexedDB (`trama_media_v1`) aplica **solo en el Lienzo en v1**. Usar `isMediaUri` + `useMediaUrl` (con `revokeObjectURL`), `navigator.storage?.persist?.()`, y GC al iniciar con margen de 24 h + lock (`navigator.locks?.request`).
7. **Contrato del Monolito (`InteractiveWorkspace.tsx`):** Solo exponer props explícitas (`lienzoButtonSlot`, `initialViewport`, `onViewportChange`, `moreViewsIds`, `cardLabels`/`hiddenViews`/`deckPanels` y callbacks).
8. **Ediciones locales y Multi-pestaña:** Editores hacen `flush()` en desmontaje y `flushAll()` en `pagehide` antes del debounce del `StorageAdapter`. Ante evento `storage` en `trama_workspace_v1`, pausar escrituras y mostrar banner de recarga.
9. **Importaciones y Migraciones Atómicas e Idempotentes:** Toda importación externa (`.json`, `.md`, `.opml`, `.csv`) valida estructura y aplica `remapIds()` antes de mutar `WorkspaceState`; un archivo inválido nunca corrompe ni sobrescribe datos existentes. Las migraciones de esquema y la carga inicial seed son idempotentes y jamás duplican datos.

---

## 5. Patrones Prohibidos y Regresiones Conocidas
- **Prohibido** usar `eval`, `new Function` o `document.execCommand`.
- **Prohibido** escribir en `localStorage` en cada `pointermove` o propagar `dragDelta`/`viewport` al `WorkspaceContext` durante el arrastre.
- **Prohibido** agregar `allow-same-origin` al `iframe` del widget HTML en `EmbedWidget`.
- **Prohibido** resucitar datos demo cuando `schemaVersion >= 1` y `weaves: []` o `pocket: []` (distinguir siempre `localStorage === null` de colecciones vaciadas por el usuario).
- **Prohibido** hacer crecer `InteractiveWorkspace.tsx` fuera del contrato mínimo (`P5 + M3`) o meter lógica del Lienzo en él.
- **Prohibido** cambiar el puerto de desarrollo (`5175`, `strictPort: true`) o introducir texto de UI en inglés fuera de `src/i18n/`.
- **Prohibido** reintroducir alcances descartados en v1 (marketing/precios/licencias, Auth, IA, escalado S/M/L de plantillas, auto-migración silenciosa de storages legados).

---

## 6. Protocolo de Verificación Pre-Commit
Antes de dar por finalizada cualquier sub-etapa, tarea o proponer un commit/tag, ejecutar en terminal (usando `npm.cmd` / `npx.cmd` en Windows PowerShell):
1. `npx.cmd tsc -b`: La comprobación de tipos de TypeScript debe finalizar con **0 errores**.
2. `npm.cmd run test`: El **100%** de la suite de Vitest debe pasar en verde (sin regresiones en `workspaceOps`, `ids`, `mathEval`, `sanitizeHtml`, `exporters`, migraciones ni integridad referencial).
3. `npm.cmd run build`: El build de producción de Vite debe completarse limpio y mantener `LienzoWorkspace` y `EntramadoView` en chunks separados (`React.lazy`).
4. **Verificación de configuración:** Si se modificó `vite.config.ts` o `package.json`, comprobar que el entorno sigue fijado en `http://localhost:5175` con `strictPort: true`.
5. **Cero asunciones silenciosas:** Ninguna tarea continúa si surge una ambigüedad de arquitectura, reglas de datos o UX no resuelta en el plan; detenerse y consultarla al usuario antes de decidir.

---

## 7. Protocolo Estricto de Aprobación Humana y Planificación (Human-In-The-Loop)
- **Aprobación Explícita Obligatoria:** Cuando el agente cree o actualice un plan de implementación, o cuando el usuario indique explícitamente *"solo planifica / no ejecutes / primero analizamos / espera confirmación"*, está **terminantemente prohibido** iniciar modificaciones de código o ejecutar comandos de escritura de forma automática.
- **Espera Activa del Usuario Humano:** El agente debe detener su ejecución por completo y esperar la instrucción escrita, consciente y directa del usuario en el chat antes de tocar archivos de código o iniciar la siguiente etapa.
- **Invarianza durante Planificación:** Mientras dure la revisión o planificación, ningún archivo operativo del repositorio (`src/`, configuraciones, historial Git) puede alterarse.
