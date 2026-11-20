# TRAMA (`trama-app`) — Contexto Maestro del Proyecto

## 1. Qué es TRAMA y Alcance (v1)
**TRAMA** unifica las capacidades operativas multi-vista de `mindweaver-space` (escala micro/operativa) con el lienzo infinito multi-objeto de `boardos-app` (escala macro/espacial).

- **Idioma oficial v1:** 100% español en UI visible mediante diccionario ligero `src/i18n/es.ts` (`t(key)`). Los enums internos (`'Backlog' | 'In Progress' | 'Done'`, `'Low' | 'Medium' | 'High'`) se mantienen en inglés; nunca escribir texto de UI en inglés fuera de `src/i18n/`. (Versión en inglés diferida a Fase 2).
- **Estética oficial v1:** Tema claro cálido **Desert Dune** (`#f2e1c1`, acento `#ee7c2b`, teal `#2a9d8f`, azul `#3b7a9e`, tipografía `Lexend` + `Nunito`) unificado en toda la app, incluyendo el Lienzo (con tokens CSS estructurados para tema oscuro futuro).
- **Exclusiones explícitas:** Sin secciones de marketing comercial, planes de precios ni licencias (solo portada interactiva en `/`). Cuentas de usuario/Auth e integración con IA quedan para Fase 2.

### Glosario Oficial
- **Entramado** *(Nivel Hub)*: Tablero global en el Hub que visualiza, agrupa por Carpetas e interrelaciona Hilos en modo visión/conexión.
- **Hilo** *(ex-Weave)*: Proyecto o espacio de trabajo individual con una base de datos común de Tarjetas Operativas (`nodes`).
- **Vistas** *(ex-Lenses)*: 7 Vistas principales (`Mapa`, `Documento`, `Tabla`, `Tablero`, `Gantt`, `Calendario`, `Galería`) + menú compacto `Más vistas` (`Deck`, `Presentación`).
- **Lienzo** *(ex-MacroBoard)*: Botón destacado junto a las Vistas que abre el espacio infinito macro dentro de cada Hilo.
- **Bolsillo** *(ex-My Pocket)*: Contenedor transversal rápido para guardar y reutilizar tarjetas y objetos entre Hilos y Lienzos.
- **Plantillas** *(ex-Templates)*: Catálogo de 102 estructuras (tamaño estándar `M` en v1) para crear un **Hilo nuevo** o insertar **standalone** en un Lienzo.

---

## 2. Stack Tecnológico Fijo
- **Core:** React 19, TypeScript 5.7 (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `ES2022`), Vite 6.
- **Routing & UI:** `react-router-dom` v7 (`/` Portada, `/hub` Hub, `/hilo/:id` Espacio de Hilo), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react` + `Icon.tsx`.
- **Seguridad & Tests:** `dompurify` (sin `@types/dompurify`), `vitest` + `jsdom` (solo para tests DOM puntuales como `sanitizeHtml.test.ts`).
- **Puerto e integridad de origen:** Vite corre fijado en **`http://localhost:5175` (`strictPort: true`)**. Los datos en `localStorage` (`trama_workspace_v1`) e IndexedDB (`trama_media_v1`) dependen del origen; cambiar de puerto equivale a no ver los datos guardados.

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
- `src/styles/lienzo.css` — Estilos BoardOS encapsulados en `@layer components` bajo `.trama-lienzo`.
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
6. **Media (`media://`):** IndexedDB (`trama_media_v1`) aplica **solo en el Lienzo en v1**. Usar `isMediaUri` + `useMediaUrl` (con `revokeObjectURL`), `navigator.storage?.persist?.()`, y GC al iniciar con margen de 24 h + lock.
7. **Contrato del Monolito (`InteractiveWorkspace.tsx`):** Solo exponer props explícitas (`lienzoButtonSlot`, `initialViewport`, `onViewportChange`, `moreViewsIds`, `cardLabels`/`hiddenViews`/`deckPanels` y callbacks).
8. **Ediciones locales y Multi-pestaña:** Editores hacen `flush()` en desmontaje y `flushAll()` en `pagehide` antes del debounce del `StorageAdapter`. Ante evento `storage` en `trama_workspace_v1`, pausar escrituras y mostrar banner de recarga.
